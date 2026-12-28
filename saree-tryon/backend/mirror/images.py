"""Check an uploaded picture and re-encode it.

Re-encoding drops EXIF data (which can hold the GPS location of a customer's
home) and anything hidden in the file that is not actually a picture.
"""

import io

from django.conf import settings
from PIL import Image, ImageOps, UnidentifiedImageError


class BadImage(Exception):
    """The message is written for the customer."""


ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP")
MAX_PIXELS = 50_000_000


def clean_image(data, max_side=1600, min_side=300):
    """Take picture bytes, return clean JPEG bytes, or raise BadImage."""
    if len(data) > settings.MAX_IMAGE_BYTES:
        raise BadImage("This picture is larger than 10 MB. Please choose a smaller one.")
    try:
        img = Image.open(io.BytesIO(data), formats=ALLOWED_FORMATS)
        if img.width * img.height > MAX_PIXELS:
            raise BadImage("This picture has too many pixels. Please choose a smaller one.")
        img = ImageOps.exif_transpose(img)
        img.load()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise BadImage("We could not read this picture. Please use a JPG, PNG or WebP file.") from None
    if min(img.size) < min_side:
        raise BadImage(f"This picture is too small. Each side must be at least {min_side} pixels.")
    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        img = Image.new("RGB", rgba.size, "white")
        img.paste(rgba, mask=rgba.getchannel("A"))
    img = img.convert("RGB")
    img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    img.save(out, "JPEG", quality=92)
    return out.getvalue()
