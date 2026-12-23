# INTERSTELLAR — Miras Akylbekov

Personal portfolio site. Static files, served by GitHub Pages; no build step is needed to host it.
- `index.html` — content of all chapters, in English
- `src/index.ru.html` — the same page in Russian, used only to build `js/i18n-ru.js`. Keep its structure identical to `index.html`; change only text. After editing either file run `python3 tools/build_i18n.py`
- `js/i18n.js` — EN/RU switch on the same page (choice saved in localStorage, `?lang=ru` also works)
- `ru/index.html` — redirect from the old /ru/ address to the main page in Russian
- `css/style.css` — design system and layout
- `js/main.js` — loader, menu, chapter tracking, reveals, counters, project dialogs, Kalkan demo
- `src/universe.js`, `src/entry.js` — the three.js universe (planets, stars, nebulae, camera per chapter)
- `assets/universe.min.js` — bundled universe. Rebuild after editing `src/`:
  `npm i three esbuild && npx esbuild src/entry.js --bundle --minify --format=iife --target=es2019 --outfile=assets/universe.min.js`

Without WebGL the page falls back to a static sky; with "reduce motion" turned on, animation stops.
- `CNAME` — custom domain (mirastellar.pro) for GitHub Pages; do not delete
