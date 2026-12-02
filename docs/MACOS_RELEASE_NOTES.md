# Faraway for macOS 0.1.0 发布说明

`0.1.0` 是 Faraway 的第一个 macOS 版本：独立的菜单栏应用，与移动端 0.1.4 并行维护，代码位于仓库的 `macos/` 目录，版本号、Bundle ID 与发布流程都和移动端分开。

- Bundle ID：`com.phanstal.faraway.macos`
- 版本：`0.1.0`
- 架构：Universal 2（arm64 + x86_64）
- 最低系统：macOS 13.0

## 下载

- `Faraway-macos.zip` — 解压后得到 `Faraway.app`，拖入「应用程序」即可。未做 Apple 公证，首次打开请右键 →「打开」。
- 直链：<https://github.com/Phanstal/Faraway/releases/download/macos-v0.1.0/Faraway-macos.zip>
- macOS 版本独立打标签（`macos-v*`），不占用移动端的 `releases/latest`。

## 界面

| 主窗口 · 专注                                                                                     | 菜单栏浮层                                                                                          | 全屏眼休息                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![专注](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-timer.png) | ![浮层](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-popover.png) | ![休息](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-rest.png) |

更多截图（统计、设置、运行中）见 [`macos/README.md`](../macos/README.md)。

## 本次内容

- **菜单栏常驻**：状态栏显示眼睛图标，左键展开 320pt 悬浮卡片，右键打开原生菜单。
- **420pt 主窗口**：专注环、任务选择、统计、设置三个页面，与 Figma Make 第 23 版（2026-12-02 11:19）的排版一致。
- **全屏眼休息层**：专注结束后铺满当前屏幕的可用区域（保留系统菜单栏可用），提供 20 秒倒计时与「长按 1.5 秒提前结束」；结束后可一键开始下一轮。
- **全局快捷键**：`⌥ Space` 开始/暂停，`⌥ F` 打开主窗口；通过 Carbon 注册，不需要辅助功能授权。
- **登录启动**：设置页与菜单均可切换，使用 macOS 13 的 `SMAppService`。
- **真实壁纸 + 毛玻璃**：窗口背后是系统 `.behindWindow` 模糊，不是原型里的渐变桌面。

## 与 Make 原型的一致性

界面（层级、间距、字号、圆角、渐变、动效）按 Make 第 23 版逐屏复刻，CSS 为原型样式原样搬运（`macos/web/src/design.css`，1856 行），只额外叠加了一层去掉「假桌面」的原生适配样式。

明确的四处差异都属于「网页 → 原生外壳」的必要替换：

1. 原型自绘的假 macOS 菜单栏换成真实菜单栏与 `NSStatusItem`。
2. 原型的桌面渐变、光斑与操作提示条不再渲染，改为透明窗口 + 系统壁纸。
3. 原型的 60 秒专注是演示用的加速值，正式版按 20-20-20 法则恢复为 20 分钟专注 / 20 秒休息（`macos/web/src/App.tsx` 顶部的 `SESSION_SECONDS`）。
4. 原型没有的窗口圆角遮罩、全屏休息层由原生面板提供。

## 验证

构建由 GitHub Actions 的 `macos-15` runner 完成（`.github/workflows/macos.yml`）：类型检查、Vite 构建、`swiftc` 双架构编译、`lipo` 合成、图标生成、bundle 结构校验、ad-hoc 签名、zip 打包。仓库按约定不在本机编译。

## 已知限制

- 未签名、未公证：首次启动需要右键「打开」，或在「系统设置 → 隐私与安全性」中放行。
- 没有云同步、账号、导出/导入；统计只在本次运行内累计。
- 多显示器只覆盖主屏的休息层。
