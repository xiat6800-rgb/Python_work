# 删除会话（session-delete）

给 DeepSeek Harness Web 界面的会话列表加一个“删除会话”动作：在任意会话行的
“…” 菜单里多出一行 **删除会话**，确认后把这条会话从本机**永久删除**。

这是本机 Profile 里已安装的 DSH 插件包（`@local/session-delete`），不是一个独立程序。

## 它做了什么

- 会话行的 “…” 菜单新增一行「删除会话」（排序在「复制 Session ID」之后）。
- 点击后先关闭菜单，再在界面浮层弹出确认框：
  - 标题、会话名、后果说明（永久删除、不可恢复）；
  - 提示「只想收起列表请用归档会话」，归档可撤销；
  - 按钮：取消（默认聚焦）/ 永久删除。
- 确认后由 Host 半执行真正的删除：
  1. 检查**是否真的在跑**：Agent 状态为 `running`，或 `workspace/session-activity`
     报告了未结束的工作（如 `turn`）时才拒绝；仅仅“被 Host 加载过”的空闲会话
     **不会**阻止删除（见下方“安全边界”）；
  2. 从工作区登记里摘掉（`detachSession`），并清掉归档/置顶集合里的残留 id；
  3. 删除该会话的持久化日志目录 `<DSH_HOME>/sessions/<项目目录>/<会话id>/`；
  4. 删除投影缓存 `<DSH_HOME>/storages/session_projcache/sessions/<会话id>.json`；
  5. 发出 `api-session/removed` 事件，让已打开页面的会话行立即消失。
- 失败时对话框保留并显示原因（运行中 / 未结束的工作 / 找不到日志 / 文件仍被占用）。

## 安装 / 卸载

已安装到 `desktop` profile。包目录：`D:\python_work\代码练习\dsh-plugins\session-delete`。

- 安装：Settings → Plugins（或 `plugin_manager` 的 `install_bundle`，target 用上面的包目录）。
- 卸载：`plugin_manager` 的 `remove_bundle`，target `@local/session-delete`。
- 包通过 pnpm link 指向本目录，改动源码后重启 dsh 或重新启用插件即可生效。

> **注意：目录不能改名或搬走。** profile 里记录的是本目录的绝对路径（pnpm link）。
> 一旦本目录被移动/删除，下次启动会报
> `cannot resolve profile bundle "@local/session-delete"`，侧边栏菜单里的「删除会话」会
> 直接消失。遇到这种情况，按上面的“安装”步骤用新路径重新安装一次即可（先
> `remove_bundle` 旧条目再装）。2026-11-06 就因为旧目录
> `D:\python_work\基础开发\dsh-plugins\session-delete` 被清理而失效过一次。

## 自测

Host 半可以脱离 dsh 单独跑（用临时 DSH_HOME，不会碰真实会话）：

```powershell
node test/host.test.mjs
```

覆盖：正常删除（日志目录 + 投影缓存 + 工作区登记 + 广播）、缺自定义请求头、
路径穿越 id、仅加载未运行的空闲会话（允许删除）、运行中的 Agent（拒绝）、
未结束的工作（拒绝并返回 kinds）、不存在的会话、畸形 JSON。

## 文件

| 文件 | 作用 |
|---|---|
| `package.json` | 包清单：`dsh.bundle.patch` + `dsh.client`（`platform: web`，依赖 `dsh-client-ui-workspace`） |
| `cordis.patch.yml` | Loader 行：插入 `session-delete` |
| `index.js` | Host 半：`ctx.connection.fetch.register` 注册受认证的 `POST /api/local/session-delete` |
| `client.js` | 浏览器半：注册 `sidebar.workspaces.session.menu.item` 菜单行与 `shell.overlay` 确认框 |
| `locale/en.json`、`locale/zh.json` | 插件管理器里的标题与描述 |
| `icon.svg` | 插件图标（原创简单垃圾桶图形） |

## 安全边界

- 接口挂在 connection 的 `/api` 通道上，所以走 DSH 自带的 Host/Origin 校验与浏览器会话
  认证（非 owner peer 会被拒绝）；另外要求自定义请求头 `x-dsh-local-action: session-delete`。
- 会话 id 用 `^[A-Za-z0-9._-]{1,128}$` 校验，避免路径穿越。
- **只拒绝“真的在跑”的会话**：Agent 状态为 `running`，或
  `workspace/session-activity`（由 Agent 注册表等 provider 提供）报告了未结束的工作。
  这是 DSH 自己判断“会话忙不忙”的口径。
- **被 Host 加载着但空闲的会话允许删除**（2026-11-06 修正）：DSH 没有对外提供
  “释放别的插件创建的 live Session/Agent”的 API（`ctx.sessions` 只有
  create/get/list/fork/flush，`AgentHandle.dispose()` 只属于创建者），而用户切走一个
  会话后，Host 里的 Session/Agent 对象常常还是存活的。早期版本用
  `sessions.get()` / `agents.get()` 直接拒绝，导致“明明没在运行却删不掉”。
  空闲对象不写盘，删文件是安全的；删除后会话已从工作区摘除，不会再出现在列表里。

### 排障

每次删除尝试都会往 `%TEMP%\dsh-session-delete-debug.jsonl` 追加一行诊断，包含
`reason`（agent-running / activity / not-found / remove）、`agentStatus`、`kinds`、
`removed`。删不掉时看这个文件就知道是哪一项拦住的。

## 已知限制

- DSH 没有官方的会话删除 API，本插件是“读磁盘 + 清理工作区登记”的实现：
  - 空闲但仍被 Host 加载的会话，删除后内存里的 Session/Agent 对象要等 dsh 重启才
    彻底消失；它已从工作区摘除，不会出现在列表里，也不会阻止删除；
  - 极少数情况下（例如有另一个进程持有该会话的写锁）文件删除会失败并显示错误；
  - 附件（`<DSH_HOME>/attachments`）是跨会话内容寻址存储，不随会话删除，可能残留未引用对象；
  - 删除后 Host 内存里的工作区“会话头索引”不会立刻回卷，但日志已不存在，
    重启后彻底一致（列表本来就不会再列出它）。
- 删除不可撤销。只想从列表里收起时请用自带的「归档会话」。
