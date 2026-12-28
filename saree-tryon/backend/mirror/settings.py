"""Settings for the saree mirror. No database: customer photos are used in memory and never saved."""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEBUG = os.getenv("DJANGO_DEBUG", "false").lower() in ("1", "true", "yes", "on")
# Nothing is signed with this (no login, no sessions), but Django requires a value.
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or os.urandom(32).hex()
ALLOWED_HOSTS = [h.strip() for h in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h.strip()]

INSTALLED_APPS = []
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
ROOT_URLCONF = "mirror.urls"
WSGI_APPLICATION = "mirror.wsgi.application"
DATABASES = {}
TIME_ZONE = "Asia/Kolkata"
USE_TZ = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = "same-origin"

# The built website (npm run build) is served from here, so one server runs everything.
FRONTEND_DIR = Path(os.getenv("FRONTEND_DIR", BASE_DIR.parent / "frontend" / "dist"))
WHITENOISE_ROOT = FRONTEND_DIR if FRONTEND_DIR.is_dir() else None
STATIC_URL = "/static/"

# The shop's sarees: picture files plus sarees.csv.
SAREES_DIR = Path(os.getenv("SAREES_DIR", BASE_DIR.parent / "sarees"))

MAX_IMAGE_BYTES = 10 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
# Keep uploads in memory: a customer photo must never touch the disk.
FILE_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024
FILE_UPLOAD_HANDLERS = ["django.core.files.uploadhandler.MemoryFileUploadHandler"]

# AI try-on. Set one key; with none, the site says the AI is not connected.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_API_BASE = os.getenv("GEMINI_API_BASE", "https://generativelanguage.googleapis.com")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3-pro-image")
FASHN_API_KEY = os.getenv("FASHN_API_KEY", "")
FASHN_API_BASE = os.getenv("FASHN_API_BASE", "https://api.fashn.ai")
FASHN_MODEL = os.getenv("FASHN_MODEL", "tryon-max")
FASHN_QUALITY = os.getenv("FASHN_QUALITY", "balanced")
TRYON_PROVIDER = os.getenv("TRYON_PROVIDER", "").lower()  # gemini or fashn, when both keys are set
TRYON_TIMEOUT_SECONDS = int(os.getenv("TRYON_TIMEOUT_SECONDS", "120"))
# Protects the AI bill. Counted in memory, so it starts again from 0 if the server restarts.
TRYON_DAILY_LIMIT = int(os.getenv("TRYON_DAILY_LIMIT", "300"))
TRYON_MAX_AT_ONCE = int(os.getenv("TRYON_MAX_AT_ONCE", "6"))

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}
