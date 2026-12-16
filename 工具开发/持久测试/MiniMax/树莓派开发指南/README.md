# 树莓派开发指南

一本 38 页的 A4 手册，基线为 Raspberry Pi OS Trixie（Debian 13 / Linux 6.18），
以 Pi 5 为主，覆盖 4B / Zero 2 W / CM5。

- `树莓派开发指南.pdf` — 成书，含页眉页脚、页码、18 条 PDF 书签
- `src/guide.html` — 正文源文件（自带打印样式，浏览器 A4 预览即最终排版）
- `src/guide_final.html` — 注入目录页码后的中间产物，勿手改
- `tools/` — 构建流水线
- `build/` — 中间产物（pass1、body、sections.json），可删

## 重新生成

```powershell
powershell -ExecutionPolicy Bypass -File tools\build.ps1
```

流程：Chrome headless 打印 → PyMuPDF 测章首页码 → 回填目录 →
再打印一次 → 校验分页未漂移 → pypdf + reportlab 叠页眉页脚和书签。
最后复制成中文文件名。

依赖：Chrome（或 Edge）、Python 3 与 `pymupdf`、`pypdf`、`reportlab`。

## 写作约定

- 命令一律给出可直接粘贴的完整形式，`$` 为普通用户，`#` 为 root。
- 每章含「本章目标」和被淘汰写法的对照；末尾有「验收」。
- 版本差异只写会影响操作的：PEP 668、NetworkManager、libgpiod、rpicam。
- 事实核对来源：Raspberry Pi 官方文档与 GPIO 白皮书（RP-006553-WP）、
  libgpiod v2.3 工具文档、Raspberry Pi OS Trixie 发布说明。

## 已知取舍

- 章节连续排版（不强制每章另起一页），个别代码块会跨页；这是为了减少空白页。
- Chrome 渲染的 PDF 中文可复制，但在部分阅读器里首次搜索会慢（字体子集较大）。
- 页码通过两遍渲染确定，改稿后必须重跑 build.ps1，否则目录页码会对不上。
