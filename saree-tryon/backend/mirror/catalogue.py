"""The saree list comes from a folder: every picture in it is a saree, and sarees.csv adds name, price and so on.

To add a saree, copy its photo into the folder. A csv row is optional.
"""

import csv
import re

from django.conf import settings

PICTURES = {".jpg", ".jpeg", ".png", ".webp"}
FIELDS = ("name", "category", "price", "colour", "fabric", "details")


def load():
    """Read the folder fresh each time, so new photos appear without a restart."""
    folder = settings.SAREES_DIR
    rows = {}
    table = folder / "sarees.csv"
    if table.is_file():
        with table.open(encoding="utf-8-sig", newline="") as f:  # -sig: Excel adds a BOM
            for row in csv.DictReader(f):
                rows[(row.get("photo") or "").strip()] = {k: (row.get(k) or "").strip() for k in FIELDS}
    pictures = {p.name: p for p in folder.glob("*") if p.suffix.lower() in PICTURES and p.is_file()}
    order = [name for name in rows if name in pictures] + sorted(set(pictures) - set(rows))
    sarees = []
    for name in order:
        info = rows.get(name) or dict.fromkeys(FIELDS, "")
        path = pictures[name]
        title = info["name"] or re.sub(r"[-_]+", " ", path.stem).strip().capitalize()
        price = re.sub(r"[^\d.]", "", info["price"])
        sarees.append({**info, "id": name, "name": title, "price": price, "path": path})
    return sarees


def find(saree_id):
    """Look up by exact match in the list, so a request can never name a file outside the folder."""
    return next((s for s in load() if s["id"] == saree_id), None)
