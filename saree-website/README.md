# Saree website

A cinematic saree shop: a full-screen model whose saree and room change with the colour, curtain windows that open under the pointer, a rail of swinging hangers and a loom.
Plain HTML, CSS and JavaScript with GSAP. There is no build step.

**Run it:** `cd saree-website && python3 -m http.server 8080`, then open http://localhost:8080.
**Put it online:** upload this folder to any static host.

## Make it yours
Everything is in `js/catalogue.js`:
- `SHOP.name` is the shop name, `SHOP.whatsapp` is your number with country code (digits only).
- `SAREES` holds names, prices and descriptions. All of them are samples now.
- Pictures for each saree are in `img/`: `cut-<id>.webp` (the model with the background removed, 1024×1536),
  `soft-<id>.webp` (the same, out of focus), `cloth-<id>.webp`, `sw-<id>.webp` and `piece-<id>-*.webp` (blouse,
  necklace, earrings, bangles). `AT` in the catalogue says where she wears each piece, and `PIECES` holds their prices.
- The layout follows the public build guide at github.com/alagappan567/aruvi-saree; the code, name and pictures are our own.
- All sarees appear as colour circles on the landing page.
- `img/bg-<id>.webp` is the background on the landing page: the flower and pallu panel cut from that saree's photo.
- Loom colours, patterns and prices are at the top of `js/shop.js`.

After changing the `weave` colours of the first saree in a colour group, run `node tools/make-pictures.mjs`
(needs Playwright) to redraw that curtain.

## Files
`js/main.js` hero, arches, rail, loom, menu · `js/look.js` Try the Look · `js/scenes.js` endless saree, arc of sarees, bridal lamps · `js/ribbon.js` the 3D strip of the endless saree · `js/temple.js` + `img/temple/` the temple intro at sunrise, dropping in three parts (uses `vendor/three.*`) · `img/garland.webp` the flower arch · `img/bride-<id>.webp` the pale bridal sarees (names in `js/catalogue.js`, `PALE`) · `js/silk.js` live silk shader · `js/shop.js` bag, product window, WhatsApp order.

Visitors who ask their device for reduced motion get a still version.
