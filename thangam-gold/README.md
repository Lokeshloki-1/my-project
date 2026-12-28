# Thangam Gold frontend

Plain HTML, CSS and JavaScript. No build step: open `index.html`, or run `python3 -m http.server` in this folder.

- `i18n.js`: all text, in English and Tamil
- `app.js`: rate, products and schemes (top of the file), then the page logic
- `styles.css`: colours for light and dark themes are the variables at the top

This is a demo. The gold rate is a fixed number (`RATE` in `app.js`), sign-in and UPI payment are simulated,
and purchases are kept only in the browser's `localStorage`.

Fonts (Fraunces, Inter, Noto Sans Tamil) are under the SIL Open Font License.
