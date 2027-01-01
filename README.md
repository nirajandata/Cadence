# Cadence

A free, offline Read Aloud web reader and Chrome extension builder — similar to Edge's Read Aloud, without cloud TTS or API keys.

It bundles [mesm-tts](https://github.com/mesmertech/mesm-tts) (Heart v5.9 HQ & Turbo in pure WebAssembly, ~1 MB) and [pdf.js](https://mozilla.github.io/pdf.js/) so webpages and PDFs work locally, with built-in browser voices as a fallback.

## What it does

- **Offline neural speech** — runs `mesm-tts` directly in the browser and inside a Manifest V3 offscreen document (even on strict-CSP sites).
- **Context-aware pronunciation** — handles common English heteronyms like *lives* (verb vs. noun), *live*, *read*, *lead*, *wind*, *tear*, *minute*, and *resume*.
- **Click to read & live highlighting** — click any sentence or paragraph to jump there, with synced sentence and word highlighting (4 styles, 4 colors, 0.5×–3.0× speed).
- **Smart right-click** — one **Read aloud with Cadence** menu item: starts from your selected text if you highlighted something, or from the top of the page if you didn't.
- **PDF support** — reads real rendered PDF pages directly with highlights overlaid on the page (no plain-text copy), both in the web reader and in the extension's offline PDF viewer.

## Run locally

```bash
npm install
npm run dev
```

Build and run for production:

```bash
npm run build
npm start
```

Runs on `http://localhost:3000`.

## Install the Chrome extension

1. Open the app and click **Download .zip**.
2. Unzip it somewhere you won't move or delete.
3. Visit `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and select the extracted folder (the one with `manifest.json`).

## Shortcuts

| Context | Keys | Action |
| --- | --- | --- |
| Any tab (extension) | `Alt+Shift+R` | Start or pause reading |
| Web / PDF reader | `Space` | Play / pause |
| Web / PDF reader | `←` / `→` | Previous / next sentence |
| Web reader | `↑` / `↓` | Adjust speed |
| Web / PDF reader | `Esc` | Stop |

## Credits

Licensed under Apache-2.0. Built with [mesm-tts](https://github.com/mesmertech/mesm-tts) and [pdf.js](https://mozilla.github.io/pdf.js/).
