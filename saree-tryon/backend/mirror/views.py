import logging
import threading
from urllib.parse import quote

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from . import catalogue
from .images import BadImage, clean_image
from .providers import MESSAGES, ProviderError, get_provider

log = logging.getLogger(__name__)


class Budget:
    """Daily limit and how many AI requests may run at once. The server runs as one process, so memory is enough."""

    def __init__(self):
        self.lock = threading.Lock()
        self.day, self.used, self.running = None, 0, 0

    def take(self):
        """Return an error code, or None if the request may go ahead (then call done() afterwards)."""
        with self.lock:
            today = timezone.localdate()
            if self.day != today:
                self.day, self.used = today, 0
            if self.used >= settings.TRYON_DAILY_LIMIT:
                return "daily_limit"
            if self.running >= settings.TRYON_MAX_AT_ONCE:
                return "busy"
            self.used += 1
            self.running += 1

    def done(self):
        with self.lock:
            self.running -= 1


budget = Budget()


def problem(status, code, message):
    return JsonResponse({"code": code, "message": message}, status=status)


@require_GET
def health(request):
    return JsonResponse({"status": "ok"})


@require_GET
def sarees(request):
    provider = get_provider()
    items = [
        {**{k: v for k, v in s.items() if k != "path"}, "image": f"/api/sarees/{quote(s['id'])}?v={int(s['path'].stat().st_mtime)}"}
        for s in catalogue.load()
    ]
    return JsonResponse({"ai_connected": provider is not None, "ai_name": provider.label if provider else None, "sarees": items})


@require_GET
def saree_image(request, saree_id):
    saree = catalogue.find(saree_id)
    if saree is None:
        raise Http404
    response = FileResponse(saree["path"].open("rb"))
    response["Cache-Control"] = "public, max-age=86400"
    return response


@csrf_exempt  # there is no login or cookie, so there is nothing for a forged request to misuse
@require_POST
def tryon(request):
    """Customer photo + saree in, picture out. Neither picture is written to disk or logged."""
    provider = get_provider()
    if provider is None:
        return problem(503, "ai_not_connected", "The AI try-on is not connected yet.")
    if request.POST.get("consent") != "yes":
        return problem(400, "consent", "We need your permission before we can use your photo.")
    saree = catalogue.find(request.POST.get("saree", ""))
    if saree is None:
        return problem(404, "no_saree", "This saree is no longer in the collection.")
    if "photo" not in request.FILES:
        return problem(400, "no_photo", "Please take or choose a photo first.")
    try:
        person = clean_image(request.FILES["photo"].read())
    except BadImage as e:
        return problem(400, "bad_photo", str(e))
    try:
        cloth = clean_image(saree["path"].read_bytes(), min_side=100)
    except (BadImage, OSError):
        log.error("saree picture %s cannot be read", saree["id"])
        return problem(500, "bad_saree", "This saree's picture has a problem. Please choose another saree.")

    refused = budget.take()
    if refused == "daily_limit":
        return problem(429, refused, "Today's virtual try-ons are finished. Please ask our staff.")
    if refused:
        return problem(429, refused, MESSAGES["busy"])
    try:
        picture = clean_image(provider.generate(person, saree, cloth), max_side=2048, min_side=64)
    except ProviderError as e:
        log.warning("try-on failed: %s", e)
        return problem(502, e.code, MESSAGES[e.code])
    except BadImage as e:
        log.warning("AI returned an unusable picture: %s", e)
        return problem(502, "service", MESSAGES["service"])
    finally:
        budget.done()
    return HttpResponse(picture, content_type="image/jpeg", headers={"Cache-Control": "no-store"})


@require_GET
def index(request):
    page = settings.FRONTEND_DIR / "index.html"
    if not page.is_file():
        return HttpResponse("The website is not built yet. Run: npm run build (in the frontend folder)", status=503)
    return HttpResponse(page.read_bytes(), headers={"Cache-Control": "no-cache"})
