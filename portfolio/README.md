# Portfolio

A scroll-driven portfolio in a forest of real photographs. An eagle flies from branch to branch, and the text for each stop appears on the right when it lands. Static files, no build step, no libraries.

- `content.js`: your name, text, projects and links. This is the only file you need to edit.
- `scene.js`: the forest and the flight. The tables at the top choose the tree, background photo and light of each stop.
- `view` in `content.js`: `'side'` flies past the trees, `'ahead'` follows the eagle into the forest.
- `main.js`, `style.css`: page text, navigation, sound.
- `photos/`, `photos.html`: the photos and their credits (CC BY 2.0). Keep the credits link on the page, the licence requires it.

You can add or remove skills, experience and work entries freely. Trees are reused or dropped to match.

Run locally: `python3 -m http.server 8000` inside this folder, then open http://localhost:8000.
Opening `index.html` directly will not work, because browsers block modules on `file://`.

`fonts/` holds Figtree (SIL Open Font License).
