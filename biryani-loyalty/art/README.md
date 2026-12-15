# Images: use your own biryani photos

The app's images are **placeholders drawn in code** (`art/scene.js`). They show the
composition, crop and colour each slot needs. For launch, replace them with real,
original photos of your own biryani. Don't use images taken from the internet.

## Swap in real photos (5 minutes)

1. Put your photos in `art/photos/` (JPEG or PNG, at least 2400 px wide for the cover).
2. Copy `art/photos.example.json` to `art/photos.json` and set each slot's `file`.
3. Set `focus` to where the dish's centre is in **your** photo, as fractions
   `[x, y]` from the top-left (`[0.5, 0.5]` = middle). The script crops around it, so
   the dish lands on the right in the covers, low in the phone crop, and so on.
   `zoom` above 1 crops tighter.
4. Run:

   ```bash
   python3 art/make-images.py
   ```

   It writes every size the app uses to `public/img/` (WebP, plus a JPEG fallback
   for the covers). It reports which slots used a photo and which kept the placeholder.

| Slot | Shape | Used on | Dish should sit |
|------|-------|---------|-----------------|
| `cover` | 16:9 | landing hero, join page (desktop) | right of centre, dark calm space left |
| `cover-mobile` | 3:4 | landing hero, join page (phones) | low in frame, space above for the title |
| `reward` | 3:1 | reward banners | right |
| `owner` | 5:1 | owner dashboard strip | far right |
| `offer-feast` | 3:2 | "Family Feast Sundays" card | centre |
| `offer-spices` | 3:2 | "Whole Spice Tuesday" card | centre |
| `offer-parcel` | 3:2 | "Leaf Parcel Club" card | centre |

Never put text, prices or logos into the image files. All text is HTML on top of them.

## Photo brief (for a photographer or an image-generation tool)

> Premium, cinematic 16:9 cover for a modern South Indian biryani restaurant loyalty app.
> An appetising dum biryani in a traditional copper handi, visible rice texture, subtle
> steam, warm amber restaurant lighting, tasteful whole spices and banana-leaf details.
> Charcoal, saffron, copper, cream and deep green palette. Dish toward the right; calm,
> darker negative space on the left for a headline and buttons. Photorealistic food
> photography, editorial art direction, rich but natural colour. No text, no logo,
> no watermark, no UI.

Offer cards: a top-down family feast on banana leaf with raita and salan; whole spices
with turmeric and chilli powder in small copper bowls; a biryani parcel wrapped in
banana leaf and tied with jute twine on kraft paper.

## Re-drawing the placeholders

```bash
node art/render.mjs        # draws art/out/*.png with headless Chromium
python3 art/make-images.py
```
