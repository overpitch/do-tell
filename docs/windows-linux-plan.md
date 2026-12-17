# Do Tell for Windows and Linux: the plan

Written Dec 16, 2026. Nothing here has been built yet. This plan is for when you decide to go ahead.

## The idea in one paragraph

Almost all of Do Tell is the editor page (the `web` folder): the editing, pattern colors, panels, chapter moves, breakdown sheets, smart quotes and manuscript format. Only a thin "shell" around that page is Mac-only. That shell is `app/main.swift`, about 740 lines. It gives the page a window and menus, and it reads, saves, renames and trashes files. It also asks the Mac's spell checker about each line. The plan builds a second shell with **Tauri**, which makes Windows and Linux apps from one set of code. The page already talks to its shell through a single small file (`web/api.js`), so the page itself hardly changes. Your current Mac app stays exactly as it is while this happens.

## Why Tauri

- **Tauri** (picked): small apps (around 10 MB) that use the web viewer already built into Windows and Linux. One shell covers both systems, and later it could cover the Mac too if you ever want a single shell.
- **Electron**: easier spell check, but every copy is about 150 MB. Its checker also only marks words as you type, which is the problem the Mac app already solved by drawing its own underlines.
- **A Windows-only wrapper**: a third set of code to keep in step with the other two, and still no Linux.

## What stays the same

Everything in the page: editing, highlights, tick boxes, dialog-only mode, the chapter table and Analysis panel, word lists, Words to avoid, breakdown sheets and their template, Index.md handling, numbering, undoing a chapter change, smart quotes, manuscript format, and spotting when Typora changes a file (the page checks for that itself every couple of seconds).

## Steps

### 1. Getting ready (on your Mac)
- Put the Do Tell code in a private GitHub repository, so GitHub can build the Windows and Linux copies. Your Mac doesn't need to build them.
- Install Rust and the Tauri tools on your Mac. Neither needs Xcode.
- Set up two free virtual machines in UTM for testing: Windows 11 and Ubuntu. Put a copy of `test-book` in each one. Never use the real vault.

### 2. The new shell: files (the safety rules)
Rebuild what `main.swift` does with files, keeping the same rules:
- Read chapters in the book folder (and the folder above, for an old word lists file). Save only `.md` files inside the book folder.
- Refuse a save if the file changed on disk since Do Tell read it, so a newer version from Typora is never overwritten without asking.
- Save safely, all at once, so a chapter is never left half written. On Windows this needs extra care, because OneDrive, antivirus programs or Typora can hold a file open for a moment. The plan is to wait briefly and retry, then say so plainly if the file stays locked.
- Rename chapters all or nothing, using temporary names so swaps like 04 and 05 can't collide.
- Check new chapter names for characters Windows won't allow in file names (such as `: ? " * < > |`), and say so before renaming.
- Move to Trash goes to the Recycle Bin on Windows and the Trash on Linux.
- Word lists and the template live in Do Tell's own settings folder: `%APPDATA%\Do Tell` on Windows, `~/.config/do-tell` on Linux.

### 3. Window, menus and shortcuts
- The same menus: File, Edit, Format, View, Chapter.
- ⌘ becomes Ctrl, and ⌥ becomes Alt. Typora on Windows uses the same Ctrl keys, so the Format shortcuts carry over.
- Some ⌥⌘ shortcuts clash with Windows or Linux keys. Each one gets checked in the test machines.
- The page's help text, tooltips and status messages show ⌘ symbols. They need to show "Ctrl+" on Windows and Linux.
- "Unsaved changes" shows as a * in the window title (there is no dot on the close button there). Do Tell asks before closing, quitting or switching books, as it does now.
- Open Book Folder, Export…, Zoom, Full Screen, remembering the last book and the window size.

### 4. Spell check (the biggest piece)
On the Mac, Do Tell asks the Mac's checker about each line and draws its own red underlines. It also has a right-click menu with suggestions, Add to Dictionary, Ignore, and Flag as a Word to Avoid, plus the run-together check for words like "textfADDED".
- **Windows:** use Windows' own spell checker, the one Word and Edge use, so words you add there are known.
- **Linux:** use Hunspell, the checker most Linux programs share, with an English dictionary.
- Words you add from Do Tell go into the system's own list where possible.
- The right-click menu is rebuilt in the page itself, so it looks the same on both systems.
- Expect small differences between systems in which words get flagged.

### 5. Look and fonts
- Windows has Georgia, Times New Roman and Courier New, so manuscript format looks the same there.
- Most Linux systems lack these fonts. Do Tell falls back to close matches (Liberation Serif and Liberation Mono), or you install Microsoft's free core fonts.
- The icon is drawn once as Windows and Linux icon files from the same yellow speech bubble.

### 6. Building and installing
- GitHub builds a Windows installer and a Linux AppImage each time the code changes.
- Windows will show "Windows protected your PC" the first time, because the app isn't signed. Choose "More info", then "Run anyway". Signing costs money and only matters if other people use it.

### 7. Testing
- Bring over the existing automatic checks in `tools/` (saving and clashes, chapter changes, word lists, menus, panels, sheets, format, zoom) so they run in the new shell too.
- Then you try it by hand in each virtual machine, on a copy of the test book: type, save, change a chapter in another program, move and rename chapters, trash one, use spell check.

### 8. Later, optional: one shell for all three
Once Windows and Linux work well, you could decide whether the Mac also moves to the Tauri shell, so there's only one shell to keep up. The catch is that spell check on the Mac would need rebuilding there too. Nothing forces this, and the current Mac app keeps working either way.

## Size

About as big as building the Mac app was (stage 3). Spell check takes the most time, then the menus and shortcuts.

## Risks

- Spell check behaving a little differently on each system.
- Files locked for a moment on Windows (OneDrive, antivirus).
- Missing fonts on Linux.
- Some shortcuts clashing with Windows or Linux keys.
- The Windows warning on first opening, because the app isn't signed.
- Testing only in virtual machines, not on a real PC.
