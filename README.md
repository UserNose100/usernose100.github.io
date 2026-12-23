# INTERSTELLAR — Miras Akylbekov

Personal portfolio site. Static files, served by GitHub Pages; no build step is needed to host it.
- `index.html` (English) and `ru/index.html` (Russian) — content of all chapters; edit both when content changes
- was: `index.html` — content of all chapters
- `css/style.css` — design system and layout
- `js/main.js` — loader, menu, chapter tracking, reveals, counters, project dialogs, Kalkan demo
- `src/universe.js`, `src/entry.js` — the three.js universe (planets, stars, nebulae, camera per chapter)
- `assets/universe.min.js` — bundled universe. Rebuild after editing `src/`:
  `npm i three esbuild && npx esbuild src/entry.js --bundle --minify --format=iife --target=es2019 --outfile=assets/universe.min.js`

Without WebGL the page falls back to a static sky; with "reduce motion" turned on, animation stops.
