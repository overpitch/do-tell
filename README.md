# Do Tell

An editor for a novel writer.

## The Mac app

Build it (Xcode isn't needed; Apple's command-line tools are enough):

```
zsh app/build.sh
```

That makes `build/Do Tell.app`. Drag it to Applications if you like.
The first time it opens, it asks for a book folder, and after that it reopens the last one. Use File ▸ Open Book Folder… (⌘O) to switch books.

- Do Tell saves by itself: a couple of seconds after you pause, every ten seconds or so if you don't, and at once when you change chapters, switch to another app or quit. That covers everything, not only the chapter you're in. File ▸ Save Now (⌘S) saves right away, for when you'd rather not wait.
- File ▸ Save a Copy As… (⇧⌘S) saves a copy of the open chapter wherever you like. The book keeps using its own file.
- File ▸ Earlier Versions… shows the chapter as it was earlier, and can bring that back (see below).
- Quitting asks nothing, unless something couldn't be saved. Then the red close button shows a dot, the status bar names what it was, and Do Tell asks before quitting or switching books.
- The left and right arrow keys go to the previous and next chapter while the cursor isn't in any text. Press Esc to take the cursor out of the chapter, and click in the text to put it back. While you're typing the arrows move the cursor as usual, and ⌃⌘← and ⌃⌘→ (in the Chapter menu) change chapters instead. The older keys ⌥⌘[ and ⌥⌘] still work.
- ⇧⌥⌘D fades the narration, and ⌥⌘T shows the chapter table.
- Misspelled words get a red dotted underline from the Mac spell checker. Tell draws the underline itself, so it shows as soon as a chapter opens. Right-click an underlined word for suggestions, to add it to this book's dictionary or to the Mac's (which every app uses), or to ignore it for this session (until you quit). The same menu can flag it as a word to avoid, under its own Style heading. Turn it off under Edit ▸ Spelling.

To check the app on a copy of a book (never on the real one), run it with one of the test scripts in `tools/` (`app-selftest.js` and `app-savetest.js` for saving, `app-quittest.js` for saving and then quitting straight away, `app-chaptertest.js` for chapter changes, `app-liststest.js` for the word lists, `app-menutest.js`, `app-workbenchtest.js` for the layout, `app-defectstest.js` for the Defects tab and sheet indenting, `app-fixedtest.js` for fixed defects leaving the list, `app-preptest.js` for the Prep tab, `app-themestest.js` for the Themes tab, `app-purgatorytest.js` for Purgatory, `app-checklisttest.js` for the 1st Draft tab, `app-todotest.js` for the To Do tab, `app-threadstest.js` for the Threads tab, `app-spacetest.js` for one space between sentences, `app-breakstest.js` for the blank lines between paragraphs, `app-gradetest.js` for the reading grade in the status bar, `app-notestest.js` for a chapter's notes, `app-dictionarytest.js` for the book's dictionary, `app-mousetest.js` for accidental presses while scrolling, `app-searchtest.js` for Search, `app-readabilitytest.js` for hard-to-read sentences, `app-arrowtest.js` for changing chapters with the arrow keys, `app-racetest.js` for saving while Do Tell looks for other apps' changes). Test runs use a window you can't see and never ask you anything: a question that comes up is answered Cancel and reported as a failure. They keep their settings in a scratch folder, apart from yours:
`"build/Do Tell.app/Contents/MacOS/Tell" "<copy of book folder>" --test-script tools/app-selftest.js`

## The window: the Workbench

Three columns under a slim top bar. Everything in it is drawn by the page itself, not by the Mac, so it will look and work the same on Windows and Linux.

- **Chapters, on the left.** One row per chapter: its number, name and word count. Click a row to open it. A • marks changes that couldn't be saved and ⚠ a clash with another app. Drag a row to move the chapter. Right-click a row, or click its ⋯, to move, rename or remove it. **+ New Chapter** at the top starts an empty chapter. "Not in the book" lists files the book doesn't use, each with a **Put in Book** button that asks first. At the bottom are the whole book's word count and the **Chapter table** button.
- **The page, in the middle.** It scrolls on its own, and keeps your place when a side column opens, closes or changes width.
- **The tools, on the right**, as eleven tabs down the window's right edge, each a small picture with its name: **Themes**, **Design**, **Prep** and **Breakdown** for getting ready to write, **1st Draft** for the steps each chapter goes through, **Highlights**, **Analysis** and **Defects** for working through them, and **To Do**, **Threads** and **Purgatory** for the book as a whole (View menu, ⌥⌘1 to ⌥⌘9, then ⇧⌘T for Threads and ⇧⌘D for Purgatory; the same key again puts the tools away). The older keys ⌥⌘A, ⌥⌘B and ⌥⌘K still work.
- **The border between the page and the tools** can be dragged left or right. The tabs you write in (Themes, Prep, Breakdown, and the wiki), the ones you read, and Design each remember their own width. Double-click the border for the usual width. The page keeps at least 360 pixels and the tools 312, so neither can disappear.
- **The border between the chapter list and the page** drags the same way, so long chapter names can be read in full. It goes from 180 to 380 pixels, and Do Tell remembers it. Double-click to make it just wide enough for every chapter name, and again for the usual 232.
- The button at each end of the top bar hides or shows the column on its side (View ▸ Chapter List ⇧⌘L, View ▸ Tools ⌥⌘0), for when you just want the page.
- The status bar at the bottom has the chapter's word count, its reading grade (both keep up as you type) and whether it is saved. It says "Saving…" for a moment after a change.

### Search (⌘F)

The **Search** button in the top bar, or Edit ▸ Search Chapters… (⌘F), finds a word or phrase. Choose **All chapters** or **This chapter only**; Do Tell remembers which. The results show on the right, grouped by chapter with the words around each one, and the chapter list shows how many each chapter has.

- Click a result to go to it. ⌘G and ⇧⌘G (or Return and Shift-Return in the box) go to the next and the previous one, on through the chapters.
- With "This chapter only", clicking another chapter in the list searches that one instead.
- "Whole words only" finds "Frank" and "Frank's" but not "frankly". "Match capitals" tells "Frank" from "frank". Spaces you type count, so "medic " with a space after it isn't found in "medical". Curly and straight quotes count as the same, and italics don't get in the way.
- It includes changes you haven't saved. It doesn't look in chapter notes or breakdown sheets.
- ⌘F always puts the cursor in the search box, wherever it was before, so you can type straight away.
- Esc or ✕ closes it and brings back the tab that was there.

To replace words, use Edit ▸ Find and Replace in This Chapter… (⌥⌘F), which works in the open chapter only. With the cursor in the chapter notes, a breakdown sheet, Themes or another writing box, it searches that box instead.

### Highlights

A switch for each kind of color. **Dialog**: "Fade the narration" (the old dialog-only mode) dims everything except dialog (text in quotes) and inner monologue (text in italics). "Fade the dialog" does the opposite, leaving the narration. Turning one on turns the other off. **Sentences**: yellow marks unusually long sentences that are hard to read, and red marks those that are very hard to read, each with its own switch and this chapter's count. **Word lists**: one row per list with its color, how many of its words this chapter has, and its switch. All and None switch every list at once. Click a list's name to show that list alone, and click it again to bring the others back. **Edit word lists…** opens the word-list editor.

The yellow and red use the rule published for the Hemingway Editor's web page, with looser cutoffs. With Hemingway's own cutoffs it gave the same answers as that page on a set of test sentences in December 2026. A sentence of 14 words or more gets a school grade (the Automated Readability Index), worked out from its number of words and their average length: 4.71 × letters per word + 0.5 × words − 21.43, rounded. Grades 14 to 17 are yellow, and 18 and up are red. Hemingway starts yellow at 10 and red at 14, but the grade was made for whole passages and is harsh on single sentences, so in fiction that marks many ordinary ones. Shorter sentences are never marked. Listed words inside a marked sentence keep their own color, with a thin outline.

## Manuscript format and smart quotes

View ▸ Manuscript Format (on by default) shows the chapter the way William Shunn's modern manuscript format sets a page: Times New Roman 12 point (View ▸ Courier New switches the font), double-spaced, each paragraph's first line indented half an inch, ragged right, on a letter-size page with one-inch margins. It changes only how the text looks, never the file.

In manuscript format the chapter is also laid out the way the manuscript export (Smooth/export/build.py) lays it out: "Chapter N" at the top of the page (only the export drops it about three inches down, for paper submissions), the header centered and plain, then one empty line; two or more blank lines in a row show as a centered "#" scene break; the first paragraph of a chapter and after a scene break isn't indented. The one blank line markdown needs between paragraphs takes no space, and the arrow keys step over it.

Format ▸ Smart Quotes (on by default) makes every straight " or ' you put in curly: typed, pasted, or put in by a spelling or grammar correction. After a dash, a quote closes the dialog that's open ("But I—") or starts a new one. Clipped words such as 'em and '90s are recognized in pasted text. Quotes inside tags, `code` and link addresses stay straight.

Quotes already in the file are left as they are. Format ▸ Make Straight Quotes Curly turns all of them curly in the chapter that's open, or in the notes or breakdown sheet if you're typing there. Undo takes it back in one step.

## Printing

File ▸ Print Manuscript… (⌘P) prints the whole book, and Print This Chapter… (⇧⌘P) the open one, straight to the Mac's print window, where you can also choose pages, or save a PDF. Changes you haven't saved yet are included.

The book is laid out as the manuscript export does it: a title page with the word count, the opening quote (the "00_" files in Index.md), then each chapter three inches down a new page, in Index.md's order, with a running header and page numbers. It prints in Times New Roman, or in Courier New if View ▸ Courier New is on. Notes, breakdown sheets, highlights and spelling marks never print. One chapter by itself has no title page, and its pages start at 1.

- **The author.** Your name, address, phone and email are in Do Tell ▸ Settings… (⌘,). Do Tell asks for them the first time it runs, keeps them on this Mac, outside any book's folder, and uses them for every book.
- **This book's title and header.** Do Tell asks the first time you print a book, with a suggestion made from your name and the book's title. File ▸ Title Page and Header… changes them.
- **Double-sided.** In the print window, tick "Start each chapter on a right-hand page (for double-sided)" to add blank pages where they're needed. Do Tell remembers the tick. The Double-sided switch above it is the Mac's own, and starts out as your printer is set, so check it before printing single-sided. The blank pages don't change the page numbers.
- **Only some pages.** The print window counts sheets from the title page, so the page numbered 1 is usually its page 3. The preview shows which is which.

## Paragraphs

**Headers.** Lines that are bold from end to end, at the top of a chapter or right after a scene break, are a header: the place, the time and the date, say, each on its own line. They're centered, on screen and in print. Press Return or Shift-Return between them. A bold line anywhere else is ordinary text.

Return starts a new paragraph, and pressing it twice makes a scene break. Backspace at the start of a paragraph, or Delete at the end of one, joins it to its neighbor in one press. **Shift-Return** adds a line break inside a paragraph.

In the file, markdown needs a blank line between paragraphs, or other apps run them together. Do Tell sees to that by itself, however the text got there: typed, pasted, or left behind by a deletion. A chapter that's missing some gets them when you open it. It looks the same on the page, and the file gets them with the next save. Date lines, lists, headings, quotes, verse, line breaks made on purpose, frontmatter and notes are left alone.

## One space between sentences

Format ▸ One Space Between Sentences (on by default) leaves out the second space when you type two after a sentence, whether it ends in a period, a question mark, an exclamation mark or an ellipsis, with or without a closing quote or italics. It also takes the extra spaces out of a chapter when you open it, and out of text you paste into it. The file gets that with the next save, as with any change. Notes and breakdown sheets get the typing part only: what's already in them stays as it is.

## A chapter's notes

Under each chapter is a **Notes** box for anything you want to remember about it. The notes are kept at the end of the chapter's file, under `[NOTES]`, saved with the chapter. If you type a `[NOTES]` line in the chapter itself, what follows it moves to the box when you leave the text. They aren't counted in the words, highlights or analysis.

## Breakdown sheets

Each chapter has a breakdown sheet beside it, "<chapter> - cbs.md": your freeform notes for that chapter. Open the **Breakdown** tab (View ▸ Breakdown, ⌥⌘4) to see it on the right of the chapter, and edit it as plain text. The tools column widens for it. It's saved with the chapter. Do Tell never reshapes a sheet: it saves exactly what you typed. If Typora changes a sheet, Do Tell reloads it, and it never writes over a newer version without asking.

A chapter without a sheet gets one when you open it (the status bar says so), and New Chapter makes one too. Sheets move and rename with their chapters, and each sheet's heading names its chapter, "# Chapter Breakdown Sheet - Chapter 11, Wake", kept up to date as chapters move. That heading is the only line Do Tell ever changes in a sheet. New sheets copy Do Tell's own template ("Edit the sheet template…" at the top of the tab, or Chapter ▸ Edit Breakdown Sheet Template…), which started as the vault's Chapter Breakdown Sheet Template without its top block.

Lists in a sheet are shown indented. A line that starts with a number, a letter or a bullet ("1.", "a.", "ii.", "-") sits one stop in, and blank space at the start of any line moves it in further, one stop for each three spaces or each tab. Lines that wrap line up under their own text. **Tab** moves the line you're on (or every line you've selected) one stop in, by adding three spaces, and **Shift-Tab** moves it back out. A numbered item moved this way takes the number that fits where it lands. **Return** at the end of a list item starts the next one with its number; Return on an item with nothing in it ends the list. The indenting is only how the sheet is drawn: the file holds exactly what you typed.

### Scene Design (the Design tab: the questions before the sheet)

The questions you answer before filling in a sheet ("For each scene: Who has the most to lose?…") live at the bottom of the same sheet file, under "# Scene Design", below some blank space so they stay out of the way in Typora. No extra file. Open the **Design** tab (View ▸ Design, ⌥⌘2) to see them. While they show, the chapter steps aside: the questions fill the left half of the work area and the sheet the right. Any other tab brings the chapter back, at the line you left. The sheet stops just above the questions, so nothing shows twice. Both are saved in the one file, and the sheet part is kept exactly as it was.

Every new sheet gets a fresh copy of the questions. An older sheet without them gets them when you open the Design tab for it. The questions come from Do Tell's own questions template ("Edit the Scene Design template…" at the top of the tab, or Chapter ▸ Edit Scene Design Template…).

## Prep (your notes for getting ready to write)

Open the **Prep** tab (View ▸ Prep, ⌥⌘3) to read your pre-writing notes beside the chapter. Click in the text to change it. **Tab** and **Shift-Tab** move list items in and out, as in a breakdown sheet. The notes are the same for every chapter and every book: Do Tell keeps them with its own settings, so nothing is added to the book's folder.

## Themes (what this book is about)

Open the **Themes** tab (View ▸ Themes, ⌥⌘1) to keep the book's themes beside whichever chapter you're writing. It's plain text: click in it to write or change it. **Tab** and **Shift-Tab** move list items in and out, and bold, italics and underline are drawn as they are in a chapter. Each book has its own themes, kept in "Themes.md" in the book's folder. Do Tell makes the file the first time you save something there, and it's saved with everything else. If another app changes the file, the tab reloads, and Do Tell never writes over a newer version without asking.

## 1st Draft (the steps that make a chapter a first draft)

Open the **1st Draft** tab (View ▸ 1st Draft, ⌥⌘5) for a short checklist to work through in each chapter. Tick a step when you've done it for the open chapter. When every step is ticked, the chapter is a first draft. While the tab is open, the chapter list shows how far each chapter has got, such as "2/7", and a ✓ for each first draft.

The steps are the same for every chapter and every book. Do Tell comes with a starting list; **Change the Steps…** puts in your own, one a line. A step you reword in the same place keeps its ticks.

**Update the Wiki** is a step Do Tell helps with. **Read This Chapter** lists what the chapter says about your characters that the wiki doesn't have yet: work, age, looks, build and family, each as a quote. What may clash with a character's page comes first, in yellow, such as "a bald man" for someone with curls. **Add** puts the quote on the character's page, and **Skip** drops it for good. Click the name if it's about someone else, or **Who is it?** when the text doesn't say. Click a quote to go to it. Going through the whole list ticks the step. If you wrote your own steps, add one called "Update the Wiki" to get this.

It's done with plain rules, on your computer, with no AI. It finds plain wordings ("Mara Voss, the harbor pilot", "in her early 30s", "a tall man with a gray beard"), misses what's only implied, and gets some wrong, so nothing is added until you say so. For a thorough read, see "Filling in the wiki from the chapters" below.

The ticks are kept in "First Draft Checklist.md" in the book's folder, as an ordinary checklist with a heading for each chapter, and are saved with everything else. The steps themselves are kept with Do Tell's own settings.

## To Do (things to do for the book, or for one chapter)

Open the **To Do** tab (View ▸ To Do, ⌥⌘9) for a list of things to do. General ones come first, then the open chapter's, then the other chapters' (a switch hides those). Type one and press Return to add it to General, or click **Add to This Chapter**. A pasted list works too: each bullet, or each line, becomes one to-do, and indented bullets become steps under the one above.

- Tick one when it's done. A switch hides the finished ones, and a link under the list clears them out.
- Click a to-do to change its wording. Its ⋯ (or a right-click) moves it to this chapter, to another chapter or back to General, or removes it. Steps go along with the to-do they're under. Moving and removing can be undone from the line under the buttons.
- While the tab is open, the chapter list shows how many to-dos each chapter has left.

The list is kept in "To Do.md" in the book's folder, as an ordinary checklist with a heading for each chapter that has any. Do Tell makes the file the first time you save a to-do, and it's saved with everything else. Headings use the chapter's name without its number, so moving chapters doesn't affect them, and renaming a chapter in Do Tell renames its heading. If another app changes the file, the list reloads, and Do Tell never writes over a newer version without asking.

## Wiki (a page for each character, group, place, event and thing)

Click **Wiki** in the top bar (View ▸ Wiki, ⇧⌘B). Like Search, it borrows the tools column, and the tab that was there comes back when you close it.

- **New names in this chapter** lists likely names that don't have a page yet. **Add** makes a page, or files the name as another name for a page you have. If only part of a name was found, or too much, click the name (or Add ▸ Change the Name First…), type it as it should be, and then choose what it is. **Not a Name** stops it being offered. "Look in every chapter" covers the whole book at once. Nothing pops up while you write.
- A character's first or last name counts alone too, as in "Dr. Voss" or "Mara" for Mara Voss, and the page says which ones do. A last name that two characters share counts for neither, until you add it to one of them as another name. If "Mara" is someone else in your book, give her a page of her own.
- The list shows every page, from A to Z within each kind, with a strip of the chapters that name it. (Wiki.md itself keeps the order its pages were added in.) While it's open, those names are quietly underlined in the chapter.
- **Similar names** pairs up pages that may be about the same one: names that differ by an accent or a letter, a short name and a full one, or "Ray" and "Raymond" with the same last name. **Merge…** asks which name to keep and puts the two pages together. Nothing is lost: if both have, say, a birth year and they differ, the other one is written at the end of About. **Undo** is there until you change something else. **Not the Same** stops the pair being suggested. A new name that looks like a page you have gets the same two buttons. To join two pages it doesn't spot, use **Merge…** on a page.
- A page has the name, other names for the same one, whatever you want to write about it, and the first mention in each chapter. Click a mention to go to it. You can also add a chapter where someone appears without being named.
- **What's known** is for keeping someone the same from one chapter to the next. A character has a line for age, build, looks (hair, clothes, scars), eyes, work and family, and **Add another fact…** makes a line for anything else, on any page. You write them; Return goes to the next. They show on the card when you right-click the name.
- Under a line there can be quotes from the chapters, each with its chapter. Click one to go to it, **Use** to add its words to your line, or × to take it off for good. One whose words you change in the chapter goes by itself, and comes back if the words do. See "Filling in the wiki from the chapters" below.
- An event, such as a holiday or a battle, has a **When** line, written any way you like ("every December", "9 AD"). It shows on the event's card and isn't checked. A **group** can be an institution or a kind of person. A **thing** is any other name.
- Right-click a name in the chapter for a short card about it, even with the tools hidden. Select more than the name first to get the usual menu.
- The spell check accepts every name that has a page.
- Capitals count when names are looked up, so a man called Will isn't found in "he will".

**Checks.** A character's page has Born and Died. Do Tell compares them with the year each chapter is set in, and with ages the chapters give ("forty-five years old"), and shows what doesn't add up in yellow. "Not a Problem" puts a warning away until one of its facts changes. It's all done on your computer, with plain rules and no AI, so it only catches these few things.

- A chapter's year comes from the bold date line at its top. If that has no year, click **Set its year…**; it's kept in the wiki, not in the chapter. A chapter with no year isn't checked.
- Turn on **Moves through time** for a time traveler, whose chapters can be in any year.
- An age counts only when it's clear whose it is, and not when the sentence is about another time ("when he was ten years old").

**Filling in the wiki from the chapters.** Do Tell itself has no AI and sends nothing anywhere. To have the quotes filled in, ask Claude to read the chapters. It lists what they say about each page, and `node tools/wiki-found.mjs <book folder> <found.json> --write` files the list (without `--write` it only says what it would do). Every quote must be in its chapter word for word, your own lines are never changed, and quotes you took off don't come back. It can also note two passages that don't agree, which show in yellow with the other checks until you change either one or click Not a Problem. Save in Do Tell first; an open wiki then shows the new facts by itself.

Everything is kept in "Wiki.md" in the book's folder, as ordinary headings, lists and text. (It was "Story Bible.md" at first; Do Tell renames an older file by itself, with everything in it.) It's made the first time you save something in it, and is saved with everything else. Chapters go by their name without its number, so moving them doesn't affect it, and renaming one in Do Tell updates it. If another app changes the file, it reloads, and Do Tell never writes over a newer version without asking.

## The book's dictionary (words the spell check should accept)

Right-click an underlined name or term, such as "optio", and choose **Add “optio” to This Book's Dictionary**. It's accepted everywhere in this book from then on, and in no other book. Capitals don't matter, and a possessive ("optio's") is covered too, but a plural is a word of its own. The whole list is in the **Word lists** panel, in its own section under the lists (Edit ▸ Spelling ▸ **This Book's Dictionary…** goes straight there). Type a word there and press Return to add it (commas for several), or click its × to take it out.

The list is kept in "Book Dictionary.md" in the book's folder, one word per line. Do Tell makes the file the first time you add a word, and saves each word straight away. If another app changes the file, the list reloads.

For a sequel, click **Export…** in that section to save a copy of the list, then open the new book and click **Import…** there. Importing adds the words to the ones the book already has and never takes any out. Any plain list of words can be imported the same way.

## Grammar (a blue wavy underline)

Do Tell marks likely grammar mistakes in the chapter, such as "it's" for "its", "could of" and "taller then". Spelling is a red dotted line, grammar a blue wavy one. Rest the pointer on a mark to see what's wrong, or right-click it to change it, to choose **Ignore in This Sentence**, or to choose **Never Mark This Kind of Mistake**.

- Edit ▸ Grammar ▸ **Check Grammar While Typing** turns it on or off. **Mark Ignored Grammar Again…** undoes every "ignore" and "never".
- Names in the book's dictionary count as words it knows.
- It looks for mistakes, not style: spelling, spacing, long sentences and swearing are left alone. It doesn't catch everything, and dialog that breaks the rules on purpose may be marked.
- The checker is Harper, kept inside Do Tell. It works offline and sends nothing anywhere. What you've ignored is kept with Do Tell's own settings, not in the book's folder.

## Threads (the book's loose threads)

Open the **Threads** tab (View ▸ Threads, ⇧⌘T) to keep a list of the questions the story has raised and not yet answered. It works like Defects, but there's one list for the whole book. Click **Add Threads…**, paste a list or type one, and click **Add to the List**. Each number or bullet becomes one thread; with none, each line does. Pasting the same list again adds only what's new.

- Name the chapters in a thread, as in "(ch 3, 12)", "(chapters 2-4)" or "(ch Harbor)", and each becomes a link. It opens that chapter at the thread's place: a place you set by hand, or the words the thread quotes, or the closest match, which is marked as a guess. To correct a guess, select the right words in the chapter and click **Set Place to the Selection**. A thread can have a place in each chapter.
- A number means the chapter's place in the book. When you move, add or remove chapters in Do Tell, or the order changes in Index.md while the book is open, the numbers follow. A chapter taken out of the book is named by its title instead.
- Tick a thread when it's tied up, or click **Leave loose** when you mean to leave it open. **Edit** changes its wording. Its ⋯, or a right-click, has the rest.
- Drag a thread to put the list in your own order, say what's next at the top and back-burners at the bottom. Its ⋯ has Move to Top, Move Up, Move Down and Move to Bottom. New threads go at the bottom.
- While the tab is open, the passages that open threads quote are underlined in the chapter, and the chapter list shows how many loose threads name each chapter. A switch shows only the open chapter's.

The list is kept in "Loose Threads.md" in the book's folder, as an ordinary checklist, and is saved with everything else.

## Purgatory (passages you might want again)

For text you're cutting but don't want to lose. Select one or more paragraphs in a chapter, right-click, and choose **Send to Purgatory** (also in the Edit menu, and as a button in the tab). With nothing selected, a right-click offers the paragraph you clicked. A right-click on a misspelled word or a wiki name shows its own menu or card instead, unless more than that word is selected. It works in a chapter's Notes box too.

Use the **Purgatory** tab (View ▸ Purgatory, ⇧⌘D) to look through them, newest first, each with its chapter and when it was cut:

- **Put Back** goes to the chapter and returns the passage to its old place. Do Tell finds it by the words that were on either side. If those have changed, it says so and doesn't guess.
- **Put at the Cursor** puts it in the chapter that's showing: whole paragraphs after the paragraph the cursor is in, or before it when the cursor is at its very start.
- **Delete…** gets rid of it, and asks first.
- Undo in the chapter reverses sending and putting back, and the tab follows.

Nothing in Purgatory counts in the book's words, and it isn't printed. It's kept in "Purgatory.md" in the book's folder, and is written there the moment you send something, before the chapter is saved without it.

## Defects (a list of things to fix in a chapter)

Open the **Defects** tab (View ▸ Defects, ⌥⌘8) to keep a list of things to fix in the open chapter, for example a proofreader's notes or the list an AI gave you. Click **Add Defects…**, paste the list, and click **Add to the List**. No special layout is needed: each number or bullet becomes one defect, and with none each line does. A list copied from a web page or a chat keeps its numbers. Lines that belong to no number or bullet (headings, an introduction, closing remarks) are shown under the box, each with an **Add** link, so nothing is left out unseen. Pasting the same list twice adds nothing new.

- A defect goes by itself once the wording it complains about is fixed or gone from the chapter: from the tab when the cursor leaves that paragraph, and from the file with the next save. If only one sentence of it is out of date, just that sentence goes. A line at the top names what went, with **Put It Back**, and Undo in the chapter brings it back too. Do Tell only counts wording it has seen in the chapter (or that nothing in the book resembles), so a defect that quotes nothing, or quotes loosely, stays until you tick it. Pasting the same list again leaves out the ones you already fixed.
- Tick a defect when you've fixed it. Click **Keep as is** when you disagree and are leaving the passage alone. The line at the top says how many are still open, "3 of 8 open", and "All 8 handled" when the chapter is done. The tick box opens a defect again. A defect's ⋯ (or a right-click) can also remove it, and "Remove the handled ones" clears out everything that's done.
- Wording in "quotes" is looked up in the chapter. If it's there, it's underlined in the list: click it to go to it, selected and ready to type over. Wording that isn't in the chapter now is grey, which is usually a sign you've already changed it. The match forgives curly or straight quotes, capitals, spacing, italics marks and a quote cut short with "…", but it has to be whole words.
- Click a defect's own text to go to its place in the chapter, even when it quotes nothing. If its wording isn't there, Do Tell goes to the closest match and says so. If that's the wrong spot, select the right words in the chapter and click **Set Place to the Selection**. A note about the whole chapter goes nowhere; you can mark one that way from its ⋯, with **About the Whole Chapter (No Place)**. A place you set is kept at the end of the defect's line in the file, as a comment that Typora doesn't show.
- While the tab is open, the first quoted passage of each open defect is underlined in the chapter, and the chapter list shows how many defects are open in each chapter.

The list is kept at the bottom of the chapter's breakdown sheet file, under "# Defects", as an ordinary checklist ("- [ ]" open, "- [x]" fixed, "- [x] (kept)" kept as is), so Typora and Obsidian show it with tick boxes too and a tick made there shows up in Do Tell. No extra file. It's saved with the chapter. The Breakdown and Design tabs never show it, and removing the last defect takes the heading away again.

## Zoom

View ▸ Actual Size ⇧⌘0, Zoom In ⇧⌘= and Zoom Out ⇧⌘-, as in Typora. The usual keys work too: ⌘+ (or ⌘=), ⌘- and ⌘0. Each step shows a small box at the top right with the size, − and + buttons and Reset; it fades after a moment. Do Tell remembers the size.

## Format menu

The same commands and shortcuts as Typora: Strong ⌘B, Emphasis ⌘I, Underline ⌘U, Code ⌃`, Inline Math ⌃M, Strike ⌃⇧`, Comment ⌃-, Hyperlink ⌘K, Image ▸ Insert Image… ⌃⌘I, and Clear Format ⌘\\. Each one wraps the selection (or the word at the cursor) in the same markdown Typora writes, and pressing it again takes it off.

## Managing chapters (in the chapter list, the Chapter table, or the Chapter menu)

- **Move** a chapter by dragging its row in the chapter list (or its ⠿ grip in the Chapter table), or with ⌥⌘↑ and ⌥⌘↓ for the chapter you're reading.
- Right-click a row, or click the **⋯** at its end, for Move Up, Move Down, Rename…, New Chapter After This, Remove from Book and Move to Trash…. This is Do Tell's own menu, the same in the list and the table.
- **+ New Chapter** at the top of the chapter list or the table adds an empty chapter after the one you're reading.
- **Remove from Book** takes it out of Index.md's scenes and puts it on its ignoredFiles list, but keeps the file. If its breakdown sheet is still blank, the sheet goes to the Trash; a sheet with anything written in it stays. The file then shows under **Not in the book**, with a **Put in Book** button, which asks first and takes it off ignoredFiles again.
- **Move to Trash…** asks first. You can put the file back from the Trash in Finder. If the chapter has a breakdown sheet, a box (unticked unless you tick it) asks whether the sheet goes too.
- **Number the file names** (a switch in the Chapter table, also in the Chapter menu): with the switch on, every chapter's file name starts with its place in the book (01, 02… or 001 past 99 chapters), and every move renumbers them. Turning it on or off shows the list of renames before doing them.
- **Breakdown sheets** (" - cbs" files) are renamed along with their chapter. Only the heading that names the chapter is updated; the rest of the sheet stays as it was.
- Every change updates only the `scenes:` list in Index.md (and ignoredFiles for Remove from Book and Put in Book). Everything else in that file stays as written. A book with no Index.md gets a new Longform one the first time you change the order.
- **Changing your mind**: drag the chapter back, rename it again, press Put in Book under Not in the book (it goes to the end of the book), or put a trashed file back from Finder's Trash and then press Put in Book. ⌘Z is for text only.
- Your latest edits are saved before a chapter is removed or trashed. If they can't be, Do Tell says so and leaves it where it is.

## The two big panels

The Chapter table (⌥⌘T, or the button under the chapter list) and the Word lists (⌥⌘L, or "Edit word lists…" on the Highlights tab) need the whole width, so each opens over the work area. Its ✕, Esc, or its shortcut again closes it, and the page underneath is where you left it. The table gives every chapter's word count, reading grade, sentence length and variety, and its count for each word list; click a chapter's name there to open it.

## Word lists and Words to avoid (⌥⌘L, or "Edit word lists…" on the Highlights tab)

- The lists are Tell's own and are shared by all your books. They're kept in `~/Library/Application Support/Tell/word-lists.json`, not in any book folder.
- The first time Tell opens a book, it copies the lists from that book's Review Patterns.md (if there is one) and uses its own copy from then on. That file is only read, never changed. With no such file, Tell starts with its own starter lists.
- The Word lists panel shows each list as tags. Click a tag to change it, click its × to remove it, or type in a list's box and press Return to add. You can add several at once, separated by commas. The words in every list are shown A to Z, capitals ignored, however they were added.
- Under the lists is **This Book's Dictionary**, the spelling words for the open book only (see above). It belongs to the book, not to Do Tell, and has its own Import… and Export….
- ＋ New List adds a list. Each list has ↑ and ↓ to change the order, Rename, and Delete (which asks first). Click a list's color square to pick another color.
- Adverbs has a switch: **Also every word ending in "-ly", except these**. The exceptions are tags too, so you can add words like "holly" that end in -ly but aren't adverbs.
- **Export…** saves a copy of the lists in the old Review Patterns.md layout, wherever you choose.
- **Words to avoid** is your own list of words to catch and cut, with its own color and switch. It is separate from the spelling dictionary. To add to it, right-click a word and choose Flag as a Word to Avoid, or select a word or phrase and press ⇧⌘M (also in the Edit menu). With nothing selected, ⇧⌘M flags the word at the cursor. You can also click the + on a word in the Analysis tab.
- Changes are saved as soon as you make them, and the colors update at once.

## Analysis (the Analysis tab, ⌥⌘7)

Beside the chapter, updating as you type:

- **Sentence rhythm**: a bar for every sentence, in order. It gives the average length and the "variety", meaning how much the lengths differ. Blue bars are same-length runs: 4 or more sentences in a row within 3 words of each other, ignoring short lines. Amber bars are sentences of 30 words or more. Click a bar to go to that sentence.
- **Most-used words**: names and short common words are left out. "×3" means three times as often as in the other chapters. Click a word to go to the next place it's used in the chapter. A switch underlines close repeats, meaning the same word again within 40 words; the words repeated most are listed under it.
- **Sentence openings**: the words that most often start a sentence. Click one to go to the next sentence that starts with it. Its switch outlines back-to-back sentences that start with the same word.

Everything it finds can be clicked. Click a word, an opening, or the number beside a switch (same-length runs, close repeats, repeated openings) to go to the next one, and again for the one after. Every place is outlined and the one you're at is orange. The bar at the bottom of the tab says which one it is, as in "2 of 6", and goes back and forward; ✕ or Esc takes the marks away.

The marks show only while the Analysis tab is open. The chapter table also gains average sentence length and variety for each chapter.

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
- Inside the book folder, Tell writes the chapter files, their breakdown sheets and Index.md, plus seven files of its own once you use them: Wiki.md, Themes.md, To Do.md, Loose Threads.md, Purgatory.md, First Draft Checklist.md and Book Dictionary.md. Its settings are kept elsewhere. It renames and trashes files only when you ask, in the chapter list, the Chapter table or the Chapter menu.
- **Saving** happens by itself and takes in everything: every chapter and its notes, breakdown sheets, Prep, Themes, the wiki, To Do, the loose threads, Purgatory and the 1st Draft ticks. It writes only the text you see. If something can't be saved because another app changed it, the status bar names it, and ⌘S asks which version to keep.
  A save that comes while you're typing leaves what you're in the middle of alone: a defect in the paragraph you're still working on, a to-do you're rewording, notes you're typing under a `[NOTES]` line.
  Frontmatter at the top of a chapter isn't shown, and is put back exactly as it was. The file is written in one step, so it is never left half saved.
- **Changes from Typora or Obsidian**: Tell checks every second and a half.
  Usually it quietly loads the new version. If you were changing the same chapter at that moment, it saves nothing over the newer file and asks which version you want. It also asks if the other app saved an older copy, with changes you made in Do Tell missing from it.
  If the other app changed only a part you haven't edited (the chapter or its notes), it takes that part and keeps your edits.
- **Earlier versions**: File ▸ Earlier Versions… lists the times Do Tell kept a version of the chapter, its breakdown sheet, Themes, the wiki, To Do, the loose threads, Purgatory, the 1st Draft ticks or Prep. Pick one to read it, with what's different from now in color. **Bring Back This Version** puts it in place of what's there now, which is kept as a version too.
  Do Tell keeps the text from before you started, one about every ten minutes while you write, one before a lot of text goes, and one whenever another app's version takes the place of yours. All of them stay for two weeks, then the last one of each day. They're in Do Tell's own settings folder (`~/Library/Application Support/Tell/versions`), never in the book's folder. Do Tell can only show what it kept itself, so there are none from before it began saving this way.

## License

MIT. See the `LICENSE` file. The editor library kept in `web/vendor/codemirror.js` is also MIT; its notices are in `web/vendor/codemirror-LICENSES.txt`. The grammar checker in `web/vendor/harper/` is Harper, under the Apache License 2.0, which travels with it in that folder.

## Files

- `web/`: the page itself. `analysis.js` holds the matching rules, copied from review.py. `book.js` handles chapter order and the frontmatter and NOTES split. `editor.js` does the coloring. `app.js` does saving, watching and the Workbench layout. `autosave.js` says when to save, and `versions.js` shows the earlier versions. `platform.js` holds the few words that differ between computers (⌘S or Ctrl+S, Trash or Recycle Bin), so the rest of the page has no Mac-only wording.
- `web/vendor/codemirror.js`: the editor library, kept here so Tell works offline. `build-cm/` rebuilds it. `web/vendor/codemirror-LICENSES.txt` holds that library's own license notices, which have to travel with it.
- `web/vendor/harper/`: Harper, the grammar checker, unmodified (about 20 MB). `grammar.js` draws the marks and the menu, `grammar-worker.js` runs Harper in the background, and `grammar-rules.js` says which of its rules are used.
- `tools/grammar-test.mjs`: checks for the grammar rules, with made-up text (`node tools/grammar-test.mjs`). `tools/app-grammartest.js` checks the marks in the app.
- `tell.py`: the small helper that reads and saves files for the browser version.
- `tools/parity.mjs`: checks that Tell's colors and counts match review.py exactly:
  `node tools/parity.mjs "test-book/The Falconer's Wife" "test-book/Review Patterns.md"`
- `tools/review_reference.py`: an untouched copy of review.py, used only by that check.
- `tools/purgatory-test.mjs`: checks for cutting passages out and putting them back, with made-up text (`node tools/purgatory-test.mjs`).
- `tools/threads-test.mjs`: checks for the Loose Threads list rules, with made-up text (`node tools/threads-test.mjs`).
- `tools/todo-test.mjs`: checks for the To Do list rules, with made-up text (`node tools/todo-test.mjs`).
- `tools/harvest-test.mjs`: checks for what "Update the Wiki" finds in a chapter, with made-up text.
- `tools/checklist-test.mjs` and `tools/notes-test.mjs`: checks for the 1st Draft checklist and the chapter notes, with made-up text.
- `tools/bookwords-test.mjs`: checks for the book's dictionary rules, with made-up text (`node tools/bookwords-test.mjs`).
- `tools/clash-test.mjs`: checks for when another app's version has lost your changes (`node tools/clash-test.mjs`). `tools/app-autosavetest.js` and `tools/app-quitautotest.js` check saving by itself in the app. The other checks run with it switched off, unless they call `tell.autosave(true)`.
- `tools/fixed-test.mjs`: checks for which defects count as fixed (`node tools/fixed-test.mjs`).
- `tools/defects-test.mjs`: checks for the Defects list rules, with made-up text (`node tools/defects-test.mjs`).
- `tools/bible-test.mjs`: checks for the wiki's rules, with made-up text (`node tools/bible-test.mjs`). `tools/app-bibletest.js` checks it in the app.
- `tools/breaks-test.mjs`: checks for the blank line between paragraphs, with made-up text (`node tools/breaks-test.mjs`).
- `tools/search-test.mjs`: checks for the search rules, with made-up text (`node tools/search-test.mjs`).
- `tools/chapters-test.mjs` and `tools/lists-test.mjs`: checks for the Index.md editing, renaming and word lists rules (`node tools/chapters-test.mjs`). The lists check confirms that Tell's copy of the lists colors every chapter exactly as Review Patterns.md did.
