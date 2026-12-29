# Thangam Gold frontend

Plain HTML, CSS and JavaScript. No build step: open `index.html`, or run `python3 -m http.server` in this folder.

- `i18n.js`: all text, in English and Tamil
- `app.js`: rate, products and schemes (top of the file), then the page logic. Each menu item is its own page, chosen by the address (`#shop`, `#buy`, `#schemes`, `#mygold`)
- `receipt.js`: draws the payment receipt and saves it as a PDF
- `styles.css`: colours for light and dark themes are the variables at the top

This is a demo. The gold rate is a fixed number (`RATE` in `app.js`), sign-in (name and mobile number, no OTP) and UPI payment are simulated,
and those details and purchases are kept only in the browser's `localStorage`.

The pictures in `images/` are 3D renders made by `tools/render_products.py`, not photos of real stock. To use
your own photos, save them as `images/<product id>.webp` (square), for example `images/p3.webp`.

`images/turn/<product id>.webp` holds the views used for drag to rotate: 5 per row, listed in `VIEWS` in `app.js`.
If you replace a product picture with a photo, remove that product from `VIEWS` or supply matching views.

`images/cover.webp` is the moving background and `images/spin.webp` holds the 16 frames of the falling coins.
The movement stops for visitors whose device asks for reduced motion.

Fonts (Fraunces, Inter, Noto Sans Tamil) are under the SIL Open Font License.
