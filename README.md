# Do Tell

An editor for a novel's markdown chapters that colors writing patterns as you type.
It does everything Pattern Review did, in a page you can also edit, and keeps its own word lists.
Pattern Review.html, review.py, Review Patterns.md and "Keep Pattern Review Fresh.command" are no longer needed. Tell never deletes or changes them; remove them yourself whenever you like.

## The Mac app

Build it (Xcode isn't needed; Apple's command-line tools are enough):

```
zsh app/build.sh
```

That makes `build/Do Tell.app`. Drag it to Applications if you like.
The first time it opens, it asks for a book folder, and after that it reopens the last one. Use File ▸ Open Book Folder… (⌘O) to switch books.

- ⌘S saves the chapter, and ⌥⌘S saves every chapter with changes.
- If any chapter has unsaved edits, the red close button shows a dot. Tell then asks before quitting or switching books.
- ⌥⌘[ and ⌥⌘] move to the previous and next chapter. ⌥⌘D switches the dialog highlight, ⇧⌥⌘D switches dialog-only mode, and ⌥⌘T shows the chapter table.
- Misspelled words get a red dotted underline from the Mac spell checker. Tell draws the underline itself, so it shows as soon as a chapter opens. Right-click an underlined word for suggestions, to add it to the spelling dictionary, or to ignore it for this session (until you quit). The same menu can flag it as a word to avoid, under its own Style heading. Turn it off under Edit ▸ Spelling.

To check the app on a copy of a book (never on the real one), run it with one of the test scripts in `tools/` (`app-selftest.js` for saving, `app-chaptertest.js` for chapter changes, `app-liststest.js` for the word lists, `app-menutest.js`, `app-paneltest.js`). Test runs keep their settings in a scratch folder, apart from yours:
`"build/Do Tell.app/Contents/MacOS/Tell" "<copy of book folder>" --test-script tools/app-selftest.js`

## Manuscript format and smart quotes

View ▸ Manuscript Format (on by default) shows the chapter the way William Shunn's modern manuscript format sets a page: Times New Roman 12 point (View ▸ Courier New switches the font), double-spaced, each paragraph's first line indented half an inch, ragged right, on a letter-size page with one-inch margins. It changes only how the text looks, never the file.

In manuscript format the chapter is also laid out the way the manuscript export (Smooth/export/build.py) lays it out: "Chapter N" at the top of the page (only the export drops it about three inches down, for paper submissions), the bold dateline lines at the top centered and plain, then one empty line; two or more blank lines in a row show as a centered "#" scene break; the first paragraph of a chapter and after a scene break isn't indented. The one blank line markdown needs between paragraphs takes no space, and the arrow keys step over it.

Format ▸ Smart Quotes (on by default) turns a typed " or ' into a curly one as you type. Quotes already in the file, and pasted text, are left as they are.

## Breakdown sheets

Each chapter has a breakdown sheet beside it, "<chapter> - cbs.md": your freeform notes for that chapter. Tick "Breakdown sheet" in the top bar (or View ▸ Breakdown Sheet, ⌥⌘B) to open it on the right of the chapter, and edit it as plain text. ⌘S saves it with the chapter. Do Tell never reshapes a sheet: it saves exactly what you typed. If Typora changes a sheet, Do Tell reloads it, and it never writes over a newer version without asking.

A chapter without a sheet gets one when you open it (the status bar says so), and New Chapter makes one too. Sheets move and rename with their chapters, and each sheet's heading names its chapter, "# Chapter Breakdown Sheet - Chapter 11, Wake", kept up to date as chapters move. That heading is the only line Do Tell ever changes in a sheet. New sheets copy Do Tell's own template (Chapter ▸ Edit Breakdown Sheet Template…), which started as the vault's Chapter Breakdown Sheet Template without its top block.

### Scene Design (the questions before the sheet)

The questions you answer before filling in a sheet ("For each scene: Who has the most to lose?…") live at the bottom of the same sheet file, under "# Scene Design", below some blank space so they stay out of the way in Typora. No extra file. Tick "Scene Design" in the top bar (or View ▸ Scene Design, ⌥⌘K) to see them. While they show, the chapter steps aside: the questions fill the left half of the window and the sheet the right. Untick Scene Design to bring the chapter back. The sheet panel stops just above them, so nothing shows twice. ⌘S saves both into the one file, and the sheet part is kept exactly as it was.

Every new sheet gets a fresh copy of the questions. An older sheet without them gets them when you show Scene Design for it, as an unsaved edit that ⌘S keeps. The questions come from Do Tell's own questions template (Chapter ▸ Edit Scene Design Template…).

## Zoom

View ▸ Actual Size ⇧⌘0, Zoom In ⇧⌘= (⌘+ works too) and Zoom Out ⇧⌘-, as in Typora. Each step shows a small box at the top right with the size, − and + buttons and Reset; it fades after a moment. Do Tell remembers the size.

## Format menu

The same commands and shortcuts as Typora: Strong ⌘B, Emphasis ⌘I, Underline ⌘U, Code ⌃`, Inline Math ⌃M, Strike ⌃⇧`, Comment ⌃-, Hyperlink ⌘K, Image ▸ Insert Image… ⌃⌘I, and Clear Format ⌘\\. Each one wraps the selection (or the word at the cursor) in the same markdown Typora writes, and pressing it again takes it off.

## Managing chapters (in the Chapter table, or the Chapter menu)

- **Move** a chapter by dragging its ⠿ grip, or with ⌥⌘↑ and ⌥⌘↓ for the chapter you're reading.
- The **⋯** at the end of each row has Move Up, Move Down, Rename…, New Chapter After This, Remove from Book and Move to Trash….
- **＋ New Chapter** adds an empty chapter after the one you're reading.
- **Remove from Book** takes it out of Index.md but keeps the file. It then shows under **Not in the book**, with an Add to Book button. Files listed under Index.md's ignoredFiles show there too, and Add to Book takes them off that list.
- **Move to Trash…** asks first. You can put the file back from the Trash in Finder. If the chapter has a breakdown sheet, a box (unticked unless you tick it) asks whether the sheet goes too.
- **Number the file names**: with the switch on, every chapter's file name starts with its place in the book (01, 02… or 001 past 99 chapters), and every move renumbers them. Turning it on or off shows the list of renames before doing them.
- **Breakdown sheets** (" - cbs" files) are renamed along with their chapter, and are never opened for writing, so their contents stay byte for byte as they were.
- Every change updates only the `scenes:` list in Index.md (and ignoredFiles for Add to Book). Everything else in that file stays as written. A book with no Index.md gets a new Longform one the first time you change the order.
- **Edit ▸ Undo Chapter Change** (or the Undo link at the top of the table) puts back the last move, rename, add or removal, including file names. A trashed chapter comes back from Finder's Trash instead.
- A chapter with unsaved edits has to be saved before it can be removed or trashed. Moving and renaming keep your unsaved edits.

## The three panels

Chapter table (⌥⌘T), Word lists (⌥⌘L) and Analysis (⌥⌘A) sit above the chapter and use most of the window's width; the text keeps its narrower reading column. Each has its name at the top and a small boxed ✕ to close it. Its box in the top bar and its shortcut also show and hide it. Opening a panel brings it into view, and closing it takes you back to your place in the text.

## Word lists and Words to avoid (⌥⌘L, or the "Word lists" box)

- The lists are Tell's own and are shared by all your books. They're kept in `~/Library/Application Support/Tell/word-lists.json`, not in any book folder.
- The first time Tell opens a book, it copies the lists from that book's Review Patterns.md (if there is one) and uses its own copy from then on. That file is only read, never changed. With no such file, Tell starts with its own starter lists.
- The Word lists panel shows each list as tags. Click a tag to change it, click its × to remove it, or type in a list's box and press Return to add. You can add several at once, separated by commas.
- ＋ New List adds a list. Each list has ↑ and ↓ to change the order, Rename, and Delete (which asks first). Click a list's color square to pick another color.
- Adverbs has a switch: **Also every word ending in "-ly", except these**. The exceptions are tags too, so you can add words like "holly" that end in -ly but aren't adverbs.
- **Export…** saves a copy of the lists in the old Review Patterns.md layout, wherever you choose.
- **Words to avoid** is your own list of words to catch and cut, with its own color and tick box. It is separate from the spelling dictionary. To add to it, right-click a word and choose Flag as a Word to Avoid, or select a word or phrase and press ⇧⌘M (also in the Edit menu). With nothing selected, ⇧⌘M flags the word at the cursor. You can also click the + on a word in the Analysis panel.
- Changes are saved as soon as you make them, and the colors update at once.

## Analysis (⌥⌘A, or the "Analysis" box)

A panel above the chapter that updates as you type:

- **Sentence rhythm**: a bar for every sentence, in order. It gives the average length and the "variety", meaning how much the lengths differ. Blue bars are same-length runs: 4 or more sentences in a row within 3 words of each other, ignoring short lines. Amber bars are sentences of 30 words or more. Click a bar to go to that sentence.
- **Most-used words**: names and short common words are left out. "×3" means three times as often as in the other chapters. Click a word to outline it everywhere in the chapter. Tick the box to underline close repeats, meaning the same word again within 40 words.
- **Sentence openings**: the words that most often start a sentence. Click one to mark those sentences. Tick the box to outline back-to-back sentences that start with the same word.

The marks show only while the panel is open. The chapter table also gains average sentence length and variety for each chapter.

## Running it in a browser instead

```
python3 tell.py "test-book/The Falconer's Wife"
```

That opens Tell in your web browser. Leave the Terminal window open while you work. Press Ctrl-C there to stop.
Point it at any folder of .md chapters.

## What it does with your files

- **Chapter order** comes from a Longform `Index.md` (its `scenes:` list) if the folder has one. Otherwise it uses file names, so "2 Deal" comes before "10 Wake".
  It skips files starting `00_`, files ending ` - cbs`, Index.md and any Review Patterns.md.
- **Word lists**: Tell's own (see above). To copy them the first time, it looks for `Review Patterns.md` in the book folder, then in a `QA` folder inside it, then in the folder above, then in a `QA` folder next to the book.
- Tell writes only chapter files and Index.md inside the book folder, plus its own settings. It renames and trashes files only when you ask in the Chapter table.
- **Saving** (⌘S, or ⌘⌥S to save every chapter with changes) writes only the text you see.
  The frontmatter at the top and the `[NOTES]` section at the bottom are put back exactly as they were. The file is written in one step, so it is never left half saved.
- **Changes from Typora or Obsidian**: Tell checks every second and a half.
  If you have no unsaved edits in that chapter, it quietly loads the new version. If you do, it saves nothing over the newer file and asks which version you want.
  If only the frontmatter or notes changed, it takes those and keeps your edits.
- Unsaved edits in several chapters are all kept while you move between chapters. The chapter menu marks them with •, and a chapter with a clash gets ⚠.

## Files

- `web/`: the page itself. `analysis.js` holds the matching rules, copied from review.py. `book.js` handles chapter order and the frontmatter and NOTES split. `editor.js` does the coloring. `app.js` does saving and watching.
- `web/vendor/codemirror.js`: the editor library, kept here so Tell works offline. `build-cm/` rebuilds it.
- `tell.py`: the small helper that reads and saves files for the browser version.
- `tools/parity.mjs`: checks that Tell's colors and counts match review.py exactly:
  `node tools/parity.mjs "test-book/The Falconer's Wife" "test-book/Review Patterns.md"`
- `tools/review_reference.py`: an untouched copy of review.py, used only by that check.
- `tools/chapters-test.mjs` and `tools/lists-test.mjs`: checks for the Index.md editing, renaming and word lists rules (`node tools/chapters-test.mjs`). The lists check confirms that Tell's copy of the lists colors every chapter exactly as Review Patterns.md did.
