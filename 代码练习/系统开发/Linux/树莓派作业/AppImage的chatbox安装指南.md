# AppImage 的 Chatbox 安装指南

> 说明：本文档按你指定的文件名保存，但**正文以本次实际执行的 DEB 安装为主**，AppImage 作为文末的备选方案，方便以后换机器时参考。
>
> 本次实测环境：树莓派（`user@raspberrypi`），系统 Debian GNU/Linux 12 (bookworm)，CPU 架构 `aarch64`，通过 TeamViewer 远程桌面操作。

---

## 一、先搞清楚三个概念

1. **DEB**：Debian/Ubuntu/树莓派系统使用的安装包格式，双击或用 `apt` 安装，装完会出现在开始菜单里，卸载也方便。**推荐新手用这个。**
2. **AppImage**：一个"免安装"的单文件程序，下载后赋予执行权限即可运行，不写入系统目录，适合不想装软件的人。
3. **架构（arm64 / amd64）**：树莓派是 ARM 处理器，必须装 **arm64** 版本；普通电脑是 x86，装 **amd64** 版本。装错会提示"软件包架构不匹配"。

---

## 二、安装前的检查

打开树莓派上的**终端**（Raspberry Pi OS 桌面按 `Ctrl + Alt + T`），输入：

```bash
uname -m
lsb_release -ds
```

预期结果类似：

```
aarch64
Debian GNU/Linux 12 (bookworm)
```

- 如果 `uname -m` 显示 `aarch64`：可以安装官方 **ARM64** 安装包。
- 如果显示 `armv7l`（32 位系统）：官方没有对应的 ARM 包，需要先重装 64 位系统，本文两种方法都用不了。
- 确认 `sudo` 是否需要密码：输入 `sudo -n true && echo "免密" || echo "需要密码"`。需要密码时，后面执行 `sudo` 会提示输入你登录树莓派的密码（输入时不显示字符，属于正常现象）。

另外，**不要用 Windows 版的 `Chatbox-x.x.x-Setup.exe`**：那是给 Windows 用的，树莓派上无法运行。

---

## 三、方法一：DEB 安装（推荐，本次采用）

### 1. 找到官方安装包

打开 GitHub 发布页：<https://github.com/chatboxai/chatbox/releases>

在最新版本的说明里找 **Downloads** 列表，Linux 一项通常提供两个链接：

- Linux (x64 DEB)：普通电脑用
- **Linux (ARM64 DEB)：树莓派用（选这个）**

本次使用的是 v1.23.5 的 ARM64 包，实际下载地址为：

```
https://download.chatboxai.app/releases/Chatbox-1.23.5-arm64.deb
```

> 只从 GitHub 发布页里的官方链接（`download.chatboxai.app`）下载，不要用来路不明的第三方安装包。

### 2. 在树莓派上下载

在终端里执行（`~` 表示当前用户的家目录，树莓派默认没有 `Downloads` 文件夹，直接用家目录最省事）：

```bash
cd ~
wget "https://download.chatboxai.app/releases/Chatbox-1.23.5-arm64.deb"
ls -lh Chatbox-1.23.5-arm64.deb
```

看到类似 `-rw-r--r-- 1 user user 120M ... Chatbox-1.23.5-arm64.deb` 就说明下载成功（约 120MB）。

### 3. 安装前核对安装包信息（可选但建议）

```bash
dpkg-deb -f Chatbox-1.23.5-arm64.deb Package Architecture Version
```

正常输出：

```
Package: xyz.chatboxapp.app
Architecture: arm64
Version: 1.23.5
```

确认 `Architecture` 是 `arm64`，包名是 `xyz.chatboxapp.app`。

### 4. 执行安装

```bash
sudo apt install -y ./Chatbox-1.23.5-arm64.deb
```

安装过程中会看到：

- `正在解压 xyz.chatboxapp.app (1.23.5) ...`
- `正在设置 xyz.chatboxapp.app (1.23.5) ...`
- `update-alternatives: 使用 /opt/Chatbox/xyz.chatboxapp.app ... 提供 /usr/bin/xyz.chatboxapp.app`

出现下面这行 **不是错误**，可以忽略：

```
N: 由于文件'/home/user/Chatbox-1.23.5-arm64.deb'无法被用户'_apt'访问，已脱离沙盒并授权为父用户进行下载。 - pkgAcquire::Run (13: 权限不够)
```

### 5. 验证是否装好

```bash
dpkg -l | grep -i chatbox
which xyz.chatboxapp.app
```

预期输出：

```
ii  xyz.chatboxapp.app    1.23.5    arm64
/usr/bin/xyz.chatboxapp.app
```

`ii` 表示已正确安装，`/usr/bin/xyz.chatboxapp.app` 是启动命令。

### 6. 启动

**方式 A（推荐）**：点桌面左上角菜单 → "其它"或"互联网"分类里找到 **Chatbox**，点击即可。

**方式 B（终端）**：

```bash
setsid xyz.chatboxapp.app </dev/null >/tmp/chatbox.log 2>&1 &
```

> 新手常见坑：不要直接写 `xyz.chatboxapp.app &`。Electron 程序在后台启动时可能被终端的作业控制"挂起"，终端会显示 `[1]+ 已停止`，窗口不会出现。加上 `setsid` 和 `</dev/null` 就能避免。

启动后如果窗口没出现，先看日志：

```bash
tail -20 /tmp/chatbox.log
```

---

## 四、方法二：AppImage（备选，本次未使用）

AppImage 是单个可执行文件，适合不想往系统里装软件的场景。

### 1. 下载

从 Chatbox 官方下载页 <https://chatboxai.app/zh/download> 或 GitHub 发布页获取 **ARM64** 的 AppImage 文件（文件名类似 `Chatbox-x.x.x-arm64.AppImage`）。官方 v1.23.5 发布说明的下载列表里主要列的是 DEB，AppImage 是否提供以你下载时页面实际显示为准。

### 2. 安装 FUSE 依赖

AppImage 运行依赖 FUSE，树莓派上通常需要先装：

```bash
sudo apt install -y libfuse2
```

### 3. 赋予执行权限并运行

```bash
cd ~
chmod +x Chatbox-*.AppImage
./Chatbox-*.AppImage
```

### 4. 创建桌面快捷方式（可选）

可以安装 `AppImageLauncher`，或在文件管理器里右键 AppImage 选择"允许执行"，之后双击即可运行。

### 5. 注意事项

- **DEB 和 AppImage 二选一**，不要同时安装，避免两个版本共用配置目录造成混乱。
- AppImage 不会自动注册开始菜单图标，重装系统后需要重新下载。

---

## 五、卸载方法

DEB 方式安装的，执行：

```bash
sudo apt remove -y xyz.chatboxapp.app
```

配置和聊天记录默认保存在 `~/.config/xyz.chatboxapp.app/`，如需彻底清理，删除该目录即可（**会丢失本地聊天记录，操作前先备份**）。

AppImage 方式：直接删除对应的 `.AppImage` 文件即可。

---

## 六、常见问题（FAQ）

**1. 提示 `cd: /home/user/Downloads: 没有那个文件或目录`**
树莓派默认没有"下载"文件夹，把路径换成 `~`（家目录）即可。

**2. 安装时报"软件包架构不匹配"**
下载了 amd64 的包。树莓派要用 `arm64` 版本，重新下载对应安装包。

**3. 终端提示 `[1]+ 已停止`，软件没打开**
后台启动方式不对，改用：
```bash
setsid xyz.chatboxapp.app </dev/null >/tmp/chatbox.log 2>&1 &
```

**4. 装好了但找不到窗口**
- 终端如果是全屏状态，会挡住新打开的窗口，先点终端右上角的最小化。
- 通过 TeamViewer 远程操作时，**Alt+Tab 默认只切换本机窗口**，不会发给树莓派。可在 TeamViewer 的"选项 → 远程控制"里勾选"发送 Alt+Tab 到远程计算机"，或直接在树莓派桌面上点击窗口。

**5. `sudo` 要求输入密码**
输入树莓派登录密码即可，输入过程中屏幕不显示任何字符，属于正常安全设计。

**6. 下载很慢或失败**
`wget` 不支持断点续传时可用 `wget -c` 重试；仍然失败就检查树莓派是否联网（打开浏览器访问任意网页测试）。

---

## 七、本次实际操作记录（供对照）

| 步骤 | 执行的命令 | 结果 |
| --- | --- | --- |
| 确认架构 | `uname -m && lsb_release -ds` | `aarch64` / Debian 12 |
| 下载安装包 | `cd ~ && wget "https://download.chatboxai.app/releases/Chatbox-1.23.5-arm64.deb"` | 120MB，下载成功 |
| 核对包信息 | `dpkg-deb -f Chatbox-1.23.5-arm64.deb Package Architecture Version` | `xyz.chatboxapp.app` / `arm64` / `1.23.5` |
| 安装 | `sudo apt install -y ./Chatbox-1.23.5-arm64.deb` | 返回码 0，安装成功 |
| 验证 | `dpkg -l \| grep -i chatbox` | `ii xyz.chatboxapp.app 1.23.5 arm64` |
| 启动 | `setsid xyz.chatboxapp.app </dev/null >/tmp/chatbox.log 2>&1 &` | 进程已启动（窗口确认由用户完成） |

---

## 八、安全提醒

- 只从官方发布页（GitHub `chatboxai/chatbox` Releases、`download.chatboxai.app`、`chatboxai.app`）下载安装包。
- 不要使用 `sudo` 运行来历不明的脚本或 AppImage。
- 需要校验安装包完整性时，可用 `sha256sum Chatbox-1.23.5-arm64.deb` 生成校验值，与官方公布的值比对。
