<div align="center">

# Industry

A whole web browser in one HTML file. Black, gray, yellow.

![Industry's new tab page](docs/images/new-tab.png)

</div>

Industry is built on [GUST](https://github.com/nautilus-os/GUST) by Nautilus Labs. It keeps GUST's engine and features, with its own look, its own motion, a long list of fixes, and the things GUST was missing.

## Start

1. Download [`index.html`](index.html).
2. Open it in Chrome, Edge or another current browser.

There is nothing to install and no server to run. To put it online, upload that one file to any static host, or turn on GitHub Pages for this repository.

Pages load through a [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) relay. A public one is set up for you. You can choose another, or run your own, in Settings > Connection.

## What Industry adds

| | |
|---|---|
| **Commands** | `Ctrl K` searches open tabs, bookmarks, history, settings and every command |
| **Tabs** | Pin, put to sleep, close others, undo a close, `Alt 1` to `Alt 9`, and a side rail you can drag to reorder |
| **Sleeping tabs** | Idle tabs give their memory back. Pinned tabs, tabs playing sound and tabs with unsaved typing stay awake |
| **Page tools** | A clean reader that can read aloud, zoom and dark mode remembered per site, pop-out video |
| **Toolbox** | Read-later list, download history, notes, saved sets of tabs |
| **Address bar** | Bangs (`!w`, `!yt`, `!gh`, `!mdn` and more) and arithmetic |
| **Privacy** | Removes tracking tags from links and sends Global Privacy Control |
| **Phones** | A layout that fits small screens |
| **Access** | Keyboard focus you can see, labels on every control, and a less-motion setting |

Everything GUST has is still here: ad blocking, extensions, the assistant, the inspector and code injector, the password vault, file viewers, watch parties, skins, and the rest.

<table><tr>
<td><img src="docs/images/commands.png" alt="Command search"></td>
<td><img src="docs/images/side-tabs.png" alt="Tabs on the side, with the toolbox open"></td>
</tr><tr>
<td><img src="docs/images/reader.png" alt="Reader"></td>
<td align="center"><img src="docs/images/phone.png" alt="Phone layout" width="240"></td>
</tr></table>

## What Industry fixes

The full list is in [CHANGES.md](CHANGES.md). The ones that matter most:

- **Strangers could run code in your browser.** GUST's sharing feature put text from a public message broker straight into the page. Bookmark names and error pages had the same hole.
- **Sharing was readable by anyone.** Rooms are now end-to-end encrypted with a key made from an 8-character code.
- **It phoned out on every launch.** GUST looked up your IP address on two sites, joined a public broker, contacted the AI provider, and loaded icons and fonts from three CDNs. Industry contacts your relay and nothing else until you ask it to.
- **Icons disappeared when a CDN was blocked.** They are inside the file now.
- **One dead server reset the whole connection,** interrupting every other tab.

## Limits

- It is a proxy, not a sandbox for your secrets. When Industry is served from a website, proxied pages share its origin, so a hostile page could reach Industry's own storage. Opening the file directly is safer. Use your normal browser for banking and important accounts.
- The relay sees which hosts you connect to, though not the contents of HTTPS pages. Run your own if that matters to you.
- Voice and video calls, service workers and some very heavy web apps do not fully work. This comes from the engine.
- The built-in Discord client asks for your account token, which breaks Discord's rules and can get an account closed. It is off unless you turn it on.
- Automated tests run in Chromium only.

Follow the rules of the network you are on.

## Work on it

```bash
python3 tools/build.py      # src/ + vendor/gust -> index.html
python3 tools/formats.py    # index.html -> dist/ (compact HTML, SVG, XHTML)
npm install && npx playwright install chromium && npm test
```

`index.html` is generated, so edit `src/` instead:

| Path | What it is |
|---|---|
| `src/theme.css` | The look |
| `src/industry.js` | Industry's features |
| `src/frame.js` | The part that runs inside web pages |
| `src/patches.py` | Every change to GUST's own code, each one named |
| `vendor/gust/` | The exact GUST version this is built from |

To take a newer GUST, replace `vendor/gust/index.html` and build. If GUST changed something Industry patches, the build stops and names the patch.

The files in `dist/` hold the same browser in other containers. The compact one is less than half the size. From a local file, the SVG and XHTML versions cannot save settings.

## License

[GNU AGPL v3.0](LICENSE), the same as GUST. If you change Industry and let other people use it, share your source too. Credits are in Settings > About and in [NOTICE](NOTICE).
