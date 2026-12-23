# Miras Akylbekov — portfolio

Static site, hosted on GitHub Pages. No build step is needed to serve it.

- `index.html`, `style.css`, `script.js` — the page
- `src/scene.js` — the interactive 3D globe (three.js)
- `assets/scene.min.js` — bundled scene, rebuild after editing `src/scene.js`:
  `npx esbuild src/scene.js --bundle --minify --format=iife --target=es2019 --outfile=assets/scene.min.js` (needs `npm i three esbuild`)
