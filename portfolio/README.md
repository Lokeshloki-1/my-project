# Portfolio

Scroll-driven 3D portfolio. Static files, no build step.

- `content.js`: your name, text, projects and links. This is the only file you need to edit.
- `scene.js`: the 3D world, camera path and lighting moods. `characters.js`: the elephant and the person. `sculpt.js`: turns smooth shapes into meshes.
- `main.js`, `style.css`: page text, navigation, theme, sound.

Run locally: `python3 -m http.server 8000` inside this folder, then open http://localhost:8000.
Opening `index.html` directly will not work, because browsers block modules on `file://`.

Quality drops automatically on slow devices. Add `?hq` to the address to keep it at full quality.

`vendor/three.bundle.min.js` is three.js 0.188 plus its Reflector, bloom, text and environment add-ons, bundled with esbuild (MIT licence).
`fonts/` holds Figtree (SIL Open Font License); `figtree-black.json` is its Black weight as outlines for the 3D letters (capitals, digits and punctuation, Latin only).
