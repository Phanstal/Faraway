# Faraway for macOS 0.2.0 发布说明

`0.2.0` 把 macOS 版对齐到 Figma Make 的第 25 版（2026-12-03 09:57，`Clarify main window minimize icon`），主窗口、菜单栏浮层与全屏休息层三个表面重新逐像素核对过；同时按需求补上了 `.dmg` 安装包。移动端 0.1.4 不受影响，两者版本号与发布流程完全分开。

- Bundle ID：`com.phanstal.faraway.macos`
- 版本：`0.2.0`
- 架构：Universal 2（arm64 + x86_64）
- 最低系统：macOS 13.0

## 下载

- `Faraway-macos.dmg` — 打开后把 `Faraway.app` 拖到「应用程序」。**推荐**。
- `Faraway-macos.zip` — 解压后得到 `Faraway.app`，适合脚本或无 `hdiutil` 的环境。
- 直链：<https://github.com/Phanstal/Faraway/releases/download/macos-v0.2.0/Faraway-macos.dmg>
- macOS 版本独立打标签（`macos-v*`），不占用移动端的 `releases/latest`。

未做 Apple 公证，首次打开请右键 →「打开」。

## 界面

| 主窗口 · 专注                                                                                     | 菜单栏浮层                                                                                          | 全屏眼休息                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![专注](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-timer.png) | ![浮层](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-popover.png) | ![休息](https://raw.githubusercontent.com/Phanstal/Faraway/main/docs/screenshots/macos-rest.png) |

更多截图（统计、设置、运行中、窗口已收起）见 [`macos/README.md`](../macos/README.md)。

## 本次更新

- **主窗口可收起**：新增右上角的收起按钮。点它主窗口会真的消失（不是只在原型里被隐藏），菜单栏浮层随之出现「恢复窗口」按钮，点一下再把窗口叫回来；`Esc` 关窗口走同一条路径。图标、悬停态、30×30 / 圆角 10 / 右 17 顶 17 的位置与第 25 版一致。
- **浮层头部改版**：齿轮与恢复按钮组成 `.popover-actions`，间距 4pt；两个按钮都带 `title` 提示。窗口收起时头部的两个按钮不会挤压左侧的状态文本。
- **主窗口内边距修正**：原型在视口窄于 620px 时会把 `.window-content` 的左右内边距压到 22px（那是给手机屏幕准备的）。原生窗口固定 420pt，因此按桌面档恢复成 30pt —— 现在标题、任务胶囊、专注环、主按钮、今日卡片、底部导航的相对坐标与 Make 在 1200px 画布下逐项一致。
- **菜单栏图标与浮层**：`NSStatusItem` 的状态点语义、浮层 320pt 宽度与锚点位置、齿轮跳转设置页的行为保持不变。
- **`.dmg` 打包**：`macos/scripts/build.sh` 新增 `hdiutil` 步骤，产出带 `/Applications` 快捷方式的 `Faraway-macos.dmg`；CI 会挂载校验内容结构并上传发布。

## 与 Make 原型的一致性

界面（层级、间距、字号、圆角、渐变、动效、文案）按 Make 第 25 版逐屏复刻，CSS 为原型样式原样搬运（`macos/web/src/design.css`，1894 行；只把图标 URL 换成本地资源），`App.tsx` 按原型 `App.tsx` 逐段移植，另叠加一层去掉「假桌面」的原生适配样式。

明确的四处差异都属于「网页 → 原生外壳」的必要替换：

1. 原型自绘的假 macOS 菜单栏换成真实菜单栏与 `NSStatusItem`。
2. 原型的桌面渐变、光斑与操作提示条不再渲染，改为透明窗口 + 系统壁纸。
3. 原型的 60 秒专注是演示用的加速值，正式版按 20-20-20 法则恢复为 20 分钟专注 / 20 秒休息（`macos/web/src/App.tsx` 顶部的 `SESSION_SECONDS`）。
4. 原型没有的窗口圆角遮罩、全屏休息层由原生面板提供。

原型里的「收起主窗口」是网页上的一个状态；原生版把它接成了真实行为：收起 = 隐藏面板，恢复 = 重新居中显示，任何一侧操作都会通过桥接协议同步另一侧。

## 验证

构建由 GitHub Actions 的 `macos-15` runner 完成（`.github/workflows/macos.yml`）：类型检查、Vite 构建、`swiftc` 双架构编译、`lipo` 合成、图标生成、bundle 结构校验、ad-hoc 签名、zip + dmg 打包、挂载 dmg 复核内容。仓库按约定不在本机编译。

## 已知限制

- 未签名、未公证：首次启动需要右键「打开」，或在「系统设置 → 隐私与安全性」中放行。
- 没有云同步、账号、导出/导入；统计只在本次运行内累计。
- 多显示器只覆盖主屏的休息层。
