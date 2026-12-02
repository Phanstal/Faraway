import AppKit
import WebKit

/// Locates the Vite build that ships inside `Contents/Resources/web`.
enum WebAssets {
    static func root() -> URL? {
        let candidates: [URL?] = [
            Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true),
            Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/web", isDirectory: true),
            ProcessInfo.processInfo.environment["FARAWAY_WEB_ROOT"].map {
                URL(fileURLWithPath: $0, isDirectory: true)
            },
        ]

        for candidate in candidates {
            guard let url = candidate else { continue }
            let index = url.appendingPathComponent("index.html")
            if FileManager.default.fileExists(atPath: index.path) {
                return url
            }
        }
        return nil
    }
}

/// Serves the bundle over `faraway://app/…` so absolute asset URLs and fonts
/// resolve exactly like they do on a normal HTTP origin.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "faraway"
    static let host = "app"

    private let root: URL

    init(root: URL) {
        self.root = root.standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }

        var relative = url.path
        if relative.isEmpty || relative == "/" {
            relative = "/index.html"
        }

        let file = root.appendingPathComponent(String(relative.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.path), let data = try? Data(contentsOf: file) else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        let mime = Self.mimeType(for: file.pathExtension)
        let response = URLResponse(
            url: url,
            mimeType: mime,
            expectedContentLength: data.count,
            textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil
        )

        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private static func mimeType(for pathExtension: String) -> String {
        switch pathExtension.lowercased() {
        case "html", "htm": return "text/html"
        case "css": return "text/css"
        case "js", "mjs": return "text/javascript"
        case "json": return "application/json"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "map": return "application/json"
        default: return "application/octet-stream"
        }
    }
}
