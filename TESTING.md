# Bookmarked – manual test plan

A checklist for testing every feature by hand. Tick a box when the case passes;
when one fails, note it at the bottom of the file (see *Bug notes*).

**Legend:** 📱 phone · 🖥️ computer (window wider than 900 px) · 🌐 needs internet

## 0. Before you start

- [ ] Open the app in a **private / incognito window** (or delete all data in
      Settings) so you start with an empty library.
- [ ] Have a phone and a computer ready. Some cases differ between them.
- [ ] Optional: a Goodreads export (`goodreads_library_export.csv`) for section 15.
- [ ] Optional: a printed book with a barcode for the scanner (TC-2.8).
- [ ] Note the device language. Section 18 tests both Czech and English.

---

## 1. Look and layout

- [ ] **TC-1.1 Phone layout** 📱
  Open the app on a phone.
  *Expected:* a floating, rounded tab bar sits above the bottom edge with
  Library, Diary, Add, To read and Settings. The active tab has an orange pill
  behind it, and the pill slides when you switch tabs.
- [ ] **TC-1.2 Desktop layout** 🖥️
  Open the app on a computer.
  *Expected:* a rounded side rail floats on the left with the app icon at the
  top. Content is centred and nothing hides behind the rail.
- [ ] **TC-1.3 Typography**
  Look at page titles, section titles and card titles.
  *Expected:* titles use a serif font in normal case (not ALL CAPS). Buttons
  and chips are pill-shaped, and cards have rounded corners.
- [ ] **TC-1.4 Covers**
  Look at covers in the library grid.
  *Expected:* covers look like paperbacks: slightly rounded, with a darker
  spine on the left and a soft shadow. 🖥️ Hovering a cover lifts it a little.
- [ ] **TC-1.5 Top bar while scrolling**
  Scroll down any long page.
  *Expected:* the top bar stays put, and the content shows blurred through it.
- [ ] **TC-1.6 Resize**
  🖥️ Slowly shrink the browser window from wide to narrow.
  *Expected:* the side rail turns into the bottom tab bar at around 900 px.
  Nothing overlaps or is cut off.
- [ ] **TC-1.7 Landscape phone** 📱
  Rotate the phone to landscape.
  *Expected:* the bars get more compact, and everything stays usable.

## 2. Search and adding books 🌐

- [ ] **TC-2.1 Trending**
  Open **Add** with the search box empty.
  *Expected:* a "Trending this week" grid of covers loads.
- [ ] **TC-2.2 Search by title**
  Search `the hobbit`.
  *Expected:* results show a cover, title, author, year, pages and the number
  of editions.
- [ ] **TC-2.3 Search by author**
  Search `terry pratchett`.
  *Expected:* Pratchett's books are listed.
- [ ] **TC-2.4 Search by ISBN**
  Search `9780547928227`.
  *Expected:* The Hobbit is found.
- [ ] **TC-2.5 Preview is not saved**
  Open a search result, then go back to the Library.
  *Expected:* the book page shows "Not in your library yet…". The book does
  **not** appear in the library.
- [ ] **TC-2.6 Saving from a preview**
  On a preview, tap **To read**.
  *Expected:* the note disappears and the book is now in the library under To read.
- [ ] **TC-2.7 Quick buttons in results**
  In search results, tap the ✓ and the bookmark buttons on a row.
  *Expected:* ✓ opens the "mark as read" sheet. The bookmark adds the book to
  To read and shows a toast. Tapping the bookmark again removes it.
- [ ] **TC-2.8 Barcode scanner** 📱
  (Chrome on Android) Tap the camera button next to the search box and point
  it at a book's barcode.
  *Expected:* the camera asks for permission, then finds the ISBN and searches
  for it. The button is hidden in browsers without barcode support (e.g. iPhone).
- [ ] **TC-2.9 Add manually**
  Search something nonsensical, then tap **Add manually** and fill in a title,
  author, pages and ISBN.
  *Expected:* the book is created with a generated cover that shows its title
  and author.
- [ ] **TC-2.10 Offline search**
  Turn on airplane mode and search.
  *Expected:* a clear "You're offline" message instead of an error or crash.

## 3. Book page

- [ ] **TC-3.1 Header**
  Open a book.
  *Expected:* a large cover over a blurred backdrop, plus the title, a
  clickable author, year, pages and genre chips. There are two rings: Public
  (Open Library rating) and Yours.
- [ ] **TC-3.2 Shelf buttons**
  Tap **To read**, then **Reading**, then **Read**.
  *Expected:* each becomes highlighted. **Read** opens the finish sheet (see
  TC-5.1). Tapping the active button again offers ways out (remove, did not
  finish, etc.).
- [ ] **TC-3.3 Favorite**
  Tap **Favorite** twice.
  *Expected:* the heart fills, then empties.
- [ ] **TC-3.4 Rating**
  Drag the rating slider, tap a number under it, and type `8.5` into the box.
  *Expected:* the value, its label (Great, Good…) and the colour update. The
  "Yours" ring in the header updates. Rating an unshelved book marks it as read.
- [ ] **TC-3.5 Clear rating**
  Tap **Clear**.
  *Expected:* the rating is removed and the ring shows "–".
- [ ] **TC-3.6 You vs. public**
  With a rating set, look below the slider.
  *Expected:* "Open Library readers X/10" with how far above or below average you are.
- [ ] **TC-3.7 Review**
  Write a review, leave the page and come back.
  *Expected:* the review was saved.
- [ ] **TC-3.8 Description**
  Tap a long description.
  *Expected:* it expands. The first line of the book (if any) shows in italics
  above it.
- [ ] **TC-3.9 Details**
  Check the Details card.
  *Expected:* author, first published, pages ("typical edition"), series,
  publishers, editions, languages, ISBN and Open Library numbers.
- [ ] **TC-3.10 Subjects**
  Tap a subject chip.
  *Expected:* the subject page opens (section 12).
- [ ] **TC-3.11 Your copy**
  Choose Print / E-book / Audiobook and tick **I own this book**.
  *Expected:* the choice is saved, and the book appears under the **Owned**
  shelf in the library.
- [ ] **TC-3.12 Edit details**
  ⋮ menu → **Edit details**: change pages, series and cover URL, then save.
  *Expected:* the changes show. Return later (or after a refresh): your edits
  are **not** overwritten by Open Library data.
- [ ] **TC-3.13 Open on Open Library**
  ⋮ → **Open on Open Library**.
  *Expected:* the book's Open Library page opens in a new tab.
- [ ] **TC-3.14 Delete**
  ⋮ → **Delete from library** and confirm.
  *Expected:* the book disappears from the library, diary and stats.
- [ ] **TC-3.15 Suggestions** 🌐
  Scroll to the bottom of a book page.
  *Expected:* "More by this author" and "You might also like" shelves, with no
  duplicate translations.
- [ ] **TC-3.16 Desktop layout** 🖥️
  *Expected:* two columns. The left one has the shelf buttons, description and
  details; the right one has the rating, review, diary, quotes and your copy.

## 4. Reading progress

- [ ] **TC-4.1 Start reading**
  Mark a book with a page count as **Reading**.
  *Expected:* a progress card appears on the book page, and the book shows
  under "Currently reading" at the top of the library.
- [ ] **TC-4.2 Update by page**
  Tap **Update progress**, then use the − / + buttons, the slider, +10 / +25
  and typing a page number. Save.
  *Expected:* the percentage, the bar on the cover tile and the card update.
  The page can't exceed the page count.
- [ ] **TC-4.3 Update by percent**
  Switch the sheet to **Percent** and save 40 %.
  *Expected:* the progress shows 40 %.
- [ ] **TC-4.4 Date and minutes**
  Log an update with an earlier date and 30 minutes.
  *Expected:* it appears in the session list with the date. Stats count the
  minutes as reading time.
- [ ] **TC-4.5 Pace**
  After two or more updates on different days, check the progress card.
  *Expected:* it shows your pace and an estimated finish.
- [ ] **TC-4.6 Quick progress from the library**
  Tap the **+** on a "Currently reading" card.
  *Expected:* the update sheet opens directly.
- [ ] **TC-4.7 I finished it**
  In the update sheet, tap **I finished it**.
  *Expected:* the finish sheet opens (TC-5.1).

## 5. Diary

- [ ] **TC-5.1 Finish a book**
  Mark a book as read. In the sheet, set start and finish dates, a rating,
  the format and a note, then save.
  *Expected:* a diary entry is created, the book moves to Read, and a toast confirms.
- [ ] **TC-5.2 Did not finish**
  On a Reading book: tap Reading → **Stop reading (did not finish)**.
  *Expected:* the book moves to Did not finish. The diary shows the entry
  with a DNF tag and a flag icon.
- [ ] **TC-5.3 Reread**
  On a Read book: tap Read → **Read it again**, then finish it again.
  *Expected:* the second diary entry is marked as a reread.
- [ ] **TC-5.4 Add a past read**
  On a book page, in the diary section, add a past read with an old date.
  *Expected:* it appears in the right month and year in the Diary.
- [ ] **TC-5.5 Diary page**
  Open **Diary**.
  *Expected:* totals at the top, the activity calendar, and then entries
  grouped by month with the day, cover, rating stars and how many days it took.
- [ ] **TC-5.6 Filters**
  Try the All / Finished / Rereads chips and the year selector.
  *Expected:* the list filters correctly. A month with only DNF entries shows
  no "0 books" badge.
- [ ] **TC-5.7 Calendar**
  Look at the "Reading · last 12 months" calendar.
  *Expected:* days with pages read are coloured by amount, and finish days
  have a dot.
- [ ] **TC-5.8 Edit and delete an entry**
  Tap a diary entry, change the rating, save. Then delete it.
  *Expected:* both work, and the diary and stats update.
- [ ] **TC-5.9 Side panel** 🖥️
  *Expected:* on a wide screen the Diary shows "Highest rated" and "On this day" panels.

## 6. Quotes

- [ ] **TC-6.1 Add a quote**
  On a book page, add a quote with a page number and a note.
  *Expected:* it shows in the Quotes card with a large quotation mark.
- [ ] **TC-6.2 Edit and delete**
  Tap the quote, edit it, then delete it.
  *Expected:* both work.
- [ ] **TC-6.3 All quotes**
  Open Library → **Quotes**.
  *Expected:* all quotes from all books, newest first. Each links to its book.
- [ ] **TC-6.4 Search quotes**
  Search by a word from the quote, the note, the book title or the author.
  Also try it without accents (e.g. `capek`).
  *Expected:* matching quotes are shown.

## 7. Tags

- [ ] **TC-7.1 Add tags**
  On a book's **Your copy** card, add `book club` and `gift`.
  *Expected:* they appear as `#book-club` and `#gift`. Existing tags are suggested.
- [ ] **TC-7.2 Remove a tag**
  Tap the × on a tag.
  *Expected:* it's removed.
- [ ] **TC-7.3 Filter by tag**
  Library → **Filters** → Tags.
  *Expected:* only books with all the selected tags are shown.
- [ ] **TC-7.4 Search by tag**
  Type `#gift` in the library search.
  *Expected:* tagged books are shown.

## 8. Library

- [ ] **TC-8.1 Shelves**
  Switch between All, Reading, Read, To read, Did not finish, Favorites and Owned.
  *Expected:* the right books and counts on each.
- [ ] **TC-8.2 Search**
  Filter by part of a title, an author, or a word without accents.
  *Expected:* matches are found (e.g. `valka` → *Válka s mloky*).
- [ ] **TC-8.3 Sorting**
  Try each sort (recently updated, date added, date finished, your rating,
  public rating, you vs. public, title, author, year, length, times read,
  progress) and the ↑/↓ button.
  *Expected:* the order is correct. Books without a value go last.
- [ ] **TC-8.4 Czech alphabetical order**
  On a Czech device, sort by Title with books starting with C, Č, H and Ch.
  *Expected:* C … Č … H … Ch.
- [ ] **TC-8.5 Advanced filters**
  Open **Filters** and combine genre, decade, your rating, public rating,
  length, format and extras (has review, has quotes, read more than once…).
  *Expected:* the button counts matching books. Active filters show as
  removable chips, and **Clear all** resets them.
- [ ] **TC-8.6 Filters persist**
  Set a filter, open a book, go back.
  *Expected:* the filter is still applied.
- [ ] **TC-8.7 Quick actions on covers**
  📱 Press and hold a cover. 🖥️ Hover a cover or right-click it.
  *Expected:* the menu offers start reading, mark as read, want to read,
  favorite and open.
- [ ] **TC-8.8 Side panel** 🖥️
  *Expected:* the reading goal, this month's pages, "Up next" covers and links
  to Stats, Quotes and Badges. 📱 The links appear as a strip under the grid.
- [ ] **TC-8.9 Empty state**
  With an empty library:
  *Expected:* a friendly message with a button to add books.

## 9. To read

- [ ] **TC-9.1 List**
  Open **To read**.
  *Expected:* the number of books and the approximate total pages.
- [ ] **TC-9.2 Filters and sorts**
  Try All / On my shelf / Short reads / Doorstoppers / In a series, and each
  sort (newest, oldest, title, author, shortest, longest, best rated).
  *Expected:* correct results.
- [ ] **TC-9.3 What to read next**
  Tap the shuffle icon in the top bar.
  *Expected:* a random pick from your list. "Another" picks again, and you
  can start reading it directly.
- [ ] **TC-9.4 Suggestions** 🌐
  Rate a few books 8+ (or favorite them).
  *Expected:* "Suggested for you" shows well-rated books in those genres that
  you don't have yet.

## 10. Stats

- [ ] **TC-10.1 Periods**
  Library → **Stats**. Switch Month / Year / All time and use the arrows.
  *Expected:* the numbers and chart change with the period.
- [ ] **TC-10.2 Pages read**
  *Expected:* the total splits into "progress updates" and "at finish". The
  reading time shows if minutes were logged.
- [ ] **TC-10.3 Chart**
  Tap or hover the bars.
  *Expected:* a tooltip with the exact values.
- [ ] **TC-10.4 Other cards**
  *Expected:* streaks (current and longest), top genres, top authors (tap one
  → author page), top books, formats and the rating distribution.

## 11. Reading goal

- [ ] **TC-11.1 Set a goal**
  Stats (or the library side panel) → **Set a goal** → choose 24.
  *Expected:* a progress bar, "X of 24", and whether you're ahead or behind
  schedule.
- [ ] **TC-11.2 Reach the goal**
  Set a goal equal to the books already read this year.
  *Expected:* the bar turns green with a "goal reached" message.

## 12. Authors and subjects 🌐

- [ ] **TC-12.1 Author page**
  Tap an author's name on a book page.
  *Expected:* photo, bio, life dates, links, a ring showing how many of their
  works you've read, and their works without duplicate translations.
- [ ] **TC-12.2 Author filters**
  Filter the works (read / not read) and sort them.
  *Expected:* it works.
- [ ] **TC-12.3 Genre page**
  Tap a genre chip in a book header.
  *Expected:* your books in that genre, then Popular / Top rated / Trending /
  New lists with **Load more**.
- [ ] **TC-12.4 Subject page**
  Tap a subject chip.
  *Expected:* the same layout for that subject.

## 13. Achievements

- [ ] **TC-13.1 Badges page**
  Library → **Badges**.
  *Expected:* 17 categories with Bronze → Diamond tiers, progress bars and
  one-off special badges. Locked ones show a padlock.
- [ ] **TC-13.2 Unlock**
  Finish your first book.
  *Expected:* an "Achievement unlocked" pop-up slides in at the top.

## 14. Settings and appearance

- [ ] **TC-14.1 Themes**
  Switch System / Dark / Black / Light.
  *Expected:* the theme changes immediately and is remembered after a reload.
  Light uses warm paper colours.
- [ ] **TC-14.2 Accent colours**
  Pick each accent colour.
  *Expected:* buttons, active chips, tab pill and progress bars change colour.
- [ ] **TC-14.3 Reading totals**
  *Expected:* the "Your reading" card counts books read, reading, want to read,
  progress updates, diary entries and your average rating.

## 15. Goodreads import 🌐

- [ ] **TC-15.1 Wrong file**
  Settings → **Import from Goodreads** → choose some other CSV.
  *Expected:* a clear message that it isn't a Goodreads export.
- [ ] **TC-15.2 Summary**
  Choose the real export.
  *Expected:* the counts of read / reading / to read / DNF, ratings, reviews and read dates.
- [ ] **TC-15.3 Import**
  Import with **Match books on Open Library** ticked.
  *Expected:* a progress bar, then the counts added / updated / diary entries.
  Ratings are doubled (★★★★ → 8) and custom shelves become tags.
- [ ] **TC-15.4 Stop and resume**
  Start an import, tap **Stop**, then import the same file again.
  *Expected:* nothing is duplicated, and the remaining books are added.
- [ ] **TC-15.5 Czech books**
  If the export contains Czech books with ISBNs:
  *Expected:* they keep their Czech title (the ISBN's edition), with the
  original title in the details.

## 16. Backups and data

- [ ] **TC-16.1 Export**
  Settings → **Export**.
  *Expected:* a `bookmarked-backup-YYYY-MM-DD.json` file downloads.
- [ ] **TC-16.2 Import a backup**
  Delete all data, then **Import** the file.
  *Expected:* everything is back: books, diary, progress, quotes, tags,
  editions and the reading goal.
- [ ] **TC-16.3 Snapshots**
  Under **Automatic snapshots** tap **Now**, change something, then restore
  that snapshot.
  *Expected:* the earlier state is back. A "Before restore" snapshot was
  created automatically.
- [ ] **TC-16.4 Daily backup file**
  Change the **Daily backup file** option.
  *Expected:* on computers and Android it downloads once a day. On iPhone a
  reminder banner offers to save the file.
- [ ] **TC-16.5 Delete everything**
  **Danger zone** → delete all and confirm.
  *Expected:* the library is empty. A "Before delete all" snapshot can bring
  it back.

## 17. Offline and install

- [ ] **TC-17.1 Install** 📱
  iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app**.
  *Expected:* the app opens full screen with its own icon.
- [ ] **TC-17.2 Works offline**
  Open the app once online, then turn on airplane mode and reopen it.
  *Expected:* the app loads, your library, diary and stats work, and covers
  you've seen before still show.
- [ ] **TC-17.3 Update banner**
  After new code is pushed to GitHub, open the installed app.
  *Expected:* a banner offers to reload to the new version.

## 18. Czech books and editions 🌐

Run these once with the language set to **Čeština** and once set to
**English** (Settings → **Books → Language you read in**).

- [ ] **TC-18.1 Automatic language**
  Leave the setting on *Automatic*.
  *Expected:* it names your device's language (e.g. "Automatic — Čeština").
- [ ] **TC-18.2 Czech search results**
  Set Čeština and search `harry potter`.
  *Expected:* *Harry Potter a kámen mudrců* with its Czech cover. The English
  title shows in italics underneath.
- [ ] **TC-18.3 English keeps originals**
  Set English and search again.
  *Expected:* *Harry Potter and the Philosopher's Stone* with its original cover.
- [ ] **TC-18.4 Czech authors and titles**
  Search `čapek`, `capek`, `válka s mloky`, `mornštajnová` and `hana`.
  *Expected:* Czech books are found with or without accents, and names and
  titles display with correct diacritics (č, ř, š, ž, ě, ů).
- [ ] **TC-18.5 Saving keeps both titles**
  Save the Czech Harry Potter to To read and open it.
  *Expected:* the Czech title in the header. Details show **Original title:**
  Harry Potter and the Philosopher's Stone.
- [ ] **TC-18.6 Edition card**
  On a saved English book (e.g. The Hobbit), find the **Edition** card.
  *Expected:* "Choose your edition" and the number of editions.
- [ ] **TC-18.7 Editions list**
  Tap **Choose your edition**.
  *Expected:* a sheet with language chips. With Čeština the Czech chip is
  first and pre-selected. Each edition shows cover, title, language,
  publisher, year, pages, format and ISBN.
- [ ] **TC-18.8 Filter and search editions**
  Tap **All**, another language, then search a publisher or a year.
  *Expected:* the list filters. "Show more" appears for long lists.
- [ ] **TC-18.9 Pick an edition**
  Choose a Czech edition (e.g. *Hobit*, Argo 2012).
  *Expected:*
  - The book's title becomes *Hobit* everywhere: header, library, diary, stats.
  - The card shows "Your edition" with its details.
  - Its page count is used if it has one.
  - With no cover on Open Library, a generated cover shows the Czech title.
- [ ] **TC-18.10 Format from the edition**
  Pick an edition marked Audio CD or Kindle.
  *Expected:* **Your copy** switches to Audiobook or E-book.
- [ ] **TC-18.11 Nothing else changes**
  After picking an edition:
  *Expected:* your rating, review, diary entries, progress and quotes are untouched.
- [ ] **TC-18.12 Back to the original**
  Tap **Use original**.
  *Expected:* the original title, cover, pages and ISBN return.
- [ ] **TC-18.13 Edition on a preview**
  On a book that isn't in your library, pick an edition.
  *Expected:* the page changes, but the book is **not** added to the library
  until you shelve it.
- [ ] **TC-18.14 Edition survives refresh and backup**
  Pick an edition, export a backup, delete all, import it.
  *Expected:* the book still shows the chosen edition.
- [ ] **TC-18.15 Scanned Czech ISBN** 📱
  Scan (or search) `9788000007885`.
  *Expected:* *Harry Potter a kámen mudrců* (Albatros), whatever the language setting.

---

## Bug notes

For each failure, write down:

| Test case | Device / browser | What happened | What you expected | Screenshot? |
|-----------|------------------|---------------|-------------------|-------------|
|           |                  |               |                   |             |
