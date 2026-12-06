# Highlight Saver

<img src="icons/icon128.png" width="64" align="right" alt="Highlight Saver icon">

A Chrome extension that lets you highlight text on any web page, saves it together with the page link, and lets you browse, search and export everything you've saved.

![Highlight Saver showing a saved highlight on a Wikipedia page and in the popup](docs/screenshot.png)

## Features

- **Save highlights three ways:** select text and click the floating **Save highlight** button, right-click → **Save highlight**, or press **Alt+Shift+H**.
- **Highlights stay on the page:** saved text is painted yellow and re-painted when you come back.
- **Popup library:** view highlights for the current page or all pages, grouped by site, with search.
- **Jump back:** click a highlight to open the page scrolled straight to that text.
- **Delete:** remove a highlight and the yellow disappears from the page instantly.
- **Export:** download all highlights as a Markdown file with links.
- **Private:** everything is stored locally in your browser (`chrome.storage.local`). Nothing is sent anywhere.

## Install

The extension is not on the Chrome Web Store; load it directly:

1. Download this repository (**Code → Download ZIP** and unzip it, or `git clone`).
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder (the one containing `manifest.json`).
5. Pin **Highlight Saver** from the puzzle-piece menu.

Pages that were already open need a refresh before the extension works on them.

## Project structure

| File | Purpose |
|---|---|
| `manifest.json` | Extension config (Manifest V3): permissions, scripts, shortcut |
| `content.js` / `content.css` | Runs in web pages: save button, painting and restoring highlights |
| `background.js` | Service worker: right-click menu and keyboard shortcut |
| `popup.html` / `popup.css` / `popup.js` | The toolbar popup: list, search, delete, export |
| `icons/` | Extension icons |

## Development

Edit the files, then click the reload icon on the extension's card in `chrome://extensions` and refresh the page you're testing.

## Known limitations

- Highlights live in your Chrome profile only; uninstalling the extension deletes them, so export first.
- On pages that rebuild their content dynamically (e.g. Gmail, social feeds), highlights may not re-paint, though they stay saved in the popup.
- Chrome doesn't allow extensions on `chrome://` pages or the Chrome Web Store.

## License

[MIT](LICENSE)
