# Saree website

A cinematic saree shop: a 3D monitor flies in, scrolling takes the camera inside it, and the sarees come out into the shop.
Plain HTML, CSS and JavaScript with GSAP. There is no build step.

**Run it:** `cd saree-website && python3 -m http.server 8080`, then open http://localhost:8080.
**Put it online:** upload this folder to any static host.

## Make it yours
Everything is in `js/catalogue.js`:
- `SHOP.name` is the shop name, `SHOP.whatsapp` is your number with country code (digits only).
- `SAREES` holds names, prices and descriptions. All of them are samples now.
- To use a real photo, put it in `img/` and add `photo: 'img/my-photo.jpg'` to that saree. It replaces the drawn cloth
  in the cards, the product window and the bag. For the rail and the curtains, replace `img/hang-<id>.webp`
  (620×900, transparent background) and `img/curtain-<id>.webp` (420×900).
- The woman on the landing page and behind the curtains is drawn. To use your own model, add `worn: 'img/my-model.webp'`
  to each saree (640×1420, transparent background, same pose in every picture).
- The landing page colours are the `HERO` list at the top of `js/main.js`.
- Loom colours, patterns and prices are at the top of `js/shop.js`.

After changing a saree's `weave` colours, run `node tools/make-pictures.mjs` (needs Playwright) to redraw its pictures.

## Files
`js/main.js` scroll story and motion · `js/silk.js` live silk shader · `js/shop.js` bag, product window, WhatsApp order.

Visitors who ask their device for reduced motion get a still version.
