# Text Ribbon

[![License: MIT](https://img.shields.io/badge/license-MIT-754199)](LICENSE)
[![Built with Vite](https://img.shields.io/badge/built_with-Vite-646cff)](https://vite.dev/)

Read PDF and TXT files in a scrolling ribbon so you can keep your eyes in one place. Set your pace and follow the highlighted passage in the full document.

**[Open Text Ribbon in your browser](https://text-ribbon-hrkr.vercel.app/)**

## Read a document

1. Choose **Open TXT or PDF**, or drop a file onto the page. For a PDF, use one with selectable text. Scanned pages need OCR first.
2. Press **Play**. Each document starts at **125 words per minute**. Adjust the speed slider or enter how many minutes you want to spend reading.
3. Enable **Dynamic speed** to slow down at punctuation, paragraph breaks, and numbers. The ribbon speeds up between them to meet your target time.

Use **Space** to play or pause, **←** and **→** to skip a passage, or drag the timeline to jump to a point in the document. The highlighted text follows as you seek.

Files are read in your browser. Text extraction for PDFs runs locally using [PDF.js](https://mozilla.github.io/pdf.js/). The footer lets you switch between English and Ukrainian and remembers your choice on this device.

## Run locally

Use Node.js 22.12 or later and npm.

```sh
git clone https://github.com/hrykr/text-ribbon.git
cd text-ribbon
npm install
npm run dev
```

Open the local URL printed by Vite. To try the production build locally, run:

```sh
npm run build
npm run preview
```

The build writes the static site to `dist/`. On Vercel, use the **Vite** preset, `npm run build` as the build command, and `dist` as the output directory.

## Contribute

Bug reports and pull requests are welcome. When [reporting a bug](https://github.com/hrykr/text-ribbon/issues), include your browser, the file type, and the steps that reproduce the issue. For interface changes, update both languages in `src/i18n.js`.

## License

Text Ribbon is available under the [MIT License](LICENSE).
