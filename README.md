# Bepsi — Tech & Design

A static personal site for GitHub Pages at https://bepsiii.github.io/.

The committed HTML, CSS, JavaScript, and images are ready to serve directly on GitHub Pages with no runtime server or GitHub Actions build required.

## Architecture & Key Files

- `index.html` — Homepage with lazy-loaded 60fps Three.js parametric wavefront and hardware hub.
- `resources.html` — Searchable, filterable hardware resource library (`resources1.html` redirects cleanly for legacy links).
- `setup.html` & `setup-explorer.js` — Interactive desk hotspot explorer, sticky section browser, audio category overview, and 3D workstation schematic.
- `reviews.html` & `*-review.html` — Hardware review directory and long-form reviews with reading progress, focus mode, text sizing, and photo lightbox (`reading-experience.js`).
- `header.html` & `footer.html` — Shared navigation and footer templates, pre-rendered directly into every HTML page via `scripts/build-static.ps1` for zero-CLS instant paint.
- `assets/site.min.css` — Unified, minified stylesheet compiled from `assets/utilities.css`, `style.css`, `refresh.css`, `site-refinement.css`, `polish.css`, `scenes.css`, `pages.css`, `setup-refinement.css`, `reading.css`, and `vzmore-review.css`.
- `main.js`, `enhancements.js`, `pages.js`, & `visual-polish.js` — Lean vanilla ES2022 controllers for theme switching, `Ctrl+K` search, unified scroll progress ring, mobile drawer focus trap, form validation, pointer spotlights, and scroll reveals.
- `home-scene.js` & `page-scenes.js` — Lazy-loaded Three.js 0.169.0 (`assets/vendor/three.module.min.js`) scenes that probe WebGL and `prefers-reduced-motion` before downloading Three.js, pause offscreen, and recover cleanly from context loss.
- `images/optimized/` — Responsive WebP and JPEG assets.

## Rebuilding Static Bundle & Partials

After editing `header.html`, `footer.html`, or any source CSS file, rebuild `assets/site.min.css` and re-inject shared partials across all pages:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-static.ps1
```

If Tailwind utility classes change (`assets/source.css` / HTML classes), run `npm run build` first when Node.js is installed, then run the static build script.
