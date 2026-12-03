import AppKit
import Carbon.HIToolbox

final class AppDelegate: NSObject, NSApplicationDelegate, SurfaceHostDelegate {
    private var statusItem: NSStatusItem?
    private var host: SurfaceHost?
    private var session = "idle"
    private var activityToken: NSObjectProtocol?
    private var didPresentOnce = false
    /// Mirrors the design's `mainWindowOpen`: the close control collapses the
    /// window, and only an explicit reveal brings it back.
    private var windowOpen = true

    // MARK: - Lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = buildMainMenu()
        configureStatusItem()

        let host = SurfaceHost(
            assets: WebAssets.root() ?? Bundle.main.bundleURL,
            launchAtLogin: LaunchAtLogin.isEnabled
        )
        host.delegate = self
        host.popoverAnchor = { [weak self] in self?.statusItemScreenRect() }
        host.onEscape = { [weak self] in self?.handleEscape() }
        host.onReady = { [weak self] in self?.presentFirstSurface() }
        self.host = host
        host.load()

        registerGlobalShortcuts()
        installEscapeMonitor()

        // Fallback so the app is still usable if first paint never reports back.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            self?.presentFirstSurface()
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        keepAwake(false)
    }

    /// WKWebView swallows most key events, so Escape is observed globally for
    /// this app instead of relying on `cancelOperation` alone.
    private func installEscapeMonitor() {
        _ = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.keyCode == 53 else { return event }
            self?.handleEscape()
            return nil
        }
    }

    private func presentFirstSurface() {
        guard !didPresentOnce else { return }
        didPresentOnce = true
        showWindow()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    // MARK: - Status item

    private func configureStatusItem() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let button = item.button {
            button.image = DesignIcon.statusImage(for: session)
            button.image?.isTemplate = true
            button.imagePosition = .imageOnly
            button.toolTip = "Faraway"
            button.target = self
            button.action = #selector(statusItemClicked)
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
        }
        statusItem = item
    }

    private func statusItemScreenRect() -> NSRect? {
        guard let button = statusItem?.button, let window = button.window else { return nil }
        let rectInWindow = button.convert(button.bounds, to: nil)
        return window.convertToScreen(rectInWindow)
    }

    private func updateStatusIcon() {
        statusItem?.button?.image = DesignIcon.statusImage(for: session)
        statusItem?.button?.image?.isTemplate = true
    }

    @objc private func statusItemClicked() {
        let isRightClick = NSApp.currentEvent?.type == .rightMouseUp
            || NSApp.currentEvent?.modifierFlags.contains(.control) == true

        if isRightClick {
            showStatusMenu()
            return
        }

        guard let host else { return }
        if session == "resting" {
            host.show(.rest)
            return
        }
        if host.isShowingPopover {
            host.hide()
        } else if host.consumeRecentAutoHide() {
            // The click that closed the popover already did the toggling.
        } else {
            host.show(.popover)
        }
    }

    private func showStatusMenu() {
        guard let statusItem else { return }
        let menu = buildStatusMenu()
        statusItem.menu = menu
        statusItem.button?.performClick(nil)
        statusItem.menu = nil
    }

    // MARK: - Surfaces

    private func showWindow() {
        windowOpen = true
        host?.send("windowShown")
        host?.show(.window)
    }

    private func handleEscape() {
        guard let host else { return }
        switch host.surface {
        case .popover:
            host.hide()
        case .window:
            // Closing the main window must leave the popover offering to reopen
            // it, so the web layer is told the window is gone.
            windowOpen = false
            host.send("windowHidden")
            host.hide()
        case .rest:
            break
        }
    }

    // MARK: - SurfaceHostDelegate

    func surfaceHost(_ host: SurfaceHost, didChangeSession session: String) {
        let previous = self.session
        self.session = session
        updateStatusIcon()
        keepAwake(session == "running" || session == "resting")

        if session == "resting", previous != "resting" {
            host.show(.rest)
        } else if session != "resting", previous == "resting" {
            // The design keeps the window hidden after a break if the user had
            // collapsed it, so the break must not resurrect it unasked.
            if windowOpen {
                host.show(.window)
            } else {
                host.hide()
            }
        }
    }

    func surfaceHost(_ host: SurfaceHost, didRequestWindow surface: Surface) {
        showWindow()
    }

    func surfaceHost(_ host: SurfaceHost, didRequestWindowVisibility open: Bool) {
        windowOpen = open
        if open {
            showWindow()
        } else {
            host.hide()
        }
    }

    func surfaceHost(_ host: SurfaceHost, didSetLaunchAtLogin enabled: Bool) {
        LaunchAtLogin.set(enabled)
    }

    // MARK: - App Nap

    /// Keeps App Nap from throttling the web timers while a session runs, without
    /// stopping the Mac or the display from sleeping: a 20-minute focus block
    /// should never hold the screen awake.
    private func keepAwake(_ awake: Bool) {
        if awake {
            guard activityToken == nil else { return }
            activityToken = ProcessInfo.processInfo.beginActivity(
                options: [.userInitiatedAllowingIdleSystemSleep],
                reason: "Focus or eye-break timer is running"
            )
        } else if let token = activityToken {
            ProcessInfo.processInfo.endActivity(token)
            activityToken = nil
        }
    }

    // MARK: - Global shortcuts

    private func registerGlobalShortcuts() {
        HotKeyCenter.shared.register(
            keyCode: UInt32(kVK_Space),
            modifiers: UInt32(optionKey)
        ) { [weak self] in
            self?.host?.send("startPause")
        }

        HotKeyCenter.shared.register(
            keyCode: UInt32(kVK_ANSI_F),
            modifiers: UInt32(optionKey)
        ) { [weak self] in
            self?.showWindow()
        }
    }

    // MARK: - Menus

    private func buildMainMenu() -> NSMenu {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu(title: "Faraway")
        appMenu.addItem(
            withTitle: "About Faraway",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: ""
        )
        appMenu.addItem(.separator())
        appMenu.addItem(
            withTitle: "Preferences…",
            action: #selector(openSettings),
            keyEquivalent: ","
        ).target = self
        appMenu.addItem(.separator())
        appMenu.addItem(
            withTitle: "Hide Faraway",
            action: #selector(NSApplication.hide(_:)),
            keyEquivalent: "h"
        )
        appMenu.addItem(
            withTitle: "Quit Faraway",
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q"
        )
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        let sessionMenuItem = NSMenuItem()
        let sessionMenu = NSMenu(title: "Session")
        sessionMenu.addItem(
            withTitle: "Start or Pause",
            action: #selector(startOrPause),
            keyEquivalent: ""
        ).target = self
        sessionMenu.addItem(
            withTitle: "Rest Preview",
            action: #selector(restPreview),
            keyEquivalent: ""
        ).target = self
        sessionMenu.addItem(.separator())
        sessionMenu.addItem(
            withTitle: "End Eye Break",
            action: #selector(endBreak),
            keyEquivalent: ""
        ).target = self
        sessionMenuItem.submenu = sessionMenu
        mainMenu.addItem(sessionMenuItem)

        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Timer", action: #selector(showTimer), keyEquivalent: "1")
            .target = self
        viewMenu.addItem(withTitle: "Statistics", action: #selector(showStatistics), keyEquivalent: "2")
            .target = self
        viewMenu.addItem(withTitle: "Settings", action: #selector(openSettings), keyEquivalent: "3")
            .target = self
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Show Faraway Window", action: #selector(showWindowAction), keyEquivalent: "")
            .target = self
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        return mainMenu
    }

    private func buildStatusMenu() -> NSMenu {
        let menu = NSMenu()

        menu.addItem(withTitle: "Open Faraway", action: #selector(showWindowAction), keyEquivalent: "")
            .target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Start or Pause", action: #selector(startOrPause), keyEquivalent: "")
            .target = self
        menu.addItem(withTitle: "Rest Preview", action: #selector(restPreview), keyEquivalent: "")
            .target = self

        let launchItem = menu.addItem(
            withTitle: "Launch at Login",
            action: #selector(toggleLaunchAtLogin),
            keyEquivalent: ""
        )
        launchItem.target = self
        launchItem.state = LaunchAtLogin.isEnabled ? .on : .off

        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Faraway", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        return menu
    }

    @objc private func showWindowAction() {
        showWindow()
    }

    @objc private func startOrPause() {
        showWindow()
        host?.send("startPause")
    }

    @objc private func restPreview() {
        host?.send("restPreview")
    }

    @objc private func endBreak() {
        host?.send("timer")
    }

    @objc private func showTimer() {
        showWindow()
        host?.send("timer")
    }

    @objc private func showStatistics() {
        showWindow()
        host?.send("statistics")
    }

    @objc private func openSettings() {
        showWindow()
        host?.send("settings")
    }

    @objc private func toggleLaunchAtLogin() {
        host?.send("toggleLaunchAtLogin")
    }
}
