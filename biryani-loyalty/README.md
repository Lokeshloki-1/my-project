# The Dum Club: Saffron & Leaf biryani loyalty (front end)

A distinctive brand front end for a South Indian biryani loyalty programme.
It is not a SaaS template: charcoal, warm cream, turmeric saffron, copper and a
restrained banana-leaf green. The headlines are Fraunces (editorial serif) and the body
text is Manrope. Both fonts are self-hosted.

| Route | Screen |
|-------|--------|
| `/` | Landing: full-bleed cover hero, how it works, offer cards, reward banner, rewards ladder |
| `/join` | Sign-up form over the cover image |
| `/rewards` | Member view: parcel-label points card, rice-grain progress meter, redeem, activity |
| `/owner` | Owner dashboard: compact food banner, KPIs, record purchase, customers, redemptions |

```bash
npm install
npm run dev        # http://localhost:5174
npm run build
```

Data is demo data in `src/store.jsx`. Replace it with API calls when the backend
is ready. The brand name, points rules, rewards, tiers and offers are all in `src/brand.js`.

## Design notes

- **Contrast**: body text on cream is 14:1, secondary text 7:1, cream on charcoal 15:1.
  Primary buttons use charcoal on saffron.
- **Cover images**: a translucent charcoal gradient sits between the photo and the text
  (left-to-right on desktop, top-to-bottom on phones). Phones get their own 3:4 crop,
  so the dish stays visible under the title.
- **Motifs**: rice-grain dividers and progress meter, star anise, cardamom and handi line
  icons, a banana-leaf band above the footer, a scalloped parcel seal and a tear line on
  the points card.
- **Performance**: responsive `srcset` WebP images (the hero is about 57 KB at 1600 px), a
  preloaded hero, lazy-loaded cards and banners, and no hotlinked images.

## Images

The images are placeholders drawn in code. To use real photos of your own food,
see [`art/README.md`](art/README.md). One command crops and sizes them into every slot.
