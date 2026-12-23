# Portfolio

A portfolio told as a space flight. Scrolling flies from Earth orbit past the planets to a black hole; each stop holds one section. Static files, no build step.

- `content.js`: your name, text, projects and links. This is the only file you need to edit.
- `space.js`: planets, camera route, spacecraft, black hole. The `BODIES` table at the top sets each stop.
- `main.js`, `style.css`: page text, scrolling, navigation, sound.
- `maps/`, `credits.html`: the planet maps and their credits. Keep the credits link on the page, some licences require it.

Run locally: `python3 -m http.server 8000` inside this folder, then open http://localhost:8000.
Opening `index.html` directly will not work, because browsers block modules on `file://`.

Sharpness drops automatically on slow devices. Add `?hq` to the address to keep full quality.

`vendor/three.bundle.min.js` is three.js 0.188 with its bloom add-on (MIT). `fonts/` holds Archivo (SIL Open Font License).
