import AppKit

let applicationDelegate = AppDelegate()
let application = NSApplication.shared
application.delegate = applicationDelegate
application.setActivationPolicy(.accessory)
application.run()
