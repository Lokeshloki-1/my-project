# Saree website

A cinematic saree shop: a full-screen model whose saree and room change with the colour, curtain windows that open under the pointer, a rail of swinging hangers and a loom.
Plain HTML, CSS and JavaScript with GSAP. There is no build step.

**Run it:** `cd saree-website && python3 -m http.server 8080`, then open http://localhost:8080.
**Put it online:** upload this folder to any static host.

## Make it yours
Everything is in `js/catalogue.js`:
- `SHOP.name` is the shop name, `SHOP.whatsapp` is your number with country code (digits only).
- `SAREES` holds names, prices and descriptions. All of them are samples now.
- Every saree has three pictures in `img/`: `photo-<id>.webp` (the model wearing it, 1024×1536, full body),
  `cloth-<id>.webp` (a close crop of the cloth) and `sw-<id>.webp` (the small colour circle). `wall` in the catalogue
  is the colour behind her in that photo.
- All sarees appear as colour circles on the landing page. The four in "Fresh off the loom" are the `NEW` list at the
  top of `js/main.js`.
- Loom colours, patterns and prices are at the top of `js/shop.js`.

After changing the `weave` colours of the first saree in a colour group, run `node tools/make-pictures.mjs`
(needs Playwright) to redraw that curtain.

## Files
`js/main.js` scroll story and motion · `js/silk.js` live silk shader · `js/shop.js` bag, product window, WhatsApp order.

Visitors who ask their device for reduced motion get a still version.
