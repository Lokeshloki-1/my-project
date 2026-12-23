# Portfolio

A portfolio told as a train journey through South India. You stand at the open door; scrolling drives the train, and every section is a station with a yellow name board. Static files, no build step, no libraries.

- `content.js`: your name, text, projects and links. This is the only file you need to edit.
- `view.js`: the landscape outside. The table at the top lists one photo per station.
- `main.js`, `style.css`: stations, scrolling, route map, sound.
- `photos/`, `photos.html`: the photos and their credits (CC BY 2.0). Keep the credits link on the page, the licence requires it.

Run locally: `python3 -m http.server 8000` inside this folder, then open http://localhost:8000.
Opening `index.html` directly will not work, because browsers block modules on `file://`.

`fonts/` holds Hind Madurai (SIL Open Font License). `textures/concrete.webp` is original.
