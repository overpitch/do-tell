// Draws Tell's Dock icon: a serif "T" on warm paper, with a highlighter stroke.
// Usage: swift make-icon.swift <output.iconset folder>
import Cocoa

let out = CommandLine.arguments[1]
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

func draw(_ px: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                               bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let s = CGFloat(px)
    let inset = s * 0.09
    let card = NSRect(x: inset, y: inset, width: s - 2 * inset, height: s - 2 * inset)
    let path = NSBezierPath(roundedRect: card, xRadius: s * 0.18, yRadius: s * 0.18)
    NSColor(calibratedRed: 0.984, green: 0.980, blue: 0.969, alpha: 1).setFill()
    path.fill()
    NSColor(calibratedWhite: 0.80, alpha: 1).setStroke()
    path.lineWidth = max(1, s * 0.008)
    path.stroke()
    // highlighter stroke
    NSColor(calibratedRed: 1.0, green: 0.898, blue: 0.541, alpha: 1).setFill()
    NSBezierPath(roundedRect: NSRect(x: s * 0.22, y: s * 0.30, width: s * 0.56, height: s * 0.16), xRadius: s * 0.03, yRadius: s * 0.03).fill()
    let font = NSFont(name: "Georgia-Bold", size: s * 0.58) ?? NSFont.boldSystemFont(ofSize: s * 0.58)
    let str = NSAttributedString(string: "T", attributes: [.font: font, .foregroundColor: NSColor(calibratedWhite: 0.11, alpha: 1)])
    let sz = str.size()
    str.draw(at: NSPoint(x: (s - sz.width) / 2, y: (s - sz.height) / 2 + s * 0.02))
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}

for base in [16, 32, 128, 256, 512] {
    try! draw(base).write(to: URL(fileURLWithPath: "\(out)/icon_\(base)x\(base).png"))
    try! draw(base * 2).write(to: URL(fileURLWithPath: "\(out)/icon_\(base)x\(base)@2x.png"))
}
