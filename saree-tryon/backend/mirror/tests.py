import base64
import io
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import requests
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from PIL import Image

from . import views


def jpeg(size=(600, 800), colour="gray", exif=None):
    out = io.BytesIO()
    Image.new("RGB", size, colour).save(out, "JPEG", **({"exif": exif} if exif else {}))
    return out.getvalue()


def answer(data, status=200):
    r = MagicMock(status_code=status, ok=status < 400, text=str(data))
    r.json.return_value = data
    return r


def gemini(*parts, **candidate):
    return answer({"candidates": [{"content": {"parts": list(parts)}, **candidate}]})


def picture_part(data, **extra):
    return {"inlineData": {"mimeType": "image/png", "data": base64.b64encode(data).decode()}, **extra}


NO_KEYS = {"GEMINI_API_KEY": "", "FASHN_API_KEY": "", "TRYON_PROVIDER": ""}


class MirrorCase(SimpleTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name) / "sarees"
        self.folder.mkdir()
        (self.folder / "red.jpg").write_bytes(jpeg(colour="red"))
        (self.folder / "green_silk.jpg").write_bytes(jpeg(colour="green"))
        (self.folder / "sarees.csv").write_text("photo,name,price,colour\nred.jpg,Bridal Red,\"32,500\",Red\ngone.jpg,Gone,1,\n", "utf-8-sig")
        (Path(tmp.name) / "secret.jpg").write_bytes(jpeg())
        override = override_settings(SAREES_DIR=self.folder, **{**NO_KEYS, "GEMINI_API_KEY": "k"})
        override.enable()
        self.addCleanup(override.disable)
        views.budget.__init__()

    def send(self, photo=None, **data):
        body = {"consent": "yes", "saree": "red.jpg", "photo": SimpleUploadedFile("me.jpg", photo or jpeg()), **data}
        return self.client.post("/api/tryon", {k: v for k, v in body.items() if v is not None})


class CatalogueTests(MirrorCase):
    def test_folder_is_the_catalogue(self):
        items = self.client.get("/api/sarees").json()["sarees"]
        self.assertEqual([i["name"] for i in items], ["Bridal Red", "Green silk"])  # row without a photo is skipped
        self.assertEqual(items[0]["price"], "32500")
        self.assertNotIn("path", items[0])

    def test_images_only_from_the_folder(self):
        self.assertEqual(self.client.get("/api/sarees/red.jpg").status_code, 200)
        for bad in ("sarees.csv", "../secret.jpg", "..%2Fsecret.jpg"):
            self.assertEqual(self.client.get(f"/api/sarees/{bad}").status_code, 404, bad)


@patch("mirror.providers.requests.request")
class TryOnTests(MirrorCase):
    def test_no_key_never_returns_a_picture(self, request):
        with override_settings(**NO_KEYS):
            self.assertFalse(self.client.get("/api/sarees").json()["ai_connected"])
            r = self.send()
        self.assertEqual((r.status_code, r.json()["code"]), (503, "ai_not_connected"))
        request.assert_not_called()

    def test_bad_requests_never_reach_the_ai(self, request):
        cases = [({"consent": None}, "consent"), ({"saree": "../secret.jpg"}, "no_saree"), ({"photo": b"not a picture"}, "bad_photo"),
                 ({"photo": jpeg((50, 50))}, "bad_photo")]
        for data, code in cases:
            self.assertEqual(self.send(**data).json()["code"], code)
        request.assert_not_called()

    def test_gemini(self, request):
        result = jpeg((700, 900), "blue")
        request.return_value = gemini(picture_part(jpeg(), thought=True), {"text": "done"}, picture_part(result))
        exif = Image.Exif()
        exif[0x010F] = "SecretPhoneMaker"
        r = self.send(photo=jpeg(exif=exif))
        self.assertEqual((r.status_code, r["Content-Type"], r["Cache-Control"]), (200, "image/jpeg", "no-store"))
        self.assertEqual(Image.open(io.BytesIO(r.content)).size, (700, 900))  # the final picture, not the draft
        parts = request.call_args.kwargs["json"]["contents"][0]["parts"]
        self.assertIn("Bridal Red", parts[0]["text"])
        person, saree = (Image.open(io.BytesIO(base64.b64decode(p["inlineData"]["data"]))) for p in parts[1:])
        self.assertFalse(person.getexif())
        self.assertGreater(saree.getpixel((9, 9))[0], 200)  # second picture is the red saree

    def test_gemini_problems(self, request):
        cases = [
            (answer({"promptFeedback": {"blockReason": "SAFETY"}}), "blocked"),
            (gemini(finishReason="IMAGE_SAFETY"), "blocked"),
            (gemini({"text": "sorry"}, finishReason="STOP"), "service"),
            (gemini(picture_part(b"junk")), "service"),
            (answer({}, 429), "busy"),
            (answer({"error": "API key not valid"}, 400), "account"),
            (requests.Timeout(), "timeout"),
        ]
        for reply, code in cases:
            request.side_effect = [reply]
            r = self.send()
            self.assertEqual((r.status_code, r.json()["code"]), (502, code))
        self.assertEqual(views.budget.running, 0)

    @patch("mirror.providers.time.sleep")
    def test_fashn(self, sleep, request):
        uri = "data:image/jpeg;base64," + base64.b64encode(jpeg()).decode()
        with override_settings(TRYON_PROVIDER="fashn", FASHN_API_KEY="f"):
            request.side_effect = [answer({"id": "p1", "error": None}), answer({"status": "processing"}),
                                   answer({"status": "completed", "output": [uri]})]
            self.assertEqual(self.send().status_code, 200)
            sent = request.call_args_list[0].kwargs["json"]
            self.assertEqual(sent["model_name"], "tryon-max")
            self.assertTrue(sent["inputs"]["return_base64"])
            request.side_effect = [answer({"id": "p1", "error": None}),
                                   answer({"status": "failed", "error": {"name": "PoseError", "message": "x"}})]
            self.assertEqual(self.send().json()["code"], "no_pose")

    def test_limits(self, request):
        request.return_value = gemini(picture_part(jpeg()))
        with override_settings(TRYON_DAILY_LIMIT=1):
            self.assertEqual(self.send().status_code, 200)
            self.assertEqual(self.send().json()["code"], "daily_limit")
        with override_settings(TRYON_MAX_AT_ONCE=0):
            self.assertEqual(self.send().json()["code"], "busy")
        self.assertEqual(request.call_count, 1)
