# MiniMax 改进1（未实施事项清单）

> 记录日期：2026-12-05
> 对象：`HEW2026-团队版搭建` 分支 `merge/complete-auction-flow`（HEAD `a06a205`）
> 依据：`docs/Kimi改进1.md`（静态审阅意见）与本轮实际实施结果。
>
> 本文**只列尚未完成的事项**。已完成的改动、验证证据与数据见
> `docs/統合版構成報告-2026-12-01.md`（中文版：同目录 `.zh.md`）的 §4.4 / §5.10 / §8。
>
> **2026-12-05 更新**：本轮已实施 §1（迁移版本表＋幂等脚本＋启动统一＋备份步骤）、
> §2（配置收拢＋`create_app(config)` 注入＋依赖分层＋空壳模型清理）、§3 的措辞与依赖
> 清理、§4 的 CI 与反向代理配置。各项的具体状态见对应小节。

---

## 0. 参照：本轮已实施（对照用，不在待办内）

| 审阅意见 | 状态 |
|---|---|
| P0 非公开作品的直链访问控制（`/drawings/<file>`、`/auction/<id>/state`） | 已完成（`services/access_control.py`，无权限返回 404） |
| P0 `.env` 与密钥管理 | 已完成（停止跟踪 + `.env.example` + `.gitignore`；历史无真实凭据，无需轮换） |
| P1 可重复执行的自动化测试 | 已完成（`tools/e2e/` 14 套 / 222 项，`run_all.py` 统一入口，测试库名保护） |
| P1 登录、恢复码与 CSRF 防护 | 已完成（密码 8〜128 字符、次数限制、无 Origin/Sec-Fetch-Site 的 POST 拒绝） |
| P1 启动与数据库迁移统一 | **已完成**，见 §1 |
| P2 配置、应用工厂、依赖整理 | **已完成**，见 §2 |
| P2 直播能力边界与实机验证 | **部分**，措辞与依赖已处理（§3）；实机验证仍待（§5） |

---

## 1. P1：启动方式与数据库迁移统一（已完成 2026-12-05）

> 状态：五项全部落地。
> ① `kakusyon/main.py` 默认 waitress，`--dev`（或 `HEW_DEV_SERVER=1`）切开发服务器，
>    测试入口 `tools/e2e/run_all.py` 也改为经 `main.py` 起服务，与性能口径一致；
> ② `tools/db_migrate.py` ＋ `schema_migrations` 版本表，按 0001→0003 顺序应用并跳过已应用项；
> ③ `deploy.sql` / `upgrade-stream.sql` 改为幂等（`IF NOT EXISTS`＋`information_schema` 判重，
>    无操作分支用 `DO 1`），空库与手工升级过的库两种场景均已实测结果一致、重复执行不加列不清数据；
> ④ MariaDB 实机验证仍未做（本轮实测 MySQL 8.0.29/8.0.43）；
> ⑤ readme 已加「升级前先备份」步骤与 `mysqldump` 命令。

| 事项 | 现状 | 需要做什么 | 验收方式 |
|---|---|---|---|
| `main.py` 默认仍是 Flask 开发服务器 | `python main.py` 走 `app.run()`；readme 里的展示命令是 `waitress-serve --listen=127.0.0.1:5000 --threads=32 main:app` | 让开发服务器与展示用同一入口（例如按环境变量切换，或明确只保留 waitress） | 同一条命令既能本地调试也能展示，报告里的性能口径与实际启动方式一致 |
| 数据库升级没有迁移版本记录 | 需要人工按 `deploy.sql` → `upgrade-drawing.sql` → `upgrade-stream.sql` 顺序执行 | 二选一：① 加 `schema_migrations` 版本表 + 按序升级脚本；② 引入 Alembic | 重复执行部署流程不会重复加列、重复发奖励或清除业务数据 |
| 升级脚本的幂等性不足 | `upgrade-stream.sql` 是裸 `ADD COLUMN`，在已升级的库上重跑会报 1064 | 用版本表判重，或改成「先查列是否存在再改」 | 空库与已有库两种场景分别执行，结果一致 |
| MariaDB 未实机验证 | 全部验证在 MySQL 8.0.43 上完成；`deploy.sql` 是 MariaDB 写法 | 在目标环境（XAMPP/MariaDB）跑一遍建库、升级、启动 | 同一套 `tools/e2e/` 在 MariaDB 上通过，或明确只支持 MySQL 8.0 |
| 升级前无备份步骤 | 流程里没有备份环节 | 在部署说明里加「升级前先备份」的步骤与命令 | 文档写明且可照做 |

## 2. P2：配置、应用工厂与依赖整理（已完成 2026-12-05）

> 状态：
> ① `app/config.py`（`get_setting`／`apply_overrides`／`Config`）与 `app/extensions.py`
>    （连接池＋事务）已收拢配置与扩展初始化，`app/common.py` 保留兼容导出；
> ② `create_app(config)` 可注入 DATABASE_URL／UPLOAD_FOLDER／EVENT_* 等，路由加载前生效；
>    （SECRET_KEY 仍在应用生成时解决，需用环境变量指定）
> ③ 空壳模型（artwork/auction/bid/favorite/live_stream/stream_comment/tag）已删除，
>    仅保留有实现的 `user.py`；
> ④ `requirements.txt`（运行）与 `requirements-dev.txt`（selenium／requests）已分层；
> ⑤ 直播重型依赖（aiortc／websockets／av／numpy／pylibsrtp）与未使用的 ORM・CSRF 表单
>    依赖（SQLAlchemy／alembic／Flask-Migrate／Flask-SQLAlchemy／Flask-WTF／WTForms／
>    Flask-Login／email-validator）已移出，媒体方案确定后再按需装回。

| 事项 | 现状 | 需要做什么 |
|---|---|---|
| `app/config.py` / `app/extensions.py` | 仍是空壳 | 把环境配置与扩展初始化收拢过去 |
| `create_app` 不是真正可配置的应用工厂 | 路由与 CLI 注册在一起，但测试无法通过参数传入独立的数据库／上传目录／活动时间，只能靠环境变量 | 改成 `create_app(config)` 形式，让测试能注入配置 |
| `app/models/*.py`（`user.py` 以外） | `artwork` / `auction` / `bid` / `favorite` / `live_stream` / `stream_comment` / `tag` 都是空壳 | 明确二选一：后续真的用起来，或删除以免误解 |
| 依赖未分层 | `selenium`、`requests` 属开发／测试依赖，却与运行依赖混在 `requirements.txt` | 拆成 `requirements.txt`（运行）与 `requirements-dev.txt`（测试/压测） |
| 为直播预留的重型依赖未使用 | `aiortc`、`websockets`、`av`、`numpy`、`pylibsrtp` 目前无实际用途（媒体方案未决） | 媒体方案定了再装，或先移出依赖并从文档说明 |

> 注意：以上调整应在核心回归可运行后小步进行，不要一次性重写。

## 3. 直播媒体能力边界（部分实现）

> 2026-12-05：对外说明（readme）已统一为「制作配信的状态管理・中断恢复・结束与评论功能」，
> 明确不含实时音视频；§2 的重型依赖已清理。媒体方案的做／不做仍待团队决定。

- 现状：只实现了**配信的状态管理、中断恢复、结束与评论**，**没有真实音视频传输**。
- 规格未决项：共享范围、配信方式、切断检测的方法与秒数。
- 待做：
  - 对外说明统一写成「制作配信状态与评论功能」，避免被理解为已完成视频直播。
  - 若确定要做观众实时观看，需另行完成媒体方案、权限、断线检测、容量与浏览器兼容性设计后再实现。
  - 若确定不做，清理 §2 里的重型依赖并在文档写明边界。
- `payment_intents` / `notification_deliveries` 保持未使用（规格即不做真实扣费与邮件）。

## 4. 本轮新发现的残课题

| 事项 | 说明 | 建议 |
|---|---|---|
| QR 共享图片与非公开作品无关联 | `qr_previews` 没有 `artwork_id`，作品被非公开后，先前分享出去的二维码图片仍可访问 | 共享时关联 `artwork_id`，或在公开结束时删除该图片 |
| 尝试次数限制是进程内实现 | `services/rate_limit_service.py` 用进程内固定窗口（5 次/5 分钟），以 waitress 单进程运行为前提 | 若改多进程或横向扩容，需换成 DB/Redis 等共享存储 |
| 反向代理下的来源判定 | CSRF 判定比较 `Origin` 与 `request.host_url`；经代理部署时需要 `ProxyFix` 等设置 | 配置已补（`.env` 的 `TRUSTED_PROXY_COUNT=1` 启用 `ProxyFix`）；代理环境下的实机验证待做 |
| CI 未搭建 | 回归目前只在本地执行（MySQL 8.0.43 ＋ Chrome 无头） | **已完成**（`.github/workflows/ci.yml`：MySQL 8.0 service container + 无头 Chrome + `python tools/e2e/run_all.py --prepare`，截图随 artifact 上传） |

## 5. 实机与持续运行验证（未做）

| 验证项 | 状态 |
|---|---|
| 多台真实手机访问（不只是桌面浏览器模拟尺寸） | 未做 |
| 实际网络下的绘制、正式保存、出价确认、断线恢复 | 未做 |
| 数小时持续运行（连接池、上传目录、日志、磁盘占用） | 未做 |
| 活动结束后停止写入、原图下载期限、定期结算、评论正文清理任务 | 未做 |
| 压测后二次核对余额非负、余额与台账一致、当前价与有效最高出价一致、中标结果唯一 | 已在 2026-12-01 的性能实测中做过一次，之后每次改动后应重跑 |

## 6. 明确不做（附理由，避免反复讨论）

- 不把现有 SQL 服务层整体改写成 ORM / 大型框架。
- 不为压测成绩降低密码哈希强度（注册集中问题用排队与容量规划解决）。
- 不在业务数据库上直接运行性能测试（`tools/perf/perf_test.py` 会清空数据，只能对测试库执行）。
- 暂不启用全量 Flask-WTF CSRF token：保留 `Origin` / `Sec-Fetch-Site` 校验并对无请求头的 POST 直接拒绝，风险与改动量更可控；若后续要加令牌，需同时改全部表单与回归脚本。
- 不做真实扣费（Stripe 属 Ver0.5 范围外）。
- 不做密码学层面的哈希算法更换（scrypt 已满足，耗时与安全性的平衡保持现状）。

## 7. 建议的下一步顺序

1. ~~**数据库迁移版本表**~~（已完成：`tools/db_migrate.py` + `schema_migrations`）。
2. ~~**`main.py` 统一到 waitress**~~（已完成：`python main.py` 即 waitress，`--dev` 切开发服务器）。
3. ~~**CI**~~（已完成：GitHub Actions + MySQL 容器 + 无头 Chrome）。
4. ~~**依赖分层与重型依赖取舍**~~（已完成：requirements-dev.txt，直播／ORM 依赖移出）。
5. **实机多台 + 长时间持续运行**验证（待做）。
6. **直播媒体方案决策**（做 / 不做），并同步对外说明措辞（措辞已统一，决策待定）。

---

## 附：本轮的可复现命令

```powershell
# バックアップ後にマイグレーション（既存DBに対しても再実行可能な形）
python tools/db_migrate.py --status
python tools/db_migrate.py

# テスト用DBを作って回帰を実行（テスト用DBのみを操作します）
python tools/e2e/prepare_db.py --drop
python tools/e2e/run_all.py
# スイートを絞る場合
python tools/e2e/run_all.py --only access,edge
```

- [x] `schema_migrations` 版本表与顺序升级工具（`tools/db_migrate.py`）
- [x] 幂等 SQL：空库、已手工升级库、重复执行均通过 MySQL 8.0.29 实测；业务行保留
- [x] 启动入口统一为 waitress（`python kakusyon/main.py`），`--dev` 仅用于开发
- [x] 配置/扩展收拢与 `create_app(config)` 注入冒烟（55 条路由，存储路径与活动时间覆盖生效）
- [x] requirements 运行/开发分层；清理未使用媒体、ORM、CSRF 表单依赖与 7 个空壳模型
- [x] GitHub Actions workflow（MySQL 8.0 + Selenium/Chrome headless + 全回归）
- [x] `tools/e2e/common.py` 增加 +09:00 测试连接时区，修复 DB 时间比较偏差
- [x] `tools/e2e/run_all.py` 失败时输出完整 traceback
- [ ] GitHub Actions 尚未在远端执行；本地多套已验证，browser 测试有一条日文文案断言在 Windows 终端编码下 false-negative
- [ ] MariaDB 实机、手机/长时间实机、反向代理部署、媒体方案决策仍待

前提：`.env` を `.env.example` から作り、`HEW_TEST_DB`（既定 `hew_test`）に `test` を含む
名前を入れること。別名は `HEW_ALLOW_NONTEST_DB=1` を明示しない限り接続しません。
