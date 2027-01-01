// Tell for Mac: a window around the Tell editor page.
// The page (in web/) does the editing and coloring. This file gives it a real
// Mac window, menus, the spell checker, and does the reading and saving of
// chapter files, following the same safety rules as tell.py.

import Cocoa
import WebKit
import CryptoKit

// MARK: - Files

final class Book {
    let folder: URL
    let parent: URL
    private var cache: [String: (Date, Int, String)] = [:]

    let prefs: URL   // Tell's own settings (word lists), outside any book

    init(_ folder: URL, prefs: URL) {
        self.prefs = prefs
        self.folder = folder.standardizedFileURL.resolvingSymlinksInPath()
        self.parent = self.folder.deletingLastPathComponent()
    }

    static func digest(_ data: Data) -> String {
        Insecure.SHA1.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private func inside(_ url: URL, _ root: URL) -> Bool {
        let p = url.path, r = root.path
        return p == r || p.hasPrefix(r.hasSuffix("/") ? r : r + "/")
    }

    /// A path relative to the book folder, if Tell may read it (or write it).
    func resolve(_ rel: Any?, forWrite: Bool = false) -> URL? {
        guard let rel = rel as? String, rel.hasSuffix(".md"), !rel.contains("\0") else { return nil }
        let url = folder.appendingPathComponent(rel).standardizedFileURL.resolvingSymlinksInPath()
        // Reading: the book folder and the folder above it (where an old word lists file may be). Saving: the book folder only.
        let root = forWrite ? folder : parent
        return inside(url, root) ? url : nil
    }

    func hash(_ url: URL) -> String? {
        guard let a = try? FileManager.default.attributesOfItem(atPath: url.path),
              let m = a[.modificationDate] as? Date, let s = a[.size] as? Int else { return nil }
        if let c = cache[url.path], c.0 == m, c.1 == s { return c.2 }
        guard let d = try? Data(contentsOf: url) else { return nil }
        let h = Book.digest(d)
        cache[url.path] = (m, s, h)
        return h
    }

    func handle(_ name: String, _ b: [String: Any]) -> [String: Any] {
        switch name {
        case "info":
            return ["status": 200, "name": folder.lastPathComponent, "folder": folder.path]
        case "list":
            let rel = b["path"] as? String ?? ""
            let dir = folder.appendingPathComponent(rel.isEmpty ? "." : rel).standardizedFileURL.resolvingSymlinksInPath()
            guard inside(dir, folder),
                  let names = try? FileManager.default.contentsOfDirectory(atPath: dir.path) else { return ["status": 200, "files": []] }
            let files = names.filter { $0.hasSuffix(".md") && !$0.hasPrefix(".") }.map { String($0.dropLast(3)) }
            return ["status": 200, "files": files]
        case "read":
            guard let url = resolve(b["path"]), let d = try? Data(contentsOf: url) else { return ["status": 200, "exists": false] }
            return ["status": 200, "exists": true, "text": String(decoding: d, as: UTF8.self), "hash": Book.digest(d)]
        case "hashes":
            var out: [String: Any] = [:]
            for case let rel as String in (b["paths"] as? [Any] ?? []) {
                if let url = resolve(rel), let h = hash(url) { out[rel] = h } else { out[rel] = NSNull() }
            }
            return ["status": 200, "hashes": out]
        case "write":
            guard let url = resolve(b["path"], forWrite: true) else {
                return ["status": 403, "error": "Do Tell only saves chapter files in the book folder."]
            }
            let base = b["base"] as? String
            let current = FileManager.default.fileExists(atPath: url.path) ? hash(url) : nil
            if current != base {
                return ["status": 409, "error": "changed on disk", "hash": current ?? NSNull()]
            }
            let data = Data((b["text"] as? String ?? "").utf8)
            keepBefore(url, key: versionKey(url), replacedBy: data)
            do {
                // Written to a temporary file, then swapped in, so the chapter is never left half saved.
                try data.write(to: url, options: .atomic)
            } catch {
                return ["status": 500, "error": error.localizedDescription]
            }
            cache[url.path] = nil
            mine[url.path] = Book.digest(data)
            return ["status": 200, "hash": hash(url) ?? NSNull()]
        case "rename":
            return rename(b["pairs"] as? [[String]] ?? [])
        case "trash":
            guard let url = chapterURL(b["path"]), FileManager.default.fileExists(atPath: url.path) else { return ["status": 404, "error": "not found"] }
            do { try FileManager.default.trashItem(at: url, resultingItemURL: nil) } catch { return ["status": 500, "error": error.localizedDescription] }
            cache[url.path] = nil
            return ["status": 200]
        case "prefRead":
            guard let url = prefURL(b["name"]), let t = try? String(contentsOf: url, encoding: .utf8) else { return ["status": 200, "exists": false] }
            return ["status": 200, "exists": true, "text": t]
        case "prefWrite":
            guard let n = b["name"] as? String, let url = prefURL(n), let t = b["text"] as? String else { return ["status": 400, "error": "bad request"] }
            if n == "prep" { keepBefore(url, key: "pref:prep", replacedBy: Data(t.utf8)) }
            do {
                try FileManager.default.createDirectory(at: prefs, withIntermediateDirectories: true)
                try Data(t.utf8).write(to: url, options: .atomic)
                mine[url.path] = Book.digest(Data(t.utf8))
            } catch { return ["status": 500, "error": error.localizedDescription] }
            return ["status": 200]
        case "keep":
            guard let k = versionKey(b["path"]), let t = b["text"] as? String else { return ["status": 400, "error": "bad request"] }
            keepVersion(Data(t.utf8), key: k, at: Date())
            return ["status": 200]
        case "versions":
            guard let k = versionKey(b["path"]) else { return ["status": 200, "list": []] }
            return ["status": 200, "list": versions(k).map { ["id": String($0), "time": $0] as [String: Any] }]
        case "versionRead":
            guard let k = versionKey(b["path"]), let id = Int(b["id"] as? String ?? ""),
                  let d = try? Data(contentsOf: versionDir(k).appendingPathComponent("\(id).md")) else { return ["status": 200, "exists": false] }
            return ["status": 200, "exists": true, "text": String(decoding: d, as: UTF8.self)]
        default:
            return ["status": 404, "error": "unknown request"]
        }
    }

    // MARK: earlier versions
    // Do Tell saves by itself, so it keeps what was there before, in its own settings folder and never in the book's:
    // the text from before you started (or that another app put there), then one about every ten minutes while you write,
    // and always the one from before a lot of text went. All of them for two weeks, and after that the last one of each day.
    // Each is a plain .md file named by its time (milliseconds since 1970).

    func versionKey(_ rel: Any?) -> String? {
        if rel as? String == "pref:prep" { return "pref:prep" }
        guard let u = resolve(rel, forWrite: true) else { return nil }
        return versionKey(u)
    }
    func versionKey(_ url: URL) -> String { String(url.path.dropFirst(folder.path.count + 1)) }
    func versionDir(_ key: String) -> URL {
        let all = prefs.appendingPathComponent("versions")
        if key == "pref:prep" { return all.appendingPathComponent("prep") }
        // One folder for each book, by its name and where it is.
        return all.appendingPathComponent(folder.lastPathComponent + " " + Book.digest(Data(folder.path.utf8)).prefix(8))
            .appendingPathComponent(key.replacingOccurrences(of: "/", with: ":"))
    }
    func versions(_ key: String) -> [Int] {
        ((try? FileManager.default.contentsOfDirectory(atPath: versionDir(key).path)) ?? []).compactMap { $0.hasSuffix(".md") ? Int($0.dropLast(3)) : nil }.sorted()
    }
    private var mine: [String: String] = [:]   // file -> what Do Tell itself last wrote there
    func keepVersion(_ data: Data, key: String, at time: Date) {
        let fm = FileManager.default, dir = versionDir(key), had = versions(key)
        func file(_ id: Int) -> URL { dir.appendingPathComponent("\(id).md") }
        if data.isEmpty { return }
        if let last = had.last, (try? Data(contentsOf: file(last))) == data { return }
        var id = Int(time.timeIntervalSince1970 * 1000)
        while had.contains(id) { id += 1 }
        do {
            try fm.createDirectory(at: dir, withIntermediateDirectories: true)
            try data.write(to: file(id), options: .atomic)
        } catch { NSLog("Do Tell couldn't keep an earlier version of %@: %@", key, error.localizedDescription); return }
        // Older than two weeks: only the last of each day stays.
        let old = had.filter { Double($0) / 1000 < Date().timeIntervalSince1970 - 14 * 86400 }
        let day = { (id: Int) in Calendar.current.startOfDay(for: Date(timeIntervalSince1970: Double(id) / 1000)) }
        for (a, b) in zip(old, old.dropFirst()) where day(a) == day(b) { try? fm.removeItem(at: file(a)) }
    }
    /// Called just before a file is written: keeps what's in it now, if it's time to, or if much of it is about to go.
    func keepBefore(_ url: URL, key: String, replacedBy new: Data) {
        guard let now = try? Data(contentsOf: url), now != new else { return }
        let saved = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date ?? Date()
        let last = versions(key).last.map { Date(timeIntervalSince1970: Double($0) / 1000) } ?? .distantPast
        if Book.digest(now) != mine[url.path] || saved.timeIntervalSince(last) > 600 || now.count - new.count > 300 { keepVersion(now, key: key, at: saved) }
    }
    /// The versions follow a file to its new name. In two steps, so two chapters can swap names.
    func renameVersions(_ pairs: [(URL, URL)]) {
        let fm = FileManager.default
        var on: [(URL, URL)] = []
        for (n, (a, b)) in pairs.enumerated() {
            let from = versionDir(versionKey(a)), tmp = from.deletingLastPathComponent().appendingPathComponent(".renaming-\(n)")
            if fm.fileExists(atPath: from.path), (try? fm.moveItem(at: from, to: tmp)) != nil { on.append((tmp, versionDir(versionKey(b)))) }
        }
        for (tmp, to) in on {
            guard fm.fileExists(atPath: to.path) else { try? fm.moveItem(at: tmp, to: to); continue }
            // An older file once had this name: its versions stay beside these.
            for f in (try? fm.contentsOfDirectory(atPath: tmp.path)) ?? [] { try? fm.moveItem(at: tmp.appendingPathComponent(f), to: to.appendingPathComponent(f)) }
            try? fm.removeItem(at: tmp)
        }
    }

    /// A chapter file inside the book folder (never the word lists file beside it).
    func chapterURL(_ rel: Any?) -> URL? {
        guard let u = resolve(rel, forWrite: true), inside(u, folder), u != folder else { return nil }
        return u
    }

    func prefURL(_ name: Any?) -> URL? {
        guard let n = name as? String, n.range(of: "^[a-z-]{1,40}$", options: .regularExpression) != nil else { return nil }
        return prefs.appendingPathComponent(n + ".json")
    }

    /// Renames files in one go, all or nothing. Goes through temporary names so swaps like 04↔05 can't collide.
    func rename(_ pairs: [[String]]) -> [String: Any] {
        let fm = FileManager.default
        var moves: [(URL, URL)] = []
        for p in pairs {
            guard p.count == 2, let a = chapterURL(p[0]), let b = chapterURL(p[1]) else {
                return ["status": 403, "error": "Do Tell only renames files inside the book folder."]
            }
            moves.append((a, b))
        }
        if moves.isEmpty { return ["status": 400, "error": "nothing to rename"] }
        let sources = Set(moves.map { $0.0.path })
        for (a, b) in moves {
            if !fm.fileExists(atPath: a.path) { return ["status": 409, "error": "“\(a.lastPathComponent)” isn't there any more"] }
            if fm.fileExists(atPath: b.path) && !sources.contains(b.path) { return ["status": 409, "error": "“\(b.lastPathComponent)” already exists"] }
        }
        var done: [(URL, URL)] = []   // (original, where it is now)
        do {
            for (i, (a, _)) in moves.enumerated() {
                let t = a.deletingLastPathComponent().appendingPathComponent(".tell-renaming-\(i)-" + a.lastPathComponent)
                try fm.moveItem(at: a, to: t); done.append((a, t))
            }
            for (i, (_, b)) in moves.enumerated() {
                try fm.moveItem(at: done[i].1, to: b); done[i].1 = b
            }
        } catch {
            for (a, cur) in done.reversed() { try? fm.moveItem(at: cur, to: a) }
            return ["status": 500, "error": error.localizedDescription]
        }
        cache.removeAll()
        renameVersions(moves)
        return ["status": 200]
    }
}

// MARK: - Serving the page's own files (web/) to the window

final class PageFiles: NSObject, WKURLSchemeHandler {
    let root: URL
    init(_ root: URL) { self.root = root }
    static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "wasm": "application/wasm"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorFileDoesNotExist))
            return
        }
        let type = PageFiles.types[file.pathExtension] ?? "application/octet-stream"
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type, "Cache-Control": "no-store"])!
        task.didReceive(resp)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

// MARK: - Spelling
// Tell asks the Mac's spell checker about the text itself and draws its own
// underlines, so they appear as soon as a chapter opens and don't vanish when
// the pattern colors are redrawn.

final class Speller: NSObject {
    let checker = NSSpellChecker.shared
    /// Always English. With nil the Mac guesses the language, and when System Settings lists many of
    /// them, a misspelling like "metalic" passes if any one of their dictionaries accepts it.
    let language = "en"
    let tag = NSSpellChecker.uniqueSpellDocumentTag()
    private var chosen: String?
    static let runTogether = try! NSRegularExpression(pattern: "\\b\\p{L}*\\p{Ll}\\p{Lu}\\p{L}*\\b")

    /// body: {lines: [String]} -> {status, results: [[[start, length], ...], ...]}  (UTF-16 offsets, like JavaScript)
    func check(_ body: [String: Any]) -> [String: Any] {
        let lines = body["lines"] as? [String] ?? []
        var results: [[[Int]]] = []
        for line in lines {
            let ns = line as NSString
            var found: [[Int]] = []
            var start = 0
            while start < ns.length {
                let r = checker.checkSpelling(of: line, startingAt: start, language: language, wrap: false,
                                              inSpellDocumentWithTag: tag, wordCount: nil)
                if r.location == NSNotFound || r.length == 0 { break }
                found.append([r.location, r.length])
                start = r.location + r.length
            }
            // The Mac checker skips every mixed-case word, so it accepts run-together words like "textfADDED".
            // Tell flags a lowercase letter followed by a capital, unless the dictionary knows the word
            // (iPhone, McDonald, DiCaprio) or you chose Learn or Ignore.
            let ignored = Set(checker.ignoredWords(inSpellDocumentWithTag: tag) ?? [])
            for m in Speller.runTogether.matches(in: line, range: NSRange(location: 0, length: ns.length)) {
                let w = ns.substring(with: m.range)
                if ignored.contains(w) || checker.hasLearnedWord(w) || knownMixedCase(w) { continue }
                if !found.contains(where: { NSIntersectionRange(NSRange(location: $0[0], length: $0[1]), m.range).length > 0 }) {
                    found.append([m.range.location, m.range.length])
                }
            }
            found.sort { $0[0] < $1[0] }
            results.append(found)
        }
        return ["status": 200, "results": results]
    }

    /// Shows the right-click menu for a misspelled word at (x, y) in the page.
    /// Replies {choice: "replace", word} / {choice: "ignore"} / {choice: "learn"} / {choice: "book"} / {choice: null}.
    func menu(_ body: [String: Any], in view: NSView, reply: @escaping ([String: Any]) -> Void) {
        let word = body["word"] as? String ?? ""
        let x = body["x"] as? Double ?? 0, y = body["y"] as? Double ?? 0
        var guesses = checker.guesses(forWordRange: NSRange(location: 0, length: (word as NSString).length),
                                      in: word, language: language, inSpellDocumentWithTag: tag) ?? []
        // Run-together words: offer the version with the missing space first ("textfADDED" -> "textf ADDED").
        let split = word.replacingOccurrences(of: "(\\p{Ll})(\\p{Lu})", with: "$1 $2", options: .regularExpression)
        if split != word { guesses.insert(split, at: 0) }
        let m = NSMenu()
        m.autoenablesItems = false
        if guesses.isEmpty {
            let none = NSMenuItem(title: "No Guesses Found", action: nil, keyEquivalent: "")
            none.isEnabled = false
            m.addItem(none)
        }
        for g in guesses.prefix(8) {
            let i = NSMenuItem(title: g, action: #selector(pick(_:)), keyEquivalent: "")
            i.target = self; i.representedObject = "replace:" + g
            m.addItem(i)
        }
        // Very different lists, so each choice sits under its own heading and says what it does.
        let base = body["base"] as? String ?? word   // "optio's" goes into the book's dictionary as "optio"
        for (heading, choices) in [
            ("Spelling", [("Add “\(base)” to This Book's Dictionary", "book"),
                          ("Add “\(word)” to the Mac's Dictionary, for All Apps", "learn"), ("Ignore “\(word)” for This Session", "ignore")]),
            ("Style", [(flagTitle(word), "myword")]),
        ] {
            m.addItem(.separator())
            m.addItem(.sectionHeader(title: heading))
            for (title, code) in choices {
                let i = NSMenuItem(title: title, action: #selector(pick(_:)), keyEquivalent: "")
                i.target = self; i.representedObject = code
                m.addItem(i)
            }
        }
        chosen = nil
        // Page coordinates are from the top-left; the web view is flipped the same way.
        // macOS also passes this menu through the web view's willOpenMenu; it already has the flag item.
        (view as? EditorWebView)?.ownMenu = m
        m.popUp(positioning: nil, at: NSPoint(x: x, y: y), in: view)
        switch chosen {
        case let c? where c.hasPrefix("replace:"): reply(["status": 200, "choice": "replace", "word": String(c.dropFirst(8))])
        case "book"?: reply(["status": 200, "choice": "book"])
        case "myword"?: reply(["status": 200, "choice": "myword"])
        case "ignore"?: checker.ignoreWord(word, inSpellDocumentWithTag: tag); reply(["status": 200, "choice": "ignore"])
        case "learn"?: checker.learnWord(word); reply(["status": 200, "choice": "learn"])
        default: reply(["status": 200, "choice": NSNull()])
        }
    }
    /// Is a mixed-case word like "iPhone" or "McDonald" in the Mac dictionary? The checker won't say
    /// directly, but it offers the word when asked to complete it or to correct its lowercase form.
    private var mixedCaseCache: [String: Bool] = [:]
    func knownMixedCase(_ w: String) -> Bool {
        if let k = mixedCaseCache[w] { return k }
        let ns = w as NSString, low = w.lowercased()
        let comp = checker.completions(forPartialWordRange: NSRange(location: 0, length: ns.length), in: w,
                                       language: language, inSpellDocumentWithTag: tag) ?? []
        let known = comp.contains(w) ||
            (checker.guesses(forWordRange: NSRange(location: 0, length: (low as NSString).length), in: low,
                             language: language, inSpellDocumentWithTag: tag) ?? []).contains(w)
        mixedCaseCache[w] = known
        return known
    }
    @objc func pick(_ item: NSMenuItem) { chosen = item.representedObject as? String }
}

// MARK: - Printing the manuscript
// The page (manuscript.js) says what each paragraph is; this breaks them into lines and pages, in William Shunn's
// manuscript format as the export writes it: 12 point, double-spaced, one-inch margins, a running header half an inch
// from the top, each chapter three inches down a new page, and never a paragraph's first or last line alone on a page.

final class ManuscriptView: NSView {
    struct Line { let line: CTLine; let x: CGFloat; let baseline: CGFloat }
    let parts: [[String: Any]], header: String, base: NSFont
    let inch: CGFloat = 72
    let single: CGFloat, pitch: CGFloat      // one line's height, and double-spaced
    var paper = NSSize(width: 612, height: 792)
    var rightHand = false { didSet { if rightHand != oldValue { layOut() } } }   // for double-sided: blank pages, so each part starts on a right-hand page
    private(set) var pages: [[Line]] = []
    override var isFlipped: Bool { true }

    init(parts: [[String: Any]], header: String, font: String) {
        self.parts = parts
        self.header = header
        base = NSFont(name: font, size: 12) ?? NSFont(name: "Times", size: 12) ?? .systemFont(ofSize: 12)
        single = base.ascender - base.descender + base.leading
        pitch = single * 2
        super.init(frame: .zero)
        layOut()
    }
    required init?(coder: NSCoder) { fatalError() }

    func styled(_ text: String, _ style: String = "") -> NSAttributedString {
        var f = base
        if style.contains("c") { f = NSFont(name: "Courier New", size: 12) ?? f }
        if style.contains("b") { f = NSFontManager.shared.convert(f, toHaveTrait: .boldFontMask) }
        if style.contains("i") { f = NSFontManager.shared.convert(f, toHaveTrait: .italicFontMask) }
        // Plain letter spacing, as in the export, so lines break in the same places.
        var a: [NSAttributedString.Key: Any] = [.font: f, .foregroundColor: NSColor.black, .kern: 0, .ligature: 0]
        if style.contains("u") { a[.underlineStyle] = NSUnderlineStyle.single.rawValue }
        if style.contains("s") { a[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
        return NSAttributedString(string: text, attributes: a)
    }
    /// Where a line starts: at the left, centered or at the right, not counting the space it may end with.
    func start(_ l: CTLine, _ align: String, _ left: CGFloat, _ width: CGFloat) -> CGFloat {
        let w = CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil) - CTLineGetTrailingWhitespaceWidth(l))
        return align == "center" ? left + (width - w) / 2 : align == "right" ? left + width - w : left
    }
    func plain(_ t: String, _ align: String, baseline: CGFloat) -> Line {
        let l = CTLineCreateWithAttributedString(styled(t))
        return Line(line: l, x: start(l, align, inch, paper.width - 2 * inch), baseline: baseline)
    }
    /// One paragraph as lines (their places down the page come later).
    func lines(_ b: [String: Any]) -> [(CTLine, CGFloat)] {
        let all = NSMutableAttributedString()
        for r in b["runs"] as? [[String]] ?? [] where r.count == 2 { all.append(styled(r[0], r[1])) }
        let inset = CGFloat(b["inset"] as? Double ?? 0) * inch, left = inch + inset, width = paper.width - 2 * left
        let align = b["align"] as? String ?? "left"
        var indent = CGFloat(b["indent"] as? Double ?? 0) * inch
        var out: [(CTLine, CGFloat)] = []
        let ns = all.string as NSString
        var from = 0
        while from <= ns.length {   // one stretch for each line break made on purpose
            let nl = ns.range(of: "\n", range: NSRange(location: from, length: ns.length - from))
            let end = nl.location == NSNotFound ? ns.length : nl.location
            let piece = all.attributedSubstring(from: NSRange(location: from, length: end - from))
            let setter = CTTypesetterCreateWithAttributedString(piece)
            var at = 0
            repeat {
                let n = piece.length == 0 ? 0 : max(1, CTTypesetterSuggestLineBreak(setter, at, Double(width - indent)))
                let l = CTTypesetterCreateLine(setter, CFRange(location: at, length: n))
                // A length of 0 would mean "the rest", so an empty line is made as one.
                out.append((l, start(l, align, left + indent, width - indent)))
                at += n; indent = 0
            } while at < piece.length
            if nl.location == NSNotFound { break }
            from = end + 1
        }
        return out
    }

    func layOut() {
        pages = []
        let top = inch, bottom = paper.height - inch
        var number = 0
        for part in parts {
            let kind = part["kind"] as? String ?? ""
            if rightHand, pages.count % 2 == 1 { pages.append([]) }   // a blank back, which doesn't count in the page numbers
            if kind == "title" {
                var page: [Line] = []
                var y = top
                for c in part["contact"] as? [String] ?? [] { page.append(plain(c, "left", baseline: y + base.ascender)); y += single }
                y = max(y + pitch, top + 5 * single + 230)
                for t in part["titles"] as? [String] ?? [] { page.append(plain(t, "center", baseline: y + base.ascender)); y += pitch }
                if let f = part["foot"] as? String { page.append(plain(f, "center", baseline: bottom + base.descender)) }
                pages.append(page)
                continue
            }
            let numbered = kind == "chapter"
            var page: [Line] = [], y = top
            func open() {
                page = []; y = top
                guard numbered else { return }
                number += 1
                page.append(plain(header.isEmpty ? "\(number)" : "\(header) / \(number)", "right", baseline: inch / 2 + base.ascender))
            }
            // The last line on a page needs only its own height, not the space under it.
            func room() -> Int { max(0, Int(((bottom - y - single) / pitch + 0.001).rounded(.down)) + 1) }
            open()
            y += numbered ? 3 * inch : pitch
            let blocks = part["blocks"] as? [[String: Any]] ?? []
            func keeps(_ i: Int) -> Bool { blocks.indices.contains(i) && blocks[i]["keep"] as? Bool == true }
            for (i, b) in blocks.enumerated() {
                var rest = lines(b)[...]
                // A header partway through goes whole to the next page if it and two lines of what follows don't fit here.
                if keeps(i), !keeps(i - 1), i > 1, y > top {
                    var need = 0, k = i
                    while keeps(k) { need += lines(blocks[k]).count; k += 1 }
                    if k < blocks.count { need += min(2, lines(blocks[k]).count) }
                    if need > room() { pages.append(page); open() }
                }
                while !rest.isEmpty {
                    var n = min(room(), rest.count)
                    if n < rest.count {
                        if rest.count - n < 2 { n = rest.count - 2 }                     // its last line isn't left alone
                        if n < 2, rest.count > 1, y > top { n = 0 }                      // nor its first
                        if n <= 0 { if y > top { pages.append(page); open(); continue }; n = 1 }
                    }
                    for (l, x) in rest.prefix(n) { page.append(Line(line: l, x: x, baseline: y + base.ascender)); y += pitch }
                    rest = rest.dropFirst(n)
                    if !rest.isEmpty { pages.append(page); open() }
                }
            }
            pages.append(page)
        }
        setFrameSize(NSSize(width: paper.width, height: paper.height * CGFloat(max(1, pages.count))))
    }

    // Asked again whenever the print window's paper changes, so the pages always fit the paper.
    override func knowsPageRange(_ range: NSRangePointer) -> Bool {
        if let p = NSPrintOperation.current?.printInfo.paperSize, p != paper, p.width > 3 * inch, p.height > 5 * inch { paper = p; layOut() }
        range.pointee = NSRange(location: 1, length: max(1, pages.count))
        return true
    }
    // The top left corner of the sheet itself. Left alone, the Mac starts at the edge of what the printer can reach.
    override func locationOfPrintRect(_ rect: NSRect) -> NSPoint { .zero }
    override func rectForPage(_ page: Int) -> NSRect {
        NSRect(x: 0, y: CGFloat(page - 1) * paper.height, width: paper.width, height: paper.height)
    }
    override func draw(_ dirty: NSRect) {
        guard let g = NSGraphicsContext.current?.cgContext else { return }
        g.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
        for (n, page) in pages.enumerated() where rectForPage(n + 1).insetBy(dx: 0, dy: 1).intersects(dirty) {
            for l in page {
                let y = CGFloat(n) * paper.height + l.baseline
                g.textPosition = CGPoint(x: l.x, y: y)
                CTLineDraw(l.line, g)
                for run in CTLineGetGlyphRuns(l.line) as? [CTRun] ?? [] {   // CoreText draws underlines but not strikes
                    let r = CTRunGetStringRange(run)
                    guard (CTRunGetAttributes(run) as NSDictionary)[NSAttributedString.Key.strikethroughStyle] != nil else { continue }
                    let x = l.x + CTLineGetOffsetForStringIndex(l.line, r.location, nil)
                    let w = CTRunGetTypographicBounds(run, CFRange(location: 0, length: 0), nil, nil, nil)
                    g.setFillColor(.black)
                    g.fill(CGRect(x: x, y: y - base.xHeight / 2, width: CGFloat(w), height: 0.6))
                }
            }
        }
    }
}

/// The one choice Tell adds to the Mac's print window. Remembered for the next time.
final class PrintChoices: NSViewController, NSPrintPanelAccessorizing {
    let pages: ManuscriptView
    let remember: (Bool) -> Void
    @objc dynamic var rightHand: Bool { didSet { pages.rightHand = rightHand; remember(rightHand) } }
    init(_ pages: ManuscriptView, on: Bool, remember: @escaping (Bool) -> Void) {
        self.pages = pages; self.remember = remember; rightHand = on
        super.init(nibName: nil, bundle: nil)
        title = "Manuscript"
    }
    required init?(coder: NSCoder) { fatalError() }
    override func loadView() {
        let b = NSButton(checkboxWithTitle: "Start each chapter on a right-hand page (for double-sided)", target: self, action: #selector(flip(_:)))
        b.state = rightHand ? .on : .off
        b.sizeToFit()
        let v = NSView(frame: NSRect(x: 0, y: 0, width: b.frame.width + 40, height: b.frame.height + 20))
        b.setFrameOrigin(NSPoint(x: 20, y: 10))
        v.addSubview(b)
        view = v
    }
    @objc func flip(_ b: NSButton) { rightHand = b.state == .on }
    func localizedSummaryItems() -> [[NSPrintPanel.AccessorySummaryKey: String]] {
        [[.itemName: "Chapters start on a right-hand page", .itemDescription: rightHand ? "Yes" : "No"]]
    }
    func keyPathsForValuesAffectingPreview() -> Set<String> { ["rightHand"] }   // the preview redraws when it's ticked
}

// MARK: - The web view, with "Flag … as a Word to Avoid" in its right-click menu

func flagTitle(_ word: String) -> String { "Flag “\(word)” as a Word to Avoid" }

final class EditorWebView: WKWebView {
    var contextWord = ""                  // the page reports this just before the menu opens
    var addMyWord: ((String) -> Void)?
    var contextCut = ""                   // and the title for its "Send to Purgatory" item, or nothing
    var sendCut: (() -> Void)?
    weak var ownMenu: NSMenu?             // Tell's spelling menu, complete as it is
    var menuProbe: ((NSMenu) -> Void)?    // automated checks only

    var testing = false                   // automated checks click in the window even when it isn't in front
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { testing || super.acceptsFirstMouse(for: event) }

    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        super.willOpenMenu(menu, with: event)
        if menu !== ownMenu, !contextCut.isEmpty {
            let i = NSMenuItem(title: contextCut, action: #selector(sendContextCut(_:)), keyEquivalent: "")
            i.target = self
            menu.insertItem(i, at: 0)
            menu.insertItem(.separator(), at: 1)
        }
        contextCut = ""
        if menu !== ownMenu, !contextWord.isEmpty {
            let i = NSMenuItem(title: flagTitle(contextWord), action: #selector(addContextWord(_:)), keyEquivalent: "")
            i.target = self
            i.representedObject = contextWord
            menu.insertItem(i, at: 0)
            menu.insertItem(.separator(), at: 1)
        }
        contextWord = ""
        menuProbe?(menu)
    }
    @objc func sendContextCut(_ item: NSMenuItem) { sendCut?() }
    @objc func addContextWord(_ item: NSMenuItem) {
        if let w = item.representedObject as? String { addMyWord?(w) }
    }
}

// Automated checks only: a window the page takes for the one in front, so the keyboard behaves as it does
// in daily use while the app you're using keeps the real one.
final class TestWindow: NSWindow {
    var front = false
    override var isKeyWindow: Bool { front || super.isKeyWindow }
    override var isMainWindow: Bool { front || super.isMainWindow }
}

// MARK: - The app

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKUIDelegate, WKNavigationDelegate, NSWindowDelegate, NSMenuItemValidation {
    var window: NSWindow!
    var web: EditorWebView!
    var book: Book?
    var hasUnsaved = false
    var finished = false   // everything is saved (or let go) and the window is closing
    let spell = Speller()
    let lastFolderKey = "lastFolder"
    var testing = false
    var testScript: String?   // for automated checks only: --test-script file.js runs it after the page loads, prints the result, quits

    func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
        guard let script = testScript else { return }
        testScript = nil
        web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { r in
            switch r {
            case .success(let v):
                print("TEST RESULT:", v ?? "nil")
                if let t = v as? String, t.hasPrefix("KEEP") { fflush(stdout); return }
            case .failure(let e): print("TEST FAILED:", e)
            }
            fflush(stdout)
            exit(0)
        }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        // WebKit's own spell checking is left off: it only marks words you've just typed and loses
        // its marks when Tell redraws the colors. Tell checks the text itself (see Speller).
        UserDefaults.standard.register(defaults: [
            "WebContinuousSpellCheckingEnabled": false,  // Tell draws its own spelling underlines
            "WebGrammarCheckingEnabled": false,
            "WebAutomaticSpellingCorrectionEnabled": false,
        ])
        buildMenus()
        let webRoot = Bundle.main.resourceURL!.appendingPathComponent("web")
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(PageFiles(webRoot), forURLScheme: "tell")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "tell")
        // Automated checks keep their settings apart from the real ones.
        testing = CommandLine.arguments.contains("--test-script")
        if testing { config.websiteDataStore = .nonPersistent() }
        web = EditorWebView(frame: .zero, configuration: config)
        web.testing = testing
        web.sendCut = { [weak self] in self?.js("tell.sendClicked()") }
        web.addMyWord = { [weak self] word in
            self?.web.callAsyncJavaScript("tell.addMyWord(word)", arguments: ["word": word], in: nil, in: .page, completionHandler: nil)
        }
        web.uiDelegate = self
        web.navigationDelegate = self
        if #available(macOS 13.3, *) { web.isInspectable = true }

        window = TestWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.contentView = web
        window.delegate = self
        if !testing { window.setFrameAutosaveName("TellMain") }
        // Automated checks always run in a window of the same size, whatever size yours was left at.
        if testing || !window.setFrameUsingName("TellMain") { window.center() }
        // The Workbench has three columns (chapters, the page, the tools), so a window remembered
        // at the older, narrower size is widened once. After that the size is yours to set.
        if !testing, !UserDefaults.standard.bool(forKey: "widenedForWorkbench") {
            UserDefaults.standard.set(true, forKey: "widenedForWorkbench")
            if window.frame.width < 1280, let area = (window.screen ?? NSScreen.main)?.visibleFrame {
                var f = window.frame
                f.size.width = min(1440, area.width)
                f.origin.x = max(area.minX, min(f.origin.x, area.maxX - f.size.width))
                window.setFrame(f, display: true)
            }
        }
        window.minSize = NSSize(width: 760, height: 480)
        window.title = "Do Tell"
        if testing {
            // Automated checks stay out of the way: a see-through window that ignores the mouse, no Dock icon,
            // and the app you're using keeps the keyboard. It floats because a covered window stops drawing.
            NSApp.setActivationPolicy(.accessory)
            window.alphaValue = 0.01
            window.ignoresMouseEvents = true
            window.level = .floating
            window.orderFrontRegardless()
        } else {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }

        // Folder: from the command line (for testing), else the last one used, else ask.
        var args = Array(CommandLine.arguments.dropFirst())
        if let i = args.firstIndex(of: "--test-script"), i + 1 < args.count {
            testScript = try? String(contentsOfFile: args[i + 1], encoding: .utf8)
            args.removeSubrange(i...(i + 1))
        }
        if let a = args.first { open(URL(fileURLWithPath: a)) }
        else if let p = UserDefaults.standard.string(forKey: lastFolderKey), FileManager.default.fileExists(atPath: p) { open(URL(fileURLWithPath: p)) }
        else { openFolder(nil) }
    }

    func open(_ folder: URL) {
        // Automated checks keep Tell's settings in a scratch folder, apart from the real ones.
        let prefs = testing ? FileManager.default.temporaryDirectory.appendingPathComponent("tell-test-prefs-\(ProcessInfo.processInfo.processIdentifier)")
            : FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Tell")
        book = Book(folder, prefs: prefs)
        if !testing { UserDefaults.standard.set(book!.folder.path, forKey: lastFolderKey) }
        web.pageZoom = CGFloat(zoom)
        window.title = folder.lastPathComponent
        window.representedURL = folder
        hasUnsaved = false
        window.isDocumentEdited = false
        if !testing { NSDocumentController.shared.noteNewRecentDocumentURL(folder) }
        web.load(URLRequest(url: URL(string: "tell://app/index.html")!))
    }

    // The page's requests to read and save files.
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let m = message.body as? [String: Any], let name = m["name"] as? String else { return replyHandler(nil, "bad request") }
        let body = m["body"] as? [String: Any] ?? [:]
        if name == "testRightClick", testing { return testRightClick(body, replyHandler) }
        if name == "testMouse", testing { return testMouse(body, replyHandler) }
        if name == "testMenu", testing {
            // Automated checks only: choose a menu item by its titles, e.g. ["Do Tell", "About Do Tell"].
            var menu = NSApp.mainMenu, found = false
            let path = body["path"] as? [String] ?? []
            for (n, title) in path.enumerated() {
                guard let m = menu, let i = m.items.firstIndex(where: { $0.title == title }) else { break }
                if n == path.count - 1 { m.performActionForItem(at: i); found = true } else { menu = m.items[i].submenu }
            }
            return replyHandler(["status": 200, "found": found], nil)
        }
        if name == "testKey", testing {
            // Automated checks only: is this key one of the menu's? If so, run it, exactly as a real key press would.
            var mods: NSEvent.ModifierFlags = []
            for m in body["mods"] as? [String] ?? [] { mods.insert(["cmd": .command, "shift": .shift, "alt": .option, "ctrl": .control][m] ?? []) }
            let k = body["key"] as? String ?? ""
            let e = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: mods, timestamp: ProcessInfo.processInfo.systemUptime,
                                     windowNumber: window.windowNumber, context: nil, characters: body["chars"] as? String ?? k,
                                     charactersIgnoringModifiers: k, isARepeat: false, keyCode: UInt16(body["code"] as? Int ?? 0))
            return replyHandler(["status": 200, "handled": e.map { NSApp.mainMenu?.performKeyEquivalent(with: $0) ?? false } ?? false], nil)
        }
        if name == "testPress", testing {
            // Automated checks only: one press of a key that isn't a character (an arrow, Esc), given to the window as
            // the keyboard would, so it goes to whatever has the keyboard.
            for type in [NSEvent.EventType.keyDown, .keyUp] {
                let c = body["chars"] as? String ?? ""
                if let e = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                            windowNumber: window.windowNumber, context: nil, characters: c, charactersIgnoringModifiers: c,
                                            isARepeat: false, keyCode: UInt16(body["code"] as? Int ?? 0)) { window.sendEvent(e) }
            }
            return replyHandler(["status": 200, "page": window.firstResponder === web], nil)
        }
        if name == "testFront", testing {
            (window as? TestWindow)?.front = true
            NotificationCenter.default.post(name: NSWindow.didBecomeKeyNotification, object: window)
            return replyHandler(["status": 200], nil)
        }
        if name == "testFind", testing {
            // Automated checks only: ⌘F and then the letters with no wait between, handed out as the Mac does:
            // the page first, then the menus, and the letters to whatever has the keyboard. "menu" goes straight to the menus.
            func key(_ c: String, _ type: NSEvent.EventType, _ mods: NSEvent.ModifierFlags, _ code: UInt16) -> NSEvent? {
                NSEvent.keyEvent(with: type, location: .zero, modifierFlags: mods, timestamp: ProcessInfo.processInfo.systemUptime,
                                 windowNumber: window.windowNumber, context: nil, characters: c, charactersIgnoringModifiers: c, isARepeat: false, keyCode: code)
            }
            if body["away"] as? Bool == true { window.makeFirstResponder(nil) }
            if let f = key("f", .keyDown, .command, 3) {
                let page = body["menu"] as? Bool != true && window.performKeyEquivalent(with: f)
                if !page { _ = NSApp.mainMenu?.performKeyEquivalent(with: f) }
            }
            let gap = (body["gap"] as? Double ?? 0) / 1000   // seconds between letters, for typing at a person's speed
            for (n, c) in (body["text"] as? String ?? "").enumerated() {
                let press = { [self] in for type in [NSEvent.EventType.keyDown, .keyUp] { if let e = key(String(c), type, [], 0) { window.sendEvent(e) } } }
                if gap > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + gap * Double(n + 1), execute: press) } else { press() }
            }
            return replyHandler(["status": 200, "page": window.firstResponder === web], nil)
        }
        if name == "testType", testing {
            // Automated checks only: real key presses, one for each character, sent as fast as they'll go
            // or b["gap"] milliseconds apart.
            let gap = (body["gap"] as? Double ?? 0) / 1000
            for (n, c) in (body["text"] as? String ?? "").enumerated() {
                DispatchQueue.main.asyncAfter(deadline: .now() + gap * Double(n)) { [self] in
                    for type in [NSEvent.EventType.keyDown, .keyUp] {
                        if let e = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                                    windowNumber: window.windowNumber, context: nil, characters: String(c),
                                                    charactersIgnoringModifiers: String(c), isARepeat: false, keyCode: 0) {
                            if type == .keyDown { web.keyDown(with: e) } else { web.keyUp(with: e) }
                        }
                    }
                }
            }
            return replyHandler(["status": 200], nil)
        }
        if name == "notify" {
            if body["what"] as? String == "contextWord" { web.contextWord = body["value"] as? String ?? "" }
            if body["what"] as? String == "contextCut" { web.contextCut = body["value"] as? String ?? "" }
            if body["what"] as? String == "numbered" { numbered = body["value"] as? Bool ?? false }
            if body["what"] as? String == "zoom" {
                switch body["value"] as? String { case "in": zoomBy(1); case "out": zoomBy(-1); case "reset": setZoom(1.0); default: break }
            }
            if let w = body["what"] as? String, w.hasPrefix("flag-") { flags[String(w.dropFirst(5))] = body["value"] as? Bool ?? false }
            if body["what"] as? String == "unsaved" {
                hasUnsaved = body["value"] as? Bool ?? false
            }
            // Do Tell saves by itself, so the dot in the close button is only for something that couldn't be saved.
            if body["what"] as? String == "stuck" { window.isDocumentEdited = body["value"] as? Bool ?? false }
            return replyHandler(["status": 200], nil)
        }
        if name == "exportText" {
            // Export…: the person picks where the copy goes. Tell never writes it anywhere else.
            let panel = NSSavePanel()
            panel.nameFieldStringValue = body["name"] as? String ?? "Export.md"
            panel.allowedContentTypes = [.init(filenameExtension: "md") ?? .plainText]
            panel.beginSheetModal(for: window) { r in
                guard r == .OK, let url = panel.url else { return replyHandler(["status": 204], nil) }
                do { try Data((body["text"] as? String ?? "").utf8).write(to: url, options: .atomic); replyHandler(["status": 200], nil) }
                catch { replyHandler(["status": 500, "error": error.localizedDescription], nil) }
            }
            return
        }
        if name == "print" { return printManuscript(body, replyHandler) }
        if name == "importText" {
            // Import…: the person picks the file. Tell only reads it.
            let panel = NSOpenPanel()
            panel.canChooseFiles = true
            panel.canChooseDirectories = false
            panel.allowsMultipleSelection = false
            panel.allowedContentTypes = [.init(filenameExtension: "md"), .plainText].compactMap { $0 }
            panel.message = body["message"] as? String ?? ""
            panel.beginSheetModal(for: window) { r in
                guard r == .OK, let url = panel.url else { return replyHandler(["status": 204], nil) }
                guard let d = try? Data(contentsOf: url) else { return replyHandler(["status": 500, "error": "couldn't read “\(url.lastPathComponent)”"], nil) }
                replyHandler(["status": 200, "text": String(decoding: d, as: UTF8.self), "name": url.lastPathComponent], nil)
            }
            return
        }
        if name == "spellingOn" { return replyHandler(["status": 200, "on": spellingOn], nil) }
        if name == "spell" { return replyHandler(spell.check(body), nil) }
        if name == "spellMenu" { return spell.menu(body, in: web, reply: { replyHandler($0, nil) }) }
        guard let book = book else { return replyHandler(["status": 503, "error": "No folder open"], nil) }
        var answer = book.handle(name, body)
        if name == "info", testing { answer["testing"] = true }   // automated checks aren't met by the first-run question
        replyHandler(answer, nil)
    }

    /// Automated checks only: a real right-click at (x, y); replies with the menu's titles, then picks the "Flag" item
    /// (or the first one containing b["pick"]).
    func testRightClick(_ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let p = web.convert(NSPoint(x: b["x"] as? Double ?? 0, y: b["y"] as? Double ?? 0), to: nil)
        let want = b["pick"] as? String
        let probe: (NSMenu) -> Void = { menu in
            let titles = menu.items.map { $0.title }
            let pick = menu.items.firstIndex { want.map($0.title.contains) ?? $0.title.hasSuffix(" as a Word to Avoid") }
            let t = Timer(timeInterval: 0.2, repeats: false) { _ in
                menu.cancelTrackingWithoutAnimation()
                if let i = pick { menu.performActionForItem(at: i) }
                reply(["titles": titles], nil)
            }
            RunLoop.main.add(t, forMode: .common)
        }
        web.menuProbe = probe
        for type in [NSEvent.EventType.rightMouseDown, .rightMouseUp] {
            if let e = NSEvent.mouseEvent(with: type, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                          windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1) {
                window.sendEvent(e)
            }
        }
    }

    /// Automated checks only: one real mouse event ("down", "drag", "up" or "scroll") at (x, y), with Shift held if b["shift"] is true.
    func testMouse(_ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        let p = web.convert(NSPoint(x: b["x"] as? Double ?? 0, y: b["y"] as? Double ?? 0), to: nil)
        let what = b["what"] as? String ?? ""
        if what == "scroll" {
            // A wheel event carries its place on the screen, measured from the top.
            if let c = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: Int32(b["dy"] as? Int ?? 0), wheel2: 0, wheel3: 0) {
                let s = window.convertPoint(toScreen: p)
                c.location = CGPoint(x: s.x, y: (NSScreen.screens.first?.frame.height ?? 0) - s.y)
                if let e = NSEvent(cgEvent: c) { web.scrollWheel(with: e) }
            }
        } else if let type = ["down": NSEvent.EventType.leftMouseDown, "drag": .leftMouseDragged, "up": .leftMouseUp][what],
                  let e = NSEvent.mouseEvent(with: type, location: p, modifierFlags: b["shift"] as? Bool == true ? .shift : [],
                                             timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                                             eventNumber: 0, clickCount: 1, pressure: what == "up" ? 0 : 1) {
            window.sendEvent(e)
        }
        reply(["status": 200], nil)
    }

    // MARK: printing
    private var printReply: ((Any?, String?) -> Void)?
    func printManuscript(_ b: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        guard printReply == nil, window.attachedSheet == nil else { return reply(["status": 204], nil) }
        let view = ManuscriptView(parts: b["parts"] as? [[String: Any]] ?? [], header: b["header"] as? String ?? "",
                                  font: b["font"] as? String ?? "Times New Roman")
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        // The view draws the whole sheet, margins included.
        info.orientation = .portrait
        info.topMargin = 0; info.bottomMargin = 0; info.leftMargin = 0; info.rightMargin = 0
        info.isHorizontallyCentered = false; info.isVerticallyCentered = false
        info.scalingFactor = 1
        let whole = b["whole"] as? Bool ?? false
        let right = whole && (testing ? b["rightHand"] as? Bool ?? false : UserDefaults.standard.bool(forKey: "printRightHand"))
        view.rightHand = right
        let panelTest = testing && b["panel"] as? Bool ?? false
        if testing, !panelTest {
            // Automated checks print to a PDF file, with no print window. They never reach a printer.
            guard let to = b["saveTo"] as? String else { return reply(["status": 400, "error": "no saveTo"], nil) }
            info.jobDisposition = .save
            info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = URL(fileURLWithPath: to)
            if b["paper"] as? String == "A4" { info.paperSize = NSSize(width: 595, height: 842) }
        }
        let op = NSPrintOperation(view: view, printInfo: info)
        op.jobTitle = b["title"] as? String ?? "Manuscript"   // also the name offered by Save as PDF
        if testing, !panelTest {
            op.showsPrintPanel = false; op.showsProgressPanel = false
            let ok = op.run()
            return reply(["status": ok ? 200 : 500, "pages": view.pages.count], nil)
        }
        op.printPanel.options = [.showsCopies, .showsPageRange, .showsPaperSize, .showsPreview]
        let choices = PrintChoices(view, on: right) { [testing] in if !testing { UserDefaults.standard.set($0, forKey: "printRightHand") } }
        if whole { op.printPanel.addAccessoryController(choices) }
        if panelTest { return testPanel(op, view, choices, b["picture"] as? String, reply) }
        printReply = reply
        op.runModal(for: window, delegate: self, didRun: #selector(printed(_:success:context:)), contextInfo: nil)
    }
    /// Automated checks only: the real print window, kept see-through and always cancelled. Replies with what it was
    /// set to, and the number of pages before and after ticking the box. b["picture"]: where to put a picture of it.
    func testPanel(_ op: NSPrintOperation, _ view: ManuscriptView, _ choices: PrintChoices, _ picture: String?, _ reply: @escaping (Any?, String?) -> Void) {
        var seen: [String: Any] = ["status": 204, "before": view.pages.count]
        printReply = { _, _ in reply(seen, nil) }
        let hide = Timer(timeInterval: 0.01, repeats: true) { _ in for w in NSApp.windows where w.alphaValue > 0.01 { w.alphaValue = 0.01; w.ignoresMouseEvents = true } }
        RunLoop.main.add(hide, forMode: .common)
        op.runModal(for: window, delegate: self, didRun: #selector(printed(_:success:context:)), contextInfo: nil)
        let look = Timer(timeInterval: 3, repeats: false) { [self] _ in
            let sheet = window.attachedSheet
            seen["shown"] = sheet != nil
            seen["inWindow"] = choices.isViewLoaded && choices.view.window != nil
            choices.rightHand.toggle()
            seen["after"] = view.pages.count
            if let v = sheet?.contentView, let to = picture, let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds) {
                v.cacheDisplay(in: v.bounds, to: rep)
                try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: to))
            }
            if let s = sheet { window.endSheet(s, returnCode: .cancel) }
            hide.invalidate()
        }
        RunLoop.main.add(look, forMode: .common)
    }
    @objc func printed(_ op: NSPrintOperation, success: Bool, context: UnsafeMutableRawPointer?) {
        printReply?(["status": success ? 200 : 204], nil)   // not printed: cancelled, or the Mac has already said why
        printReply = nil
    }

    func js(_ code: String) { web.evaluateJavaScript("window.tell && (" + code + ")") }

    // About Do Tell: the page draws it, at a readable size and the same on every computer.
    // If the page can't (it hasn't loaded), the Mac's own small About window stands in, with the version shown once.
    @objc func about(_ s: Any?) {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        let quoted = String(data: (try? JSONEncoder().encode(v)) ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
        web.evaluateJavaScript("window.tell && tell.about ? (tell.about(\(quoted), \(zoom)), true) : false") { r, _ in
            if r as? Bool == true { return }
            NSApp.orderFrontStandardAboutPanel(options: [.applicationVersion: v, .version: ""])
        }
    }

    // MARK: menu actions
    @objc func openFolder(_ s: Any?) {
        confirmUnsaved { [weak self] ok in
            guard ok, let self = self else { return }
            let p = NSOpenPanel()
            p.canChooseDirectories = true
            p.canChooseFiles = false
            p.prompt = "Open Book"
            p.message = "Choose the folder that holds the book's chapter files."
            if p.runModal() == .OK, let url = p.url { self.open(url) }
            else if self.book == nil { self.window.title = "Do Tell: no book open (File ▸ Open Book Folder…)" }
        }
    }
    @objc func save(_ s: Any?) { js("tell.save()") }
    @objc func undoEdit(_ s: Any?) { js("tell.undo()") }
    @objc func redoEdit(_ s: Any?) { js("tell.redo()") }
    @objc func find(_ s: Any?) {
        window.makeFirstResponder(web)   // or the page's search box would show a cursor and the keys go nowhere
        js("tell.find()")
    }
    @objc func toggleBible(_ s: Any?) { js("tell.toggleBible()") }
    @objc func findReplace(_ s: Any?) { js("tell.findReplace()") }
    @objc func nextChapter(_ s: Any?) { js("tell.next()") }
    @objc func prevChapter(_ s: Any?) { js("tell.prev()") }
    @objc func toggleDialogOnly(_ s: Any?) { js("tell.toggleDialogOnly()") }
    @objc func toggleTable(_ s: Any?) { js("tell.toggleTable()") }
    @objc func toggleAnalysis(_ s: Any?) { js("tell.toggleAnalysis()") }
    @objc func toggleLists(_ s: Any?) { js("tell.toggleLists()") }
    @objc func toggleHighlights(_ s: Any?) { js("tell.toggleHighlights()") }
    @objc func toggleChapterList(_ s: Any?) { js("tell.toggleChapterList()") }
    @objc func toggleTools(_ s: Any?) { js("tell.toggleTools()") }
    @objc func editDictionary(_ s: Any?) { js("tell.editDictionary()") }
    @objc func restoreGrammar(_ s: Any?) { js("tell.restoreGrammar()") }
    @objc func addMyWord(_ s: Any?) { js("tell.addMyWord()") }
    @objc func printBook(_ s: Any?) { js("(tell.print('book'), true)") }
    @objc func printChapter(_ s: Any?) { js("(tell.print('chapter'), true)") }
    @objc func showSettings(_ s: Any?) { js("(tell.settings(), true)") }
    @objc func editTitlePage(_ s: Any?) { js("(tell.editTitlePage(), true)") }
    @objc func saveCopy(_ s: Any?) { js("tell.saveCopy()") }
    @objc func showVersions(_ s: Any?) { js("(tell.versions(), true)") }
    @objc func toggleSheet(_ s: Any?) { js("tell.toggleSheet()") }
    @objc func editTemplate(_ s: Any?) { js("tell.editTemplate()") }
    @objc func toggleQuestions(_ s: Any?) { js("tell.toggleQuestions()") }
    @objc func editQuestionsTemplate(_ s: Any?) { js("tell.editQuestionsTemplate()") }
    @objc func toggleDefects(_ s: Any?) { js("tell.toggleDefects()") }
    @objc func togglePrep(_ s: Any?) { js("tell.togglePrep()") }
    @objc func toggleThemes(_ s: Any?) { js("tell.toggleThemes()") }
    @objc func toggleTodo(_ s: Any?) { js("tell.toggleTodo()") }
    @objc func toggleThreads(_ s: Any?) { js("tell.toggleThreads()") }
    @objc func togglePurgatory(_ s: Any?) { js("tell.togglePurgatory()") }
    @objc func sendToPurgatory(_ s: Any?) { js("tell.sendToPurgatory()") }
    @objc func toggleChecklist(_ s: Any?) { js("tell.toggleChecklist()") }
    @objc func format(_ s: NSMenuItem) {
        guard let name = s.representedObject as? String else { return }
        js("tell.format('\(name)')")
    }
    @objc func newChapter(_ s: Any?) { js("tell.chapterCommand('new')") }
    @objc func moveUp(_ s: Any?) { js("tell.chapterCommand('up')") }
    @objc func moveDown(_ s: Any?) { js("tell.chapterCommand('down')") }
    @objc func renameChapter(_ s: Any?) { js("tell.chapterCommand('rename')") }
    @objc func removeChapter(_ s: Any?) { js("tell.chapterCommand('remove')") }
    @objc func trashChapter(_ s: Any?) { js("tell.chapterCommand('trash')") }
    @objc func toggleNumbering(_ s: Any?) { js("tell.chapterCommand('numbering')") }
    @objc func toggleSpelling(_ s: Any?) {
        spellingOn.toggle()
        js("tell.setSpelling(\(spellingOn))")
    }
    var numbered = false   // the book's "Number the file names" switch, as the page last reported it
    var flags: [String: Bool] = [:]   // manuscript format, Courier New, smart quotes, as the page last reported them
    // Zoom, as in Typora's View menu: the whole page grows or shrinks; the setting is remembered.
    static let zoomSteps: [Double] = [0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0]
    var testZoom = 1.0   // automated checks zoom without touching the real setting
    var zoom: Double {
        get { testing ? testZoom : (UserDefaults.standard.object(forKey: "zoom") as? Double ?? 1.0) }
        set { if testing { testZoom = newValue } else { UserDefaults.standard.set(newValue, forKey: "zoom") } }
    }
    func setZoom(_ z: Double, show: Bool = true) {
        zoom = min(3.0, max(0.5, z))
        web.pageZoom = CGFloat(zoom)
        if show { js("tell.showZoom(\(Int((zoom * 100).rounded())), \(zoom))") }
    }
    func zoomBy(_ dir: Int) {
        let steps = AppDelegate.zoomSteps
        if dir > 0 { setZoom(steps.first { $0 > zoom + 0.001 } ?? steps.last!) }
        else { setZoom(steps.last { $0 < zoom - 0.001 } ?? steps.first!) }
    }
    @objc func zoomIn(_ s: Any?) { zoomBy(1) }
    @objc func zoomOut(_ s: Any?) { zoomBy(-1) }
    @objc func actualSize(_ s: Any?) { setZoom(1.0) }
    @objc func toggleFlag(_ s: NSMenuItem) {
        guard let name = s.representedObject as? String else { return }
        js("tell.toggleFlag('\(name)')")
    }
    var spellingOn: Bool {
        get { UserDefaults.standard.object(forKey: "spellingOn") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "spellingOn") }
    }
    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if item.action == #selector(toggleSpelling(_:)) { item.state = spellingOn ? .on : .off }
        if item.action == #selector(toggleNumbering(_:)) { item.state = numbered ? .on : .off }
        if item.action == #selector(toggleFlag(_:)), let n = item.representedObject as? String { item.state = flags[n] == true ? .on : .off }
        return true
    }
    @objc func reloadPage(_ s: Any?) { confirmUnsaved { [weak self] ok in if ok { self?.web.reload() } } }

    /// Asks about unsaved edits, then calls `done(true)` if it's fine to go on
    /// (everything saved, or the person chose Don't Save), or `done(false)` to stay.
    func confirmUnsaved(_ done: @escaping (Bool) -> Void) {
        guard book != nil else { return done(true) }
        // The page saves what's left and says what it couldn't save, so the question can name it. Usually that's
        // nothing, and there's nothing to ask. A page that doesn't answer can't keep Do Tell from quitting.
        var answered = false
        let answer: ([String]?) -> Void = { [weak self] names in
            if answered { return }
            answered = true
            guard let self = self else { return done(true) }
            if names?.isEmpty ?? !self.hasUnsaved { done(true) } else { self.askToSave(names ?? [], done) }
        }
        web.callAsyncJavaScript("return await tell.finish();", arguments: [:], in: nil, in: .page) { r in
            if case .success(let v) = r { answer(v as? [String]) } else { answer(nil) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { answer(nil) }
    }
    func askToSave(_ names: [String], _ done: @escaping (Bool) -> Void) {
        let a = NSAlert()
        if names.count == 1 {
            a.messageText = "Save your changes to “\(names[0])”?"
            a.informativeText = "Do Tell couldn't save them by itself."
            a.addButton(withTitle: "Save")
        } else {
            a.messageText = names.isEmpty ? "Save your changes first?" : "Save your changes to \(names.count) files?"
            a.informativeText = names.isEmpty ? "Do Tell couldn't save some of them by itself."
                : "Do Tell couldn't save these by itself:\n" + names.map { "• " + $0 }.joined(separator: "\n")
            a.addButton(withTitle: "Save All")
        }
        a.addButton(withTitle: "Cancel")
        a.addButton(withTitle: "Don't Save")
        present(a) { [weak self] answer in
            guard let self = self else { return done(false) }
            switch answer {
            case .alertFirstButtonReturn:
                self.web.callAsyncJavaScript("await tell.saveAll(); return tell.hasUnsaved();", arguments: [:], in: nil, in: .page) { r in
                    // If a file clashed with another app, stay so you can decide.
                    if case .success(let v) = r, (v as? Bool) == false { done(true) } else { done(false) }
                }
            case .alertThirdButtonReturn: done(true)
            default: done(false)
            }
        }
    }

    /// Shows a question attached to the window (a sheet), so it appears in full screen too.
    /// A free-floating dialog would open on the ordinary desktop, out of sight of a full-screen window.
    func present(_ a: NSAlert, _ answer: @escaping (NSApplication.ModalResponse) -> Void) {
        // Automated checks never ask a person: the answer is Cancel, and the question counts as a failure.
        if testing {
            print("FAIL a question came up: \(a.messageText)"); fflush(stdout)
            return answer(.alertSecondButtonReturn)
        }
        if window.isMiniaturized { window.deminiaturize(nil) }
        if window.isVisible, window.attachedSheet == nil {
            NSApp.activate(ignoringOtherApps: true)
            a.beginSheetModal(for: window, completionHandler: answer)
        } else {
            answer(a.runModal())
        }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if finished || book == nil { return .terminateNow }
        confirmUnsaved { ok in NSApp.reply(toApplicationShouldTerminate: ok) }
        return .terminateLater
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func windowShouldClose(_ w: NSWindow) -> Bool {
        if finished { return true }
        confirmUnsaved { [weak self] ok in if ok { self?.finished = true; self?.window.close() } }
        return false
    }
    func application(_ app: NSApplication, open urls: [URL]) {
        if let u = urls.first { confirmUnsaved { [weak self] ok in if ok { self?.open(u) } } }
    }

    // Let the page's alert() and confirm() appear as Mac dialogs.
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = msg; present(a) { _ in completionHandler() }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = msg; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        present(a) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    // MARK: menus
    func buildMenus() {
        let main = NSMenu()
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let m = NSMenu(title: title)
            items.forEach { m.addItem($0) }
            let holder = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            holder.submenu = m
            main.addItem(holder)
            return m
        }
        func item(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k)
            i.keyEquivalentModifierMask = mods
            if let target = target { i.target = target }
            return i
        }
        let sep = { NSMenuItem.separator() }

        _ = menu("Do Tell", [
            item("About Do Tell", #selector(about(_:)), target: self), sep(),
            item("Settings…", #selector(showSettings(_:)), ",", target: self), sep(),
            item("Hide Do Tell", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))), sep(),
            item("Quit Do Tell", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = menu("File", [
            item("Open Book Folder…", #selector(openFolder(_:)), "o", target: self), sep(),
            // Do Tell saves by itself. This saves at once, and asks about a file another app has changed.
            item("Save Now", #selector(save(_:)), "s", target: self),
            item("Save a Copy As…", #selector(saveCopy(_:)), "s", [.command, .shift], target: self),
            item("Earlier Versions…", #selector(showVersions(_:)), target: self), sep(),
            item("Print Manuscript…", #selector(printBook(_:)), "p", target: self),
            item("Print This Chapter…", #selector(printChapter(_:)), "p", [.command, .shift], target: self),
            item("Title Page and Header…", #selector(editTitlePage(_:)), target: self), sep(),
            item("Close Window", #selector(NSWindow.performClose(_:)), "w"),
        ])
        let spelling = NSMenu(title: "Spelling")
        spelling.addItem(item("Check Spelling While Typing", #selector(toggleSpelling(_:)), target: self))
        spelling.addItem(item("This Book's Dictionary…", #selector(editDictionary(_:)), target: self))
        let spellItem = NSMenuItem(title: "Spelling", action: nil, keyEquivalent: "")
        spellItem.submenu = spelling
        // The grammar check is the page's own; its switch is kept there, like Smart Quotes.
        let grammar = NSMenu(title: "Grammar")
        let grammarSwitch = item("Check Grammar While Typing", #selector(toggleFlag(_:)), target: self)
        grammarSwitch.representedObject = "grammar"
        grammar.addItem(grammarSwitch)
        grammar.addItem(item("Mark Ignored Grammar Again…", #selector(restoreGrammar(_:)), target: self))
        let grammarItem = NSMenuItem(title: "Grammar", action: nil, keyEquivalent: "")
        grammarItem.submenu = grammar
        _ = menu("Edit", [
            item("Undo", #selector(undoEdit(_:)), "z", target: self),
            item("Redo", #selector(redoEdit(_:)), "z", [.command, .shift], target: self), sep(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"), sep(),
            item("Search Chapters…", #selector(find(_:)), "f", target: self),
            item("Find and Replace in This Chapter…", #selector(findReplace(_:)), "f", [.command, .option], target: self), sep(),
            item("Flag as a Word to Avoid", #selector(addMyWord(_:)), "m", [.command, .shift], target: self),
            item("Send Selection to Purgatory", #selector(sendToPurgatory(_:)), target: self), sep(),
            spellItem, grammarItem,
        ])
        // Format: the same commands and shortcuts as Typora's Format menu.
        func fmt(_ t: String, _ name: String, _ k: String, _ mods: NSEvent.ModifierFlags) -> NSMenuItem {
            let i = item(t, #selector(format(_:)), k, mods, target: self)
            i.representedObject = name
            return i
        }
        // Typora's zoom keys: ⇧⌘0, ⇧⌘=, ⇧⌘-.
        func zoomItem(_ t: String, _ a: Selector, _ k: String) -> NSMenuItem { item(t, a, k, [.command, .shift], target: self) }
        // A key that works without its own line in the menu (⌘+ also zooms in).
        func hiddenKey(_ t: String, _ a: Selector, _ k: String, _ mods: NSEvent.ModifierFlags) -> NSMenuItem {
            let i = item(t, a, k, mods, target: self)
            i.isHidden = true
            i.allowsKeyEquivalentWhenHidden = true
            return i
        }
        func hidden(_ t: String, _ a: Selector, _ k: String) -> NSMenuItem { hiddenKey(t, a, k, .command) }
        // A switch the page keeps (manuscript format, smart quotes), shown with a checkmark.
        func flagItem(_ t: String, _ name: String) -> NSMenuItem {
            let i = item(t, #selector(toggleFlag(_:)), target: self)
            i.representedObject = name
            return i
        }
        let imageMenu = NSMenu(title: "Image")
        imageMenu.addItem(fmt("Insert Image…", "image", "i", [.command, .control]))
        let imageItem = NSMenuItem(title: "Image", action: nil, keyEquivalent: "")
        imageItem.submenu = imageMenu
        _ = menu("Format", [
            fmt("Strong", "strong", "b", .command),
            fmt("Emphasis", "emphasis", "i", .command),
            fmt("Underline", "underline", "u", .command),
            fmt("Code", "code", "`", .control), sep(),
            fmt("Inline Math", "math", "m", .control),
            fmt("Strike", "strike", "`", [.control, .shift]),
            fmt("Comment", "comment", "-", .control), sep(),
            fmt("Hyperlink", "link", "k", .command),
            imageItem, sep(),
            fmt("Clear Format", "clear", "\\", .command), sep(),
            flagItem("Smart Quotes", "smart"),
            fmt("Make Straight Quotes Curly", "curl", "", []),
            flagItem("One Space Between Sentences", "onespace"),
        ])
        _ = menu("View", [
            // The two side columns. ⇧⌘L is Typora's key for its sidebar.
            item("Chapter List", #selector(toggleChapterList(_:)), "l", [.command, .shift], target: self),
            item("Tools", #selector(toggleTools(_:)), "0", [.command, .option], target: self), sep(),
            // The eleven tabs of the tools column, in order (the last two have letters: ⌥⌘0 is the tools themselves). The same key again puts the tab away.
            item("Themes", #selector(toggleThemes(_:)), "1", [.command, .option], target: self),
            item("Design", #selector(toggleQuestions(_:)), "2", [.command, .option], target: self),
            item("Prep", #selector(togglePrep(_:)), "3", [.command, .option], target: self),
            item("Breakdown", #selector(toggleSheet(_:)), "4", [.command, .option], target: self),
            item("1st Draft", #selector(toggleChecklist(_:)), "5", [.command, .option], target: self),
            item("Highlights", #selector(toggleHighlights(_:)), "6", [.command, .option], target: self),
            item("Analysis", #selector(toggleAnalysis(_:)), "7", [.command, .option], target: self),
            item("Defects", #selector(toggleDefects(_:)), "8", [.command, .option], target: self),
            item("To Do", #selector(toggleTodo(_:)), "9", [.command, .option], target: self),
            item("Threads", #selector(toggleThreads(_:)), "t", [.command, .shift], target: self),
            item("Purgatory", #selector(togglePurgatory(_:)), "d", [.command, .shift], target: self),
            // Not a tab: like Search, it borrows the tools column.
            item("Wiki", #selector(toggleBible(_:)), "b", [.command, .shift], target: self),
            // The keys these had before the tabs still work.
            hiddenKey("Analysis", #selector(toggleAnalysis(_:)), "a", [.command, .option]),
            hiddenKey("Breakdown", #selector(toggleSheet(_:)), "b", [.command, .option]),
            hiddenKey("Design", #selector(toggleQuestions(_:)), "k", [.command, .option]), sep(),
            item("Fade the Narration", #selector(toggleDialogOnly(_:)), "d", [.command, .option, .shift], target: self), sep(),
            item("Chapter Table", #selector(toggleTable(_:)), "t", [.command, .option], target: self),
            item("Word Lists", #selector(toggleLists(_:)), "l", [.command, .option], target: self), sep(),
            zoomItem("Actual Size", #selector(actualSize(_:)), "0"),
            zoomItem("Zoom In", #selector(zoomIn(_:)), "="),
            zoomItem("Zoom Out", #selector(zoomOut(_:)), "-"),
            // The usual keys work too, without their own lines in the menu: ⌘+ (or ⌘=), ⌘- and ⌘0.
            hidden("Zoom In", #selector(zoomIn(_:)), "+"), hidden("Zoom In", #selector(zoomIn(_:)), "="),
            hidden("Zoom Out", #selector(zoomOut(_:)), "-"), hidden("Actual Size", #selector(actualSize(_:)), "0"), sep(),
            flagItem("Manuscript Format", "ms"),
            flagItem("Courier New", "courier"), sep(),
            item("Reload from Disk", #selector(reloadPage(_:)), "r", target: self),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        let up = String(Character(UnicodeScalar(NSUpArrowFunctionKey)!)), down = String(Character(UnicodeScalar(NSDownArrowFunctionKey)!))
        let left = String(Character(UnicodeScalar(NSLeftArrowFunctionKey)!)), right = String(Character(UnicodeScalar(NSRightArrowFunctionKey)!))
        _ = menu("Chapter", [
            // ⌃⌘ with an arrow, because ⌘ or ⌥ with one moves the cursor, and ⌥⌘↑ and ⌥⌘↓ move the chapter itself.
            // While the cursor isn't in any text, the arrows alone do this too (app.js). The older keys still work.
            item("Previous Chapter", #selector(prevChapter(_:)), left, [.command, .control], target: self),
            item("Next Chapter", #selector(nextChapter(_:)), right, [.command, .control], target: self),
            hiddenKey("Previous Chapter", #selector(prevChapter(_:)), "[", [.command, .option]),
            hiddenKey("Next Chapter", #selector(nextChapter(_:)), "]", [.command, .option]), sep(),
            item("New Chapter…", #selector(newChapter(_:)), "n", [.command, .shift], target: self), sep(),
            item("Move Chapter Up", #selector(moveUp(_:)), up, [.command, .option], target: self),
            item("Move Chapter Down", #selector(moveDown(_:)), down, [.command, .option], target: self), sep(),
            item("Rename Chapter…", #selector(renameChapter(_:)), target: self),
            item("Remove from Book", #selector(removeChapter(_:)), target: self),
            item("Move to Trash…", #selector(trashChapter(_:)), target: self), sep(),
            item("Number the File Names", #selector(toggleNumbering(_:)), target: self), sep(),
            item("Edit Breakdown Sheet Template…", #selector(editTemplate(_:)), target: self),
            item("Edit Scene Design Template…", #selector(editQuestionsTemplate(_:)), target: self),
        ])
        let win = menu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
        ])
        NSApp.mainMenu = main
        NSApp.windowsMenu = win
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
