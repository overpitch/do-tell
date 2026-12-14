// Draws Do Tell's Dock icon: a yellow comic-book speech bubble with a heavy black
// outline, saying "do" over "tell", on white. The white fills the whole square: macOS rounds
// the corners itself, and would otherwise shrink the icon onto a gray tile.
// Usage: swift make-icon.swift <output.iconset folder>
import Cocoa

let out = CommandLine.arguments[1]
// Sizes, in a 1024-unit square. ICON_* settings let a mockup try other sizes without changing this file.
let env = ProcessInfo.processInfo.environment
let grow = CGFloat(Double(env["ICON_GROW"] ?? "") ?? 1.15)      // the bubble's size, around the middle
let textSize = CGFloat(Double(env["ICON_TEXT"] ?? "") ?? 330)  // letter size
let lineGap = CGFloat(Double(env["ICON_GAP"] ?? "") ?? 280)    // baseline to baseline
let withCard = (env["ICON_CARD"] ?? "0") != "0"                // the white rounded square behind the bubble
let tile = env["ICON_TILE"] ?? "full"   // "full": a background filling the whole square; "std": Apple's rounded square
let tileColor = env["ICON_TILE_COLOR"] ?? "ffffff"
let outline = CGFloat(Double(env["ICON_LINE"] ?? "") ?? 50)
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

// The bubble, in a 1024-unit square measured from the top-left (as in mockups/icons-dotell-b.html).
func bubble() -> CGPath {
    let p = CGMutablePath()
    p.move(to: CGPoint(x: 520, y: 150))
    p.addCurve(to: CGPoint(x: 900, y: 450), control1: CGPoint(x: 790, y: 150), control2: CGPoint(x: 900, y: 290))
    p.addCurve(to: CGPoint(x: 540, y: 742), control1: CGPoint(x: 900, y: 620), control2: CGPoint(x: 760, y: 735))
    p.addCurve(to: CGPoint(x: 380, y: 727), control1: CGPoint(x: 480, y: 744), control2: CGPoint(x: 425, y: 737))
    p.addLine(to: CGPoint(x: 190, y: 870))
    p.addLine(to: CGPoint(x: 250, y: 680))
    p.addCurve(to: CGPoint(x: 124, y: 450), control1: CGPoint(x: 165, y: 630), control2: CGPoint(x: 124, y: 545))
    p.addCurve(to: CGPoint(x: 520, y: 150), control1: CGPoint(x: 124, y: 290), control2: CGPoint(x: 250, y: 150))
    p.closeSubpath()
    return p
}

func draw(_ px: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                               bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    let cg = ctx.cgContext
    let k = CGFloat(px) / 1024

    // Work in the 1024 square, top-left origin, like the mockup.
    cg.translateBy(x: 0, y: CGFloat(px))
    cg.scaleBy(x: k, y: -k)

    if !tile.isEmpty {
        let v = Int(tileColor, radix: 16) ?? 0xffffff
        cg.setFillColor(CGColor(red: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1))
        if tile == "full" { cg.fill(CGRect(x: 0, y: 0, width: 1024, height: 1024)) }
        else { cg.addPath(CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), cornerWidth: 185, cornerHeight: 185, transform: nil)); cg.fillPath() }
    }
    // White card with a light edge.
    if withCard {
    let card = CGPath(roundedRect: CGRect(x: 92, y: 92, width: 840, height: 840), cornerWidth: 190, cornerHeight: 190, transform: nil)
    cg.addPath(card)
    cg.setFillColor(NSColor.white.cgColor)
    cg.fillPath()
    cg.addPath(card)
    cg.setStrokeColor(NSColor(calibratedRed: 0.85, green: 0.84, blue: 0.81, alpha: 1).cgColor)
    cg.setLineWidth(6)
    cg.strokePath()
    }

    // The bubble: yellow, heavy black outline.
    cg.saveGState()
    cg.translateBy(x: 512, y: 500)
    cg.scaleBy(x: grow, y: grow)
    cg.translateBy(x: -512, y: -500)
    cg.addPath(bubble())
    cg.setFillColor(NSColor(calibratedRed: 1.0, green: 0.882, blue: 0.302, alpha: 1).cgColor)
    cg.fillPath()
    cg.addPath(bubble())
    cg.setStrokeColor(NSColor(calibratedWhite: 0.114, alpha: 1).cgColor)
    cg.setLineWidth(outline / grow)
    cg.setLineJoin(.round)
    cg.strokePath()
    cg.restoreGState()

    // The words, tipped slightly, as in a comic. Text is drawn the right way up, so flip back around each line.
    let font = NSFont(name: "MarkerFelt-Wide", size: textSize) ?? NSFont.boldSystemFont(ofSize: textSize * 0.85)
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: NSColor(calibratedWhite: 0.114, alpha: 1)]
    cg.saveGState()
    cg.translateBy(x: 512, y: 450)
    cg.rotate(by: -7 * .pi / 180)
    cg.translateBy(x: -512, y: -450)
    // The two lines sit around the middle of the bubble's body.
    let cy = 500 + (438 - 500) * grow
    let first = cy + 0.36 * textSize - lineGap / 2
    for (word, cx, baseline) in [("do", 440, first), ("tell", 530, first + lineGap)] {
        let str = NSAttributedString(string: word, attributes: attrs)
        let w = str.size().width
        cg.saveGState()
        cg.translateBy(x: CGFloat(cx) - w / 2, y: CGFloat(baseline))
        cg.scaleBy(x: 1, y: -1)
        let line = CTLineCreateWithAttributedString(str)
        cg.textPosition = .zero
        CTLineDraw(line, cg)
        cg.restoreGState()
    }
    cg.restoreGState()

    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}

for base in [16, 32, 128, 256, 512] {
    try! draw(base).write(to: URL(fileURLWithPath: "\(out)/icon_\(base)x\(base).png"))
    try! draw(base * 2).write(to: URL(fileURLWithPath: "\(out)/icon_\(base)x\(base)@2x.png"))
}
