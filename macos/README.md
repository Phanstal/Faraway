# Faraway for macOS（0.2.0）

菜单栏常驻的专注 + 护眼应用。界面按 Figma Make 项目 _Faraway_ 的第 25 版（2026-12-03 09:57，`Clarify main window minimize icon`）逐屏复刻，原生外壳负责菜单栏图标、窗口浮层、全屏休息层与全局快捷键。

- 目标系统：macOS 13 及以上（Intel / Apple Silicon 通用二进制）
- Bundle ID：`com.phanstal.faraway.macos`
- 版本：`0.2.0`
- 界面语言：英文；本说明与发布说明为中文

## 结构

```
macos/
├── Sources/Faraway/        # Swift 原生外壳（AppKit + WebKit）
│   ├── main.swift          # NSApplication 入口，accessory 策略（无 Dock 图标）
│   ├── AppDelegate.swift   # 菜单栏图标、菜单、三种表面切换、全局快捷键
│   ├── SurfaceHost.swift   # 唯一的 WKWebView + 可变形 NSPanel
│   ├── WebAssets.swift     # faraway:// 自定义协议，读取 bundle 内的 web/dist
│   ├── DesignIcon.swift    # 菜单栏眼睛图标（模板图，随明暗自动反色）
│   ├── HotKeys.swift       # Carbon 全局快捷键（无需辅助功能权限）
│   └── LaunchAtLogin.swift # SMAppService 登录启动
├── web/                    # React 19 + Vite 界面层（与 Make 原型一一对应）
│   ├── src/App.tsx         # 计时器、统计、设置、休息卡片三个表面
│   ├── src/design.css      # Make 原型 CSS 原样搬运（1894 行）
│   ├── src/native.css      # 去掉原型里的「假桌面」后叠加的原生适配层
│   └── scripts/snapshot.mjs# Playwright 三表面截图，用于和 Make 对比
├── scripts/build.sh        # 生成通用二进制 .app、zip 与 dmg
├── assets/icon.png         # 1024×1024 图标源图，构建时转 .icns
└── Info.plist
```

## 三个表面，一个 WebView

原型把「桌面卡片」「菜单栏浮层」「全屏休息层」画在同一张画布上。原生实现里三者共用**同一个** WKWebView：

| 表面      | 触发                             | 面板形状                                             |
| --------- | -------------------------------- | ---------------------------------------------------- |
| `window`  | 启动、菜单「Open Faraway」、`⌥F` | 420pt 宽、高度由内容上报，屏幕居中，圆角 28          |
| `popover` | 点菜单栏眼睛图标                 | 320pt 宽，锚在图标下方 6pt，圆角 24                  |
| `rest`    | 专注结束或点 `Rest preview`      | 铺满当前屏幕可用区域（保留系统菜单栏），休息卡片居中 |

切换时只调用 `window.__faraway.setSurface(...)` 并把同一个 `NSPanel` 改形、改层级，React 状态与计时器不会重建，因此切到浮层再切回来不会丢秒。

- 面板是 `.borderless + .nonactivatingPanel`，`canBecomeKey` 打开：菜单栏浮层可以输入，又不会把用户正在用的应用顶到后面。
- 窗口背后铺一层 `NSVisualEffectView`（`.behindWindow`），并把面板形状做成圆角遮罩，原型的半透明卡片背后是真实的桌面壁纸。
- Web 层通过 `window.webkit.messageHandlers.faraway` 上报 `state` / `height` / `launchAtLogin` / `reveal` / `windowVisibility`；原生侧通过 `window.__faraway.action(name)` 回传菜单、快捷键与 `windowShown` / `windowHidden`。
- 资源用 `faraway://app/...` 自定义协议加载，因为 Vite 产物里的字体/资源是绝对路径，`file://` 下无法解析。

## 交互

- 左键点眼睛图标：打开/收起 320pt 浮层；右键（或 `⌃` 点）：原生菜单（Open Faraway、Start or Pause、Rest Preview、Launch at Login、Quit）。
- 浮层右上角齿轮：切到 420pt 主窗口的设置页。
- **主窗口右上角收起按钮**：隐藏主窗口面板，浮层头部随即出现「恢复窗口」按钮（`expand` 图标），点它重新显示窗口；用 `Esc` 关窗口效果相同，两侧状态通过 `windowVisibility` / `windowShown` / `windowHidden` 保持一致。
- 全局快捷键：`⌥ Space` 开始/暂停，`⌥ F` 打开主窗口。用 Carbon `RegisterEventHotKey` 注册，不需要「辅助功能」授权。
- 专注结束自动进入全屏休息层；点 `Start 20-second eye break` 开始 20 秒倒计时，长按 1.5 秒可提前结束。休息结束后只在主窗口原本开着时才恢复窗口。
- `Esc` 收起浮层 / 主窗口；休息层里 `Esc` 不生效，避免误触跳过休息。
- 菜单栏图标在专注进行中会多一点标记点，与原型 `.status-dot` 的语义一致。
- 计时运行时持有 `ProcessInfo` 活动令牌，避免 App Nap 让倒计时变慢。

## 与 Make 原型的差异

只做「把网页装进原生外壳」必须做的替换，版式、字号、间距、配色、动效都没有改：

1. 原型里伪造的 macOS 菜单栏（`Faraway / Session / View`、`Tue 9:41 AM`、眼睛按钮）替换为真实菜单栏：眼睛按钮变成 `NSStatusItem`，三个菜单变成 `NSMenu`。
2. 原型的桌面渐变背景、氛围光斑和「Select the menu bar eye…」提示条属于演示用背景，不再渲染，改为通透窗口 + 真实壁纸。
3. 原型把专注时长压缩到 60 秒方便预览；正式版恢复 20-20-20 法则的 **20 分钟**专注 / **20 秒**眼休息。这是唯一有意的行为差异，不影响任何布局。
4. 原型的「收起主窗口」只是隐藏画布上的一张卡片；原生版把它接到真实面板的显示/隐藏上，并由浮层的恢复按钮反向控制。
5. 原型在视口窄于 620px 时会把窗口内边距压到 22px（适配手机）。原生窗口恒为 420pt，`native.css` 按桌面档保留 30px 内边距，使各元素的相对坐标与 Make 在 1200px 画布下完全一致。

## 界面

界面层由 Playwright 按三个表面分别截图（与 Make 第 25 版同尺寸比对，图为 2× 缩放）：

| 主窗口 · 专注                                | 主窗口 · 统计                                     | 主窗口 · 设置                                   |
| -------------------------------------------- | ------------------------------------------------- | ----------------------------------------------- |
| ![专注](../docs/screenshots/macos-timer.png) | ![统计](../docs/screenshots/macos-statistics.png) | ![设置](../docs/screenshots/macos-settings.png) |

| 菜单栏浮层                                     | 浮层 · 主窗口已收起                                      | 全屏眼休息                                  |
| ---------------------------------------------- | -------------------------------------------------------- | ------------------------------------------- |
| ![浮层](../docs/screenshots/macos-popover.png) | ![收起](../docs/screenshots/macos-popover-collapsed.png) | ![休息](../docs/screenshots/macos-rest.png) |

## 构建

不在 Windows 本机编译，全部交给 GitHub Actions 的 macOS runner（`.github/workflows/macos.yml`）：

```bash
# runner 上执行
npm install --prefix macos/web
npm run build --prefix macos/web
macos/scripts/build.sh --skip-web
```

产物：`macos/build/Faraway.app`（`lipo` 合成的 arm64 + x86_64）、`macos/build/Faraway-macos.zip` 与 `macos/build/Faraway-macos.dmg`（内含 `Faraway.app` 与 `/Applications` 快捷方式）。

## 界面截图对比

```bash
npm run build --prefix macos/web
npm run snapshot --prefix macos/web   # 输出到 macos/web/snapshots/
```

脚本按 `?surface=window|popover|rest` 打开三套表面，分别截取窗口卡片、浮层（含「主窗口已收起」状态）和休息卡片，用于和 Make 第 25 版逐像素比对。

## 已知限制

- 未做 Apple 公证，首次打开需要右键「打开」。
- 没有云同步、账号、导出/导入；统计只在本次运行内累计。
- 只覆盖主屏（菜单栏以下的可用区域），多显示器时休息层只铺当前屏幕。
