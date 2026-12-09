# Tell

An editor for a novel's markdown chapters that colors writing patterns as you type.
It does the same job as Pattern Review, in a page you can also edit.

## The Mac app

Build it (Xcode isn't needed; Apple's command-line tools are enough):

```
zsh app/build.sh
```

That makes `build/Tell.app`. Drag it to Applications if you like.
The first time it opens, it asks for a book folder, and after that it reopens the last one. Use File ▸ Open Book Folder… (⌘O) to switch books.

- ⌘S saves the chapter, and ⌥⌘S saves every chapter with changes.
- If any chapter has unsaved edits, the red close button shows a dot. Tell then asks before quitting or switching books.
- ⌥⌘[ and ⌥⌘] move to the previous and next chapter. ⌥⌘D switches the dialog highlight, ⇧⌥⌘D switches dialog-only mode, and ⌥⌘T shows the chapter table.
- Misspelled words get a red dotted underline from the Mac spell checker. Tell draws the underline itself, so it shows as soon as a chapter opens. Right-click an underlined word for suggestions, to add it to the spelling dictionary, or to ignore it for this session (until you quit). The same menu can flag it as a word to avoid, under its own Style heading. Turn it off under Edit ▸ Spelling.

To check the app's saving on a copy of a book (never on the real one):
`build/Tell.app/Contents/MacOS/Tell "<copy of book folder>" --test-script tools/app-selftest.js`

## The three panels

Chapter table (⌥⌘T), Word lists (⌥⌘L) and Analysis (⌥⌘A) sit above the chapter and use most of the window's width; the text keeps its narrower reading column. Each has its name at the top and a small boxed ✕ to close it. Its box in the top bar and its shortcut also show and hide it. Opening a panel brings it into view, and closing it takes you back to your place in the text.

## Word lists and Words to avoid (⌥⌘L, or the "Word lists" box)

- The Word lists panel shows each group in Review Patterns.md as tags. Click a tag to change it, click its × to remove it, or type in a group's box and press Return to add. You can add several at once, separated by commas.
- **Words to avoid** is your own list of words to catch and cut, with its own color and tick box. It is separate from the spelling dictionary. To add to it, right-click a word and choose Flag as a Word to Avoid, or select a word or phrase and press ⇧⌘M (also in the Edit menu). With nothing selected, ⇧⌘M flags the word at the cursor. You can also click the + on a word in the Analysis panel.
- Changes are saved straight into Review Patterns.md. Only the line a word is on changes; comments, "regex:" lines and the layout stay as they were. Pattern Review (review.py) reads the same file, so it sees Words to avoid too.
- Besides chapter files, the word lists file is the only file Tell will save.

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
  It skips files starting `00_`, files ending ` - cbs`, Index.md and the word lists file.
- **Word lists**: it looks for `Review Patterns.md` in the book folder, then in a `QA` folder inside it, then in the folder above, then in a `QA` folder next to the book.
  When you save the lists, the colors update.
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
