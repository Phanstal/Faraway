import Foundation
import ServiceManagement

/// Launch-at-login through the modern API. Older systems and unbundled dev runs
/// simply report `false` and ignore the toggle instead of crashing.
enum LaunchAtLogin {
    static var isEnabled: Bool {
        guard Bundle.main.bundleIdentifier != nil else { return false }
        if #available(macOS 13.0, *) {
            return SMAppService.mainApp.status == .enabled
        }
        return false
    }

    static func set(_ enabled: Bool) {
        guard Bundle.main.bundleIdentifier != nil else { return }
        guard #available(macOS 13.0, *) else { return }

        do {
            if enabled {
                if SMAppService.mainApp.status != .enabled {
                    try SMAppService.mainApp.register()
                }
            } else {
                if SMAppService.mainApp.status == .enabled {
                    try SMAppService.mainApp.unregister()
                }
            }
        } catch {
            NSLog("Faraway: launch-at-login update failed: \(error)")
        }
    }
}
