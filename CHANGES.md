# Changes from GUST

Based on the GUST commit in `vendor/gust/COMMIT`. Run `python3 tools/build.py --list` for every patch by name, or read them in `src/patches.py`.

## 1.0.0

### Security
- Sharing: names, colors, links, files and chat from other people are checked before use. A crafted color value could run script in the browser shell, sent by anyone on the public broker.
- Sharing: messages are encrypted end to end with AES-256-GCM. The key and the topic name both come from the room code through PBKDF2, so the broker sees neither. Codes went from 4 characters to 8.
- Bookmark names, internal error pages and log messages can no longer inject markup.
- Only the Discord frame can write Discord storage, and its account token is kept for the session instead of in plain storage or in preference backups. The client is now off by default.
- The updater only accepts a complete Industry build from this repository.

### Privacy
- Nothing is contacted at startup except the relay. Before: cdnjs, Google Fonts, jsDelivr, Google favicons, the AI provider, two IP lookup sites and an MQTT broker.
- Site icons load through the tunnel by default. GUST asked Google for them directly, which told Google every host you had open.
- Tracking tags are removed from addresses before the request. Global Privacy Control is sent.

### Fixed
- Reopened tabs get their back and forward history.
- Closing the last tab opens a new one instead of doing nothing.
- A closing tab no longer gets stuck if the strip redraws during its animation, and clicks on tabs are not lost to a redraw.
- `example.com:8080`, `localhost:3000` and IP addresses work without typing `http://`. `define: word` is a search, not a broken address.
- Brave stays selected as the search engine after a restart.
- Alt shortcuts work on Mac keyboards, and while a page has focus.
- Titles with an ampersand do not flash as `&amp;`.
- Muted tabs stay muted after a restart.
- The clock keeps running after being turned back on.
- Reloading on the Assistant settings page does not give an error.
- If the browser blocks or stalls the engine's worker, the engine moves to the main thread.
- One unreachable server does not reset the tunnel.
- The tour described limits that were no longer true.

### Added
Command search, pinned and sleeping tabs, side tabs, undo close, reader, per-site zoom and dark pages, pop-out video, read-later list, download history, notes, saved sessions, bangs, arithmetic, middle-click close, phone layout, less-motion setting, embedded icons and fonts, GUST preference import, automated tests.

### Different on purpose
- The Chrome and Opera layouts show Industry's name where GUST showed Google's and Opera's logos.
- `dist/` has three formats. GUST's other packages are not built here, including the ones that disguise the browser as a PDF, an image or a course module.
- The separate GUST Patcher tool is not included, because it only understands GUST's own file.
