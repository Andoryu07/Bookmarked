# Bookmarked

A personal, offline-first tracker for the books you read. It runs entirely in
the browser, stores everything on the device and can be installed on a phone
or computer as a Progressive Web App (PWA). No account, no server, no social
features.

## Features

- **Shelves** – want to read, reading, read and did not finish, plus favorites
  and the books you own (print, e-book or audiobook)
- **Search** by title, author or ISBN, with this week's trending books when the
  search box is empty. Books Open Library doesn't know can be added manually
- **Barcode scanner** – scan the ISBN on the back cover to find a book
  (in browsers with barcode detection, e.g. Chrome on Android)
- **Book pages** with the cover, description, first line, subjects, series and
  the Open Library readers' rating next to yours
- **Editions** – pick the edition you're actually reading (a translation, a
  paperback, an audiobook) from every edition on Open Library, filtered by
  language or searched by publisher, year or ISBN. The book takes that
  edition's title, cover, page count and ISBN and keeps the original title
  alongside; you can switch back any time
- **Your language** – books are shown in the language you read in (set
  automatically from the device, changeable in Settings): searching for
  "Harry Potter" in Czech finds *Harry Potter a kámen mudrců* with its Czech
  cover. Search, matching and sorting ignore accents, so "capek" finds Čapek
- **Ratings** on a 1–10 scale (decimals allowed, e.g. 8.5) and a review
- **Reading progress** – update the page (or percentage) you're on, see your
  pace and when you'll finish; currently-reading books sit at the top of the library
- **Reading diary** – each finished or abandoned read is logged with its start
  and finish dates, format, rating and a note; rereads are marked, past reads
  can be added, and a calendar shows pages read per day
- **Quotes** – save passages with their page number and a note, then search
  every quote you've saved
- **Tags** – your own labels (book club, gifts, summer 2026…) to filter the library
- **Authors** – photo, bio and every work on Open Library, with how many you've read
- **Subjects and genres** – your books on a subject plus popular, top rated,
  trending and new ones to explore
- **Suggestions** – "more by this author" and "you might also like" on every
  book, and suggestions on the To read tab based on the genres you rate highest
- **What to read next** – a random pick from your to-read list
- **Previews** – opening a book from search or a shelf doesn't add it; it's
  saved once you shelve, rate or favorite it
- **Quick actions** – hover a cover (computer) or press and hold it (phone) to
  mark it read, start it or add it to your to-read list
- **Stats** – pages read per day, month or year, books, authors, streaks, top
  genres and authors, formats and your rating distribution
- **Reading goal** – books per year, with whether you're ahead or behind schedule
- **Achievements** – 17 tiered badge categories (Bronze → Diamond) for books
  and pages read, doorstoppers, streaks, ratings, reviews, quotes, genres and
  more, plus one-off special badges
- **Goodreads import** – shelves, ratings, reviews, read dates and custom shelves
- **Backups** – automatic daily snapshots and backup files, export/import as JSON
- **Looks good everywhere** – phone layout with a tab bar; tablet and desktop
  layout with a side rail, two-column book pages and side panels
- **Themes** – system, dark, pure black (OLED) or light, plus 8 accent colours
- Works offline once loaded; covers are cached as you browse

## Where the data lives

Everything (shelves, ratings, reviews, progress, the diary, quotes) is stored
in the browser's IndexedDB on your device. Nothing is uploaded anywhere.

Book details come from [Open Library](https://openlibrary.org/developers/api),
a free and open catalogue run by the Internet Archive. It needs no API key and
is only contacted when you search, open a book that isn't in your library,
look at an author or subject page, or import from Goodreads.

GitHub only hosts the app's code. Your library never leaves the device, so a
GitHub outage can't affect it, and the installed app keeps working offline.

### Automatic backups

- **Daily snapshots** – once every 24 hours (and before any import, restore or
  "delete all") a full copy of the library is stored inside the app. The last
  14 days are kept and can be restored or saved as a file from Settings.
- **Daily backup file** – once every 24 hours the app either downloads a JSON
  backup automatically (desktop / Android) or shows a reminder banner you tap
  to save the file to Files, iCloud Drive or Google Drive (iPhone, where Safari
  doesn't allow silent downloads). Choose the mode in Settings → Backup.

Import a backup file to restore it or move to a new phone.

## Importing from Goodreads

1. On goodreads.com open **My Books → Import and export → Export Library** and
   download `goodreads_library_export.csv`
2. In the app: **Settings → Import from Goodreads**, choose the file
3. Check the summary and start the import

Imported: the exclusive shelf (read, currently reading, to read; a `dnf`,
`did-not-finish` or `abandoned` shelf becomes *did not finish*), your rating
(stars are doubled: ★★★★ → 8), review, private notes, the date read (as a diary
entry), read count (marks a reread), format, owned copies and your other
shelves as tags. Each book is matched on Open Library by ISBN, or by title and
author, for its cover, genres and author page; books that can't be matched keep
the Goodreads details. Importing the same file again only updates, so an
interrupted import can simply be restarted.

## Hosting on GitHub Pages

1. In the repository on GitHub open **Settings → Pages**
2. Under *Build and deployment* choose **Deploy from a branch**,
   branch **main**, folder **/ (root)**, and save
3. After a minute the app is live at `https://<username>.github.io/<repo>/`

There is no build step, the files in the repository are served as they are.
When you add or rename a file, add it to `APP_FILES` in `sw.js` and bump
`VERSION` so installed apps pick it up.

## Installing on your phone

- **iPhone (Safari):** open the site → Share button → **Add to Home Screen**
- **Android (Chrome):** open the site → ⋮ menu → **Install app** / **Add to Home screen**
- **Desktop (Chrome / Edge):** the install icon in the address bar

Installing matters on iPhone: Safari may clear data of websites that are not
visited for a while, but apps added to the Home Screen keep their storage.

Updates: after new code is pushed, the app picks it up in the background and
offers to reload.

## Running locally

Serve the folder with any static file server, for example:

```bash
python3 -m http.server 8000
```

and open <http://localhost:8000>. The barcode scanner needs a secure origin
(`localhost` or HTTPS).

## Project structure

```
index.html              app shell
manifest.webmanifest    PWA manifest
sw.js                   service worker (offline cache)
css/style.css           base styles and themes
css/motion.css          transitions and animations
css/responsive.css      tablet / desktop layout
js/app.js               hash router, achievement checks, daily backups
js/motion.js            page transitions and animation helpers
js/theme.js             theme and accent colour
js/db.js                IndexedDB storage + import/export
js/backup.js            automatic daily snapshots and backup files
js/api.js               Open Library lookups
js/books.js             creating and updating book records, shelves
js/genres.js            mapping Open Library subjects to genres
js/lang.js              the language you read in (editions, language names)
js/stats.js             reading statistics
js/goal.js              yearly reading goal
js/achievements.js      achievement badges and unlock tracking
js/goodreads.js         Goodreads CSV import
js/components/          covers, rating input, progress, diary, quotes, editions, shelves, scanner…
js/views/               library, search, book, author, subject, diary, to read,
                        quotes, stats, achievements, import, settings
fonts/                  Fraunces (self-hosted, SIL Open Font License)
```
