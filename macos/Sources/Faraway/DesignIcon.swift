import AppKit

/// The menu-bar eye glyph, drawn from the same geometry as the design's SVG
/// icon so the status item matches the mock menu bar. Rendered as a template
/// image, so macOS tints it for light/dark menu bars automatically.
enum DesignIcon {
    static func eye(size: CGFloat = 18, dot: Bool = false) -> NSImage {
        // `flipped: true` gives the drawing handler the same top-left origin and
        // y-down axis as the design's SVG, so the coordinates transfer verbatim.
        let image = NSImage(size: NSSize(width: size, height: size), flipped: true) { _ in
            let unit = size / 24.0

            NSColor.black.setStroke()
            NSColor.black.setFill()

            let lens = NSBezierPath()
            lens.move(to: NSPoint(x: 2.5 * unit, y: 12 * unit))
            lens.curve(
                to: NSPoint(x: 21.5 * unit, y: 12 * unit),
                controlPoint1: NSPoint(x: 7.0 * unit, y: 4.4 * unit),
                controlPoint2: NSPoint(x: 17.0 * unit, y: 4.4 * unit)
            )
            lens.curve(
                to: NSPoint(x: 2.5 * unit, y: 12 * unit),
                controlPoint1: NSPoint(x: 17.0 * unit, y: 19.6 * unit),
                controlPoint2: NSPoint(x: 7.0 * unit, y: 19.6 * unit)
            )
            lens.close()
            lens.lineWidth = 2.0 * unit
            lens.lineJoinStyle = .round
            lens.lineCapStyle = .round
            lens.stroke()

            let pupil = NSBezierPath(
                ovalIn: NSRect(
                    x: (12 - 2.75) * unit,
                    y: (12 - 2.75) * unit,
                    width: 5.5 * unit,
                    height: 5.5 * unit
                )
            )
            pupil.lineWidth = 2.0 * unit
            pupil.stroke()

            if dot {
                // The design overlays the running dot at the icon's top-right
                // corner (`.running-dot { top: 3px; right: 2px }`).
                let r = 2.1
                let marker = NSBezierPath(
                    ovalIn: NSRect(
                        x: (19.0 - r) * unit,
                        y: (5.0 - r) * unit,
                        width: 2 * r * unit,
                        height: 2 * r * unit
                    )
                )
                marker.fill()
            }

            return true
        }

        image.isTemplate = true
        return image
    }

    /// The design surfaces a filled dot on the eye while a session is running.
    static func statusImage(for session: String) -> NSImage {
        eye(size: 18, dot: session == "running")
    }
}
