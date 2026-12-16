# AGENTS.md —— 本项目的长期规则（AI 智能体必读）

> 本文件是 MiniMax Code 会自动读取的项目规则。**每一条都对应一个真实的翻车点，不要删减、不要自行解释掉。**
> 开工前必须完整读一遍；读完请向用户复述「字体规范」「禁止用 py 启动器」「逻辑与渲染分离」这三条硬性约束，确认你真的读到了。

---

## 1. 项目一句话简介

Python + Pygame 的**实时操作型餐厅经营游戏**，逻辑与渲染严格分离，配套一个无头自检脚本 `selftest.py` 用来验证逻辑正确性。

---

## 2. 环境事实（已验证，**不要重复安装**）

| 项目 | 状态 |
|---|---|
| Python | 3.13.5 已安装，且在 PATH 首位 |
| pygame | 2.6.1（SDL 2.28.4）已安装，**禁止重新安装任何依赖** |
| 第三方库 | 除已装的 pygame 之外，**不引入任何第三方库** |

- **一律使用 `python` 命令，严禁使用 `py` 启动器。** 本机 `py` 启动器已损坏，执行会直接报错。
- 运行前如果需要自检环境，用这一条命令：

```
python -c "import pygame; print(pygame.version.ver)"
```

- 看到 `pkg_resources is deprecated` 的 UserWarning 属于 pygame 2.6.1 在 Python 3.13 下的正常噪音，**不要**因此去升级 setuptools 或 pygame。

---

## 3. 运行命令

- 启动游戏：`python main.py`
- 无头自检：`python selftest.py`
- **工作目录必须是项目根目录**（即 `restaurant-game/`），所有相对路径都以它为基准。

---

## 4. 字体规范（硬性）

### 4.1 必须显式指定字体文件

```python
pygame.font.Font('C:/Windows/Fonts/msyh.ttc', size)
```

注意：**路径里用正斜杠 `/`**，不要用反斜杠。

### 4.2 回退链（依次尝试，命中即停）

1. `C:/Windows/Fonts/msyh.ttc`
2. `C:/Windows/Fonts/simhei.ttf`
3. `C:/Windows/Fonts/simsun.ttc`
4. `pygame.font.SysFont('microsoftyahei', size)`

**全部失败时抛出清晰错误并退出**（错误信息要写明试过哪些路径），不允许静默继续。

### 4.3 绝对禁止

- **严禁** `pygame.font.Font(None, size)`
- **严禁** `pygame.font.SysFont(None, size)`

本机实测：默认字体渲染中文会变成方块字（豆腐块）。

### 4.4 字体名大小写

`pygame.font.get_fonts()` 返回的是**小写**字体名，遍历匹配时必须用小写比较。

### 4.5 必须显式验证字体真的可用

`SysFont` 在字体名匹配失败时会**静默回退到默认字体且不抛异常**。所以字体加载不能只看"没报错"，必须做显式验证：

- 加载后渲染一段中文（例如 `"测试中文"`），检查 `surface.get_width()` 是否合理（宽度应明显大于 0）；
- 宽度为 0、抛异常、或明显不合理，都视为字体加载失败，走回退链的下一级；
- 验证逻辑必须写进 `selftest.py`，让它在无头模式下也能跑。

---

## 5. 文字渲染性能

- `font.render()` 很慢（尤其中文）。
- 中文文本必须按 **（文本, 字号, 颜色）三元组做缓存**，只在内容变化时重新渲染。
- 缓存建议放在 `render/assets.py` 里，由场景代码统一调用。

---

## 6. 主循环与时间

### 6.1 标准结构

```python
while running:
    for event in pygame.event.get():
        ...
    # 更新逻辑
    # 绘制
    pygame.display.flip()
    dt = clock.tick(FPS) / 1000
```

### 6.2 必须使用 delta time

- 所有移动、计时、动画都要乘以 `dt`（单位：秒）。
- `dt = clock.tick(FPS) / 1000`

### 6.3 必须给 dt 设上限

```python
dt = min(dt, 0.1)
```

否则窗口最小化 / 失焦后恢复时会出现**时间跳变**（客人瞬间走完、计时器瞬间归零）。

### 6.4 严禁阻塞调用

**严禁**在主循环里使用 `input()`、`time.sleep()` 等阻塞调用——会导致窗口"未响应"。

所有等待都用**事件循环 + 计时器**实现（例如"打烊后等 2 秒再结算"要用累计 dt 的计时器，不能 `time.sleep(2)`）。

---

## 7. 事件处理

- 核心是 `pygame.MOUSEBUTTONDOWN` + `event.pos`，用 `Rect.collidepoint(event.pos)` 判断点中元素。
- 悬停反馈用 `pygame.MOUSEMOTION` + 同样的 `collidepoint`。
- `Rect.collidepoint` 用**整数坐标**，浮点坐标先 `int()` 再比较。
- 必须处理 `pygame.QUIT` 并调用 `pygame.quit()`；主循环要有 `running` 标志，正常退出路径要走到 `pygame.quit()`。

---

## 8. 绘制

- 全部用 `pygame.draw.rect` / `circle` / `polygon` / `line` / `ellipse` / `arc` 绘制。
- **不加载任何图片、音频、字体文件到项目里**（字体一律用系统绝对路径）。
- 需要半透明时：先画到 `pygame.Surface((w, h), pygame.SRCALPHA)` 临时层，再 `blit` 到屏幕；**直接画到 display surface 无法半透明**。
- 颜色统一在 `config.py` 里定义，不要在绘制代码里写裸 RGB。

---

## 9. 音效

- 用 numpy 合成波形，或使用 `pygame.sndarray`，**不引入外部音频文件**。
- `pygame.mixer.init()` 必须包在 `try/except` 里；失败时游戏以**静音模式**继续运行，**不能因此启动不了**。
- 每个音效播放点都要容忍"静音模式"（`mixer` 未初始化时直接跳过）。

---

## 10. 架构铁律（最重要的一条）

### 10.1 logic 层

`logic/` 下的模块：

- **不得** `import pygame.display`
- **不得**创建窗口
- **不得**依赖任何渲染对象（Surface、Font、Screen 等）
- 只做**纯状态计算**

允许使用 `pygame.Rect` 这类**纯数据结构**（它不需要窗口）。

### 10.2 render 层

`render/` 下的模块：

- **只读取** logic 的状态并绘制
- **不得**修改任何业务状态（不能改现金、不能改客人状态、不能改队列）

### 10.3 为什么要这样

这样 `selftest.py` 才能在**无头模式**下直接驱动 logic 做模拟并断言结果。

> **Agent 自己看不到 Pygame 窗口**（桌面端内置浏览器对原生窗口无效）。
> **所以逻辑正确性完全依靠 `selftest.py` 的断言来验证**，不要试图用截图、看窗口等方式确认。

---

## 11. 目录结构（固定，不要擅自改动）

```
restaurant-game/
├── main.py            入口：解析参数、初始化、主循环
├── selftest.py        无头自检：模拟营业 + 断言
├── config.py          所有常量：分辨率、颜色、字体路径、数值表
├── logic/             纯逻辑，不依赖窗口
│   ├── __init__.py
│   ├── world.py       营业日状态机（开店/营业/打烊/结算）
│   ├── customer.py    客人状态机
│   ├── table.py       餐桌占用
│   ├── kitchen.py     灶台与备菜队列
│   ├── order.py       订单数据
│   ├── menu.py        菜品定义
│   ├── economy.py     现金、满意度、小费、升级
│   └── save.py        JSON 存档读写
├── render/            只读 logic，绘制画面
│   ├── __init__.py
│   ├── assets.py      字体与颜色缓存
│   ├── scene.py       场景绘制（店面/厨房/HUD/结算）
│   └── fx.py          飘字、进度条等小特效
└── README.md          使用说明 + 人工验收清单
```

**模块计数口径**：`logic/` 为 **8 个功能模块**（`world.py` / `customer.py` / `table.py` / `kitchen.py` / `order.py` / `menu.py` / `economy.py` / `save.py`）+ `__init__.py`；`render/` 为 **3 个功能模块**（`assets.py` / `scene.py` / `fx.py`）+ `__init__.py`。两侧模块数不同是正常的，以本目录树为准，不要为了"对齐"而增删模块。

**模块创建时机**：上面的目录树是**最终形态**，不代表所有模块都要在阶段 1 一次建齐。阶段 1 只创建 `world.py` / `customer.py` / `table.py` / `kitchen.py` / `order.py` / `menu.py` 这 6 个模块；`economy.py` 到**阶段 2**才创建，`save.py` 到**阶段 3**才创建。**阶段 1 不要预先建这两个空文件。**

目录结构是硬约束：不要新增顶层模块，不要把 logic 的职责挪进 render，也不要为了"方便"让 logic import render。

---

## 12. 编码风格

- 每个文件顶部写**中文 docstring**，三段式：
  1. 文件作用
  2. 关键概念
  3. 运行方式
- 使用**类型注解**。
- 所有常量集中在 `config.py`，**不要在业务代码里散落魔法数字**。
- 单个文件超过 **300 行**就要考虑拆分。
- 注释写"**为什么**"，不写"做了什么"（代码本身已经说明了做了什么）。

---

## 13. 禁止事项

- 不引入新依赖、不安装任何包（`pip install` 一律禁止）。
- 不修改系统环境、PATH、注册表。
- 不读写项目目录以外的任何文件（字体用系统路径**只读**除外）。
- 不把任何密钥、token、账号信息写进代码或文档。
- 不删除或改动项目目录以外的文件。

---

## 14. 验证要求

- 每个阶段结束时**必须实际运行** `python selftest.py`，且**全部断言通过**。
- 修改逻辑后**必须先跑自检再汇报结果**。
- 汇报时**必须贴出命令的实际输出**，不接受"应该可以了""理论上没问题"这类描述。
- 自检失败就修到通过，**不要**用"跳过断言""注释掉断言"来让脚本变绿。

---

## 15. 阶段边界

- **只做当前阶段的事**，不提前实现后续阶段的功能（哪怕看起来只是"顺手加一行"）。
- 每个阶段做完后**停下来等用户确认**，**不要自动进入下一阶段**。
- 阶段范围以 `PLAN.md` 为准，`PLAN.md` 里写"明确不做"的内容一律不做。

---

## 16. 交付前自查清单

- [ ] 本阶段 `python selftest.py` 实际跑通，全部断言通过，实际输出已贴给用户
- [ ] 没有使用 `py` 启动器，没有安装任何依赖
- [ ] 所有中文字体都走 `C:/Windows/Fonts/msyh.ttc` 回退链，没有 `Font(None)` / `SysFont(None)`
- [ ] `logic/` 没有任何 `pygame.display` / 窗口 / Surface 依赖
- [ ] `render/` 没有修改任何业务状态
- [ ] 主循环没有阻塞调用，dt 已设上限
- [ ] 常量都在 `config.py`，没有散落魔法数字
- [ ] 没有新增 `PLAN.md` 之外的目录或模块
- [ ] 没有触碰项目目录以外的文件
