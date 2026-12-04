# @local/session-move

在 DeepSeek Harness（DSH）桌面版的侧栏会话「…」菜单里增加 **移动到工作区…**：把当前会话的完整历史复制到目标工作区，变成目标工作区里的新会话；随后**归档并（默认）删除原会话**，让“移动”真正不残留旧副本。

## 为什么是“复制 + 归档/删除”，而不是原地改归属

DSH 在创建会话时把它的原始项目目录写进**不可变的 `SessionHeader.cwd`**，而侧栏的工作区归属正是按这个目录校验的（见 `@deepseek-ai/dsh-workspace` 的 `attachSession`）。因此同一个会话（ID 不变）无法原地改挂到另一个工作区。这个插件用受支持的 fork-seed 机制复制完整历史，在新目录下创建会话，再处理原会话：

- 勾选“移动成功后删除原会话”（默认）：归档原会话 → 删除它的日志目录与投影缓存 → 清理工作区归属/归档记录，旧副本不再残留。
- 取消勾选：只归档原会话，可从“全部对话（显示已归档）”恢复（旧副本会留在归档里）。

## 用法

1. 侧栏会话行悬停 →「…」→「移动到工作区…」。
2. 选择目标工作区；对话框默认勾选“移动成功后删除原会话（不可恢复）”，可按需取消。
3. 确认后：插件在目标工作区创建完整副本并切换过去；原会话被归档并按勾选删除。

菜单项在以下情况隐藏：会话已归档、没有任何其他工作区。子代理会话不会出现在侧栏会话列表中，即使直接调用 Host 也会被拒绝（`unsupported`）。

## 具体做了什么

Host 侧（`index.js`）：

1. 校验目标工作区存在且目录可访问；
2. 拒绝正在运行或还有未结束工作的会话（`workspace/session-activity`）；
3. 用 `ctx.sessionQuery.observeSession` 读取会话日志（实时会话优先读内存）；
4. 以 `buildForkSeed` 的规则构造 seed：完整日志 + `session/end-seed`（`inheritedEventCount` = 原日志长度）；
5. 用 `ctx.agents.create` 在目标目录创建一个新会话（继承预设与默认模型路由）；
6. `target.attachSession(副本 ID)` 把它加入目标工作区；
7. 若原会话被置顶，置顶副本；
8. `archiveSession(原 ID)` 归档原会话；
9. 若请求删除原会话且归档成功：再次确认没有运行中的工作，删除 `<DSH_HOME>/sessions/<project>/<原 ID>` 目录和 `<DSH_HOME>/storages/session_projcache/sessions/<原 ID>.json`，再取消归档、从各工作区摘除并广播 `api-session/removed`。

同一会话的并发移动会被串行化（`busy`）；成功结果在 15 秒内会被相同请求复用，避免双击或重试再生成一个副本。

Client 侧（`client.js`）负责菜单项、工作区选择、删除勾选框与提示，通过认证的 `POST /api/local/session-move` 调用 Host。请求要求同源自定义头 `x-dsh-local-action: session-move`，跨站页面无法伪造。

## 限制与风险

- **删除不可恢复**：勾选删除后原会话日志被永久移除；附件是内容寻址、跨会话共享的，不会被删除。
- 源会话必须已停止；若移动过程中又有工作启动，插件会跳过删除并保留归档（提示“删除失败”）。
- Host 内存里仍可能保留已删除会话的空闲对象，DSH 重启后彻底消失；这只是内存状态，不占磁盘。
- **会话 ID 会变**：副本是新会话，旧链接/旧 ID 指向已归档或已删除的原会话。
- 复制的是持久历史；未发送的草稿和队列中的消息不会被复制。
- 副本创建成功但加入工作区失败时，副本会作为未分组会话留下，对话框显示其 ID 并停止重试。
- 子代理会话（`origin: 'subagent'`）拒绝移动。

## 失败码

| code | HTTP | 含义 |
|---|---|---|
| `bad-request` / `bad-session-id` / `bad-workspace-id` | 400 / 403 | 请求头/JSON/ID 非法 |
| `session-active` | 409 | 会话在运行或有未结束工作 |
| `session-not-found` | 409 | 会话不存在 |
| `workspace-not-found` | 409 | 目标工作区不存在 |
| `workspace-missing` | 409 | 目标工作区目录不存在 |
| `unsupported` | 409 | 子代理会话 |
| `busy` | 409 | 同一会话正在移动 |
| `copy-failed` / `attach-failed` / `observe-failed` | 409 | 复制、加入工作区或读取日志失败 |
| `unavailable` | 409 | 宿主缺少所需服务 |
| `internal` | 500 | 未预期错误 |

## 安装、配置与卸载

由 `plugin_manager install_bundle` 安装（bundle 目录为本包根目录）。可选的 row config 字段（一般不需要）：

| 字段 | 默认值 | 用途 |
|---|---|---|
| `home` | `DSH_HOME` 或 `~/.dsh` | 自定义 DSH 数据根 |
| `sessionsRoot` | `<home>/sessions` | 会话日志根 |
| `projectionCacheDir` | `<home>/storages/session_projcache/sessions` | 投影缓存目录 |

卸载：`plugin_manager remove_bundle`，target 为 `@local/session-move`。

## 离线测试

```powershell
node test/host.test.mjs
```

测试使用假 `ctx` 与临时目录，覆盖复制、归档、删除、删除失败、并发去重、各类拒绝；不触碰真实的 `~/.dsh` 会话数据。
