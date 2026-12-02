import Cocoa
import Carbon.HIToolbox

/// System-wide hot keys registered through Carbon. Unlike `NSEvent` global
/// monitors these need no Accessibility permission, which matters for a
/// distributed, unsigned build.
final class HotKeyCenter {
    static let shared = HotKeyCenter()

    private var handlers: [UInt32: () -> Void] = [:]
    private var registrations: [EventHotKeyRef] = []
    private var nextIdentifier: UInt32 = 1
    private var installedHandler: EventHandlerRef?

    private init() {}

    /// Registers `keyCode` + Carbon `modifiers` and returns the identifier.
    @discardableResult
    func register(keyCode: UInt32, modifiers: UInt32, action: @escaping () -> Void) -> UInt32? {
        installHandlerIfNeeded()

        let identifier = nextIdentifier
        nextIdentifier += 1

        var hotKeyRef: EventHotKeyRef?
        let hotKeyID = EventHotKeyID(signature: Self.signature, id: identifier)
        let status = RegisterEventHotKey(
            keyCode,
            modifiers,
            hotKeyID,
            GetApplicationEventTarget(),
            0,
            &hotKeyRef
        )

        guard status == noErr, let hotKeyRef else {
            NSLog("Faraway: hot key \(keyCode) registration failed (\(status))")
            return nil
        }

        registrations.append(hotKeyRef)
        handlers[identifier] = action
        return identifier
    }

    fileprivate func fire(_ identifier: UInt32) {
        handlers[identifier]?()
    }

    private static let signature: OSType = 0x4652_5741 // "FRWA"

    private func installHandlerIfNeeded() {
        guard installedHandler == nil else { return }

        var spec = EventTypeSpec(
            eventClass: OSType(kEventClassKeyboard),
            eventKind: UInt32(kEventHotKeyPressed)
        )
        let context = Unmanaged.passUnretained(self).toOpaque()

        InstallEventHandler(
            GetApplicationEventTarget(),
            { _, event, userData in
                guard let event, let userData else { return OSStatus(eventNotHandledErr) }

                var identifier = EventHotKeyID()
                let status = GetEventParameter(
                    event,
                    EventParamName(kEventParamDirectObject),
                    EventParamType(typeEventHotKeyID),
                    nil,
                    MemoryLayout<EventHotKeyID>.size,
                    nil,
                    &identifier
                )
                guard status == noErr else { return OSStatus(eventNotHandledErr) }

                let center = Unmanaged<HotKeyCenter>.fromOpaque(userData).takeUnretainedValue()
                center.fire(identifier.id)
                return noErr
            },
            1,
            &spec,
            context,
            &installedHandler
        )
    }
}
