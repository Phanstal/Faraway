import AppKit
import WebKit

enum Surface: String {
    case window
    case popover
    case rest
}

protocol SurfaceHostDelegate: AnyObject {
    func surfaceHost(_ host: SurfaceHost, didChangeSession session: String)
    func surfaceHost(_ host: SurfaceHost, didRequestWindow surface: Surface)
    func surfaceHost(_ host: SurfaceHost, didRequestWindowVisibility open: Bool)
    func surfaceHost(_ host: SurfaceHost, didSetLaunchAtLogin enabled: Bool)
}

/// A borderless, non-activating panel that can still take keyboard focus, so the
/// menu bar popover never steals focus from the app the user is working in while
/// the settings view can still edit task names.
final class SurfacePanel: NSPanel {
    var onCancel: (() -> Void)?

    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }

    override func cancelOperation(_ sender: Any?) {
        onCancel?()
    }
}

/// Owns the one live WKWebView. A single web view means the React tree (and the
/// focus timer that lives in it) survives every surface switch; the panel itself
/// is re-shaped around it.
final class SurfaceHost: NSObject, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    weak var delegate: SurfaceHostDelegate?

    /// Returns the status item button's screen rect, used to anchor the popover.
    var popoverAnchor: (() -> NSRect?)?
    /// Called when the user presses Escape while a surface is focused.
    var onEscape: (() -> Void)?
    /// Called once, after the bundled web surface has painted for the first time.
    var onReady: (() -> Void)?

    private(set) var surface: Surface = .window

    private let panel: SurfacePanel
    private let container = NSView()
    private let effectView = NSVisualEffectView()
    private let webView: WKWebView
    private var heights: [Surface: CGFloat] = [:]
    private var isReady = false
    private var lastAutoHide: Date?

    private static let windowWidth: CGFloat = 420
    private static let popoverWidth: CGFloat = 320
    private static let windowRadius: CGFloat = 28
    private static let popoverRadius: CGFloat = 24

    var isVisible: Bool { panel.isVisible }
    var isShowingPopover: Bool { surface == .popover && panel.isVisible }

    init(assets: URL, launchAtLogin: Bool) {
        let frame = NSRect(x: 0, y: 0, width: Self.windowWidth, height: 640)

        panel = SurfacePanel(
            contentRect: frame,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(
            WebSchemeHandler(root: assets),
            forURLScheme: WebSchemeHandler.scheme
        )
        configuration.suppressesIncrementalRendering = false

        let controller = WKUserContentController()
        controller.addUserScript(
            WKUserScript(
                source: """
                window.__farawaySurface = "window";
                window.__farawayConfig = { launchAtLogin: \(launchAtLogin ? "true" : "false") };
                """,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
        )
        configuration.userContentController = controller

        webView = WKWebView(frame: frame, configuration: configuration)

        super.init()

        controller.add(self, name: "faraway")

        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.level = .normal
        panel.isFloatingPanel = false
        panel.hidesOnDeactivate = false
        panel.becomesKeyOnlyIfNeeded = false
        panel.isReleasedWhenClosed = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.appearance = NSAppearance(named: .aqua)
        panel.delegate = self
        panel.onCancel = { [weak self] in self?.onEscape?() }

        container.frame = panel.contentRect(forFrameRect: panel.frame)
        container.autoresizingMask = [.width, .height]
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor.clear.cgColor

        effectView.frame = container.bounds
        effectView.autoresizingMask = [.width, .height]
        effectView.blendingMode = .behindWindow
        effectView.material = .popover
        effectView.state = .active
        effectView.appearance = NSAppearance(named: .aqua)
        container.addSubview(effectView)

        webView.frame = container.bounds
        webView.autoresizingMask = [.width, .height]
        webView.underPageBackgroundColor = .clear
        webView.allowsMagnification = false
        webView.navigationDelegate = self
        container.addSubview(webView)

        panel.contentView = container
    }

    // MARK: - Lifecycle

    func load() {
        let url = URL(string: "\(WebSchemeHandler.scheme)://\(WebSchemeHandler.host)/index.html")
        guard let url else { return }
        webView.load(URLRequest(url: url))
    }

    func show(_ next: Surface) {
        let changed = next != surface
        surface = next
        applyStyle()
        applyFrame(animated: changed)
        if changed || !isReady {
            pushSurface()
        }
        panel.makeKeyAndOrderFront(nil)
        // The popover behaves like a status-bar menu: it takes keys without
        // pulling the whole app in front of what the user is working on.
        if next != .popover {
            if #available(macOS 14.0, *) {
                NSApp.activate()
            } else {
                NSApp.activate(ignoringOtherApps: true)
            }
        }
    }

    func hide() {
        panel.orderOut(nil)
    }

    /// A click on the status item steals key from the popover, which dismisses it
    /// before the button action runs. The toggle consumes this flag so the same
    /// click does not immediately reopen the panel.
    func consumeRecentAutoHide(within window: TimeInterval = 0.3) -> Bool {
        guard let lastAutoHide else { return false }
        self.lastAutoHide = nil
        return Date().timeIntervalSince(lastAutoHide) < window
    }

    /// Sends a `window.__faraway.action(...)` command to the web layer.
    func send(_ command: String) {
        let script = "window.__faraway && window.__faraway.action('\(command)')"
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    // MARK: - Chrome

    private func applyStyle() {
        switch surface {
        case .window:
            panel.level = .normal
            panel.hasShadow = true
            effectView.material = .popover
            effectView.maskImage = Self.roundedMask(radius: Self.windowRadius)
        case .popover:
            panel.level = .statusBar
            panel.hasShadow = true
            effectView.material = .popover
            effectView.maskImage = Self.roundedMask(radius: Self.popoverRadius)
        case .rest:
            panel.level = .statusBar
            panel.hasShadow = false
            effectView.material = .popover
            effectView.maskImage = nil
        }
    }

    private func applyFrame(animated: Bool) {
        guard let screen = targetScreen() else { return }
        let visible = screen.visibleFrame

        switch surface {
        case .window:
            let size = NSSize(width: Self.windowWidth, height: heights[.window] ?? 628)
            let origin = NSPoint(
                x: visible.midX - size.width / 2,
                y: visible.midY - size.height / 2
            )
            setFrame(NSRect(origin: origin, size: size), animated: animated)
        case .popover:
            let size = NSSize(width: Self.popoverWidth, height: heights[.popover] ?? 360)
            let anchor = popoverAnchor?()
                ?? NSRect(x: visible.maxX - 40, y: visible.maxY, width: 22, height: 22)
            var x = anchor.midX - size.width / 2
            x = min(max(x, visible.minX + 8), visible.maxX - size.width - 8)
            let top = anchor.minY - 6
            setFrame(
                NSRect(x: x, y: top - size.height, width: size.width, height: size.height),
                animated: animated
            )
        case .rest:
            // `visibleFrame` rather than `frame`: the design's rest layer sits under
            // the (mock) menu bar, and here the real menu bar should stay reachable
            // instead of being covered by the break panel.
            setFrame(screen.visibleFrame, animated: animated)
        }
    }

    private func setFrame(_ frame: NSRect, animated: Bool) {
        if panel.frame.equalTo(frame) { return }
        panel.setFrame(frame, display: true, animate: animated)
    }

    private func targetScreen() -> NSScreen? {
        if let anchor = popoverAnchor?(),
           let screen = NSScreen.screens.first(where: {
               $0.frame.contains(NSPoint(x: anchor.midX, y: anchor.midY))
           }) {
            return screen
        }
        return NSScreen.main ?? NSScreen.screens.first
    }

    private func pushSurface() {
        guard isReady else { return }
        webView.evaluateJavaScript(
            "window.__faraway && window.__faraway.setSurface('\(surface.rawValue)')",
            completionHandler: nil
        )
    }

    private static func roundedMask(radius: CGFloat) -> NSImage {
        let edge = radius * 2 + 1
        let image = NSImage(size: NSSize(width: edge, height: edge), flipped: false) { rect in
            NSColor.black.setFill()
            NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
            return true
        }
        image.capInsets = NSEdgeInsets(top: radius, left: radius, bottom: radius, right: radius)
        image.resizingMode = .stretch
        return image
    }

    // MARK: - Sizing

    private func handleSize(height: CGFloat) {
        let clamped = min(max(height, 120), 4000)
        heights[surface] = clamped
        guard surface != .rest else { return }
        applyFrame(animated: false)
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        switch type {
        case "state":
            let session = body["session"] as? String ?? "idle"
            delegate?.surfaceHost(self, didChangeSession: session)
        case "height":
            let height = (body["height"] as? NSNumber)?.doubleValue ?? 0
            handleSize(height: CGFloat(height))
        case "launchAtLogin":
            let enabled = (body["enabled"] as? NSNumber)?.boolValue
                ?? (body["enabled"] as? Bool)
                ?? false
            delegate?.surfaceHost(self, didSetLaunchAtLogin: enabled)
        case "reveal":
            delegate?.surfaceHost(self, didRequestWindow: .window)
        case "windowVisibility":
            let open = (body["open"] as? NSNumber)?.boolValue
                ?? (body["open"] as? Bool)
                ?? true
            delegate?.surfaceHost(self, didRequestWindowVisibility: open)
        default:
            break
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isReady = true
        pushSurface()
        applyFrame(animated: false)
        onReady?()
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        NSLog("Faraway: web content failed to load: \(error)")
    }

    // MARK: - NSWindowDelegate

    func windowDidResignKey(_ notification: Notification) {
        guard surface == .popover, panel.isVisible else { return }
        lastAutoHide = Date()
        hide()
    }
}
