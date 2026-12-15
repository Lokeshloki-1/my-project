"""Make every web image the app uses, in public/img.

Each image "slot" (cover, offer cards, banners) is filled from, in order:
  1. a real photo you put in art/photos/ and list in art/photos.json, or
  2. the placeholder drawn by art/scene.js (art/out/<master>.png, made by `node art/render.mjs`).

For a photo, the script crops it to the slot's shape around the dish's focal point,
so you never edit crops by hand. See art/README.md.

    python3 art/make-images.py
"""
import json
from pathlib import Path

from PIL import Image, ImageOps

HERE = Path(__file__).parent
OUT = HERE.parent / "public" / "img"
OUT.mkdir(parents=True, exist_ok=True)

# slot -> placeholder master, output stem, aspect (w/h), widths, JPEG fallback width,
# and where the dish should sit in the frame (0..1). Covers put the dish right of centre
# so the left side stays calm for the headline; the phone crop puts it low.
SLOTS = {
    "cover":        dict(master="cover",       stem="cover",         aspect=16 / 9, widths=[2400, 1600, 1200, 800], jpeg=1600, place=(0.70, 0.60)),
    "cover-mobile": dict(master="coverMobile", stem="cover-mobile",  aspect=3 / 4,  widths=[1200, 800, 600],        jpeg=800,  place=(0.60, 0.76)),
    "reward":       dict(master="reward",      stem="reward-banner", aspect=3 / 1,  widths=[2400, 1600, 800],       jpeg=None, place=(0.78, 0.60)),
    "owner":        dict(master="owner",       stem="owner-banner",  aspect=5 / 1,  widths=[2400, 1600, 800],       jpeg=None, place=(0.83, 0.62)),
    "offer-feast":  dict(master="offerFeast",  stem="offer-feast",   aspect=3 / 2,  widths=[1200, 800, 480],        jpeg=None, place=(0.50, 0.50)),
    "offer-spices": dict(master="offerSpices", stem="offer-spices",  aspect=3 / 2,  widths=[1200, 800, 480],        jpeg=None, place=(0.50, 0.55)),
    "offer-parcel": dict(master="offerParcel", stem="offer-parcel",  aspect=3 / 2,  widths=[1200, 800, 480],        jpeg=None, place=(0.50, 0.55)),
}


def crop_to(photo, aspect, focus, place, zoom):
    """Largest crop of `aspect` (divided by zoom) that puts `focus` as near `place` as the edges allow."""
    W, H = photo.size
    w = min(W, H * aspect) / zoom
    h = w / aspect
    fx, fy = focus[0] * W, focus[1] * H
    left = min(max(fx - place[0] * w, 0), W - w)
    top = min(max(fy - place[1] * h, 0), H - h)
    return photo.crop((round(left), round(top), round(left + w), round(top + h)))


def main():
    cfg_path = HERE / "photos.json"
    photos = json.loads(cfg_path.read_text()) if cfg_path.exists() else {}

    for slot, s in SLOTS.items():
        p = photos.get(slot)
        if p and (HERE / "photos" / p["file"]).exists():
            src = ImageOps.exif_transpose(Image.open(HERE / "photos" / p["file"])).convert("RGB")
            src = crop_to(src, s["aspect"], p.get("focus", [0.5, 0.5]), p.get("place", s["place"]), p.get("zoom", 1.0))
            origin = f"photo {p['file']}"
        else:
            src = Image.open(HERE / "out" / f"{s['master']}.png").convert("RGB")
            origin = "placeholder"
        for w in s["widths"]:
            im = src.resize((w, round(w / s["aspect"])), Image.LANCZOS)
            im.save(OUT / f"{s['stem']}-{w}.webp", "WEBP", quality=76, method=6)
            if w == s["jpeg"]:
                im.save(OUT / f"{s['stem']}-{w}.jpg", "JPEG", quality=80, optimize=True, progressive=True)
        if src.width < s["widths"][0]:
            print(f"  note: {slot} source is only {src.width}px wide; the largest size is upscaled")
        print(f"{slot:13} <- {origin}")


if __name__ == "__main__":
    main()
