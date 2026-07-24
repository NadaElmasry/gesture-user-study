"""Central configuration, overridable via environment variables."""
import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent

# SQLite database file (created on first run).
DATABASE_PATH = Path(os.environ.get("STUDY_DB_PATH", BACKEND_DIR / "study.db"))

# Stimulus manifest describing all clips.
MANIFEST_PATH = Path(os.environ.get("STUDY_MANIFEST_PATH", BACKEND_DIR / "stimuli" / "manifest.json"))

# Local folder served at /media (placeholder videos live here). Once clips are
# uploaded to S3, set STUDY_VIDEO_BASE_URL to the bucket/CloudFront base URL
# instead and this folder is no longer used.
MEDIA_DIR = Path(os.environ.get("STUDY_MEDIA_DIR", BACKEND_DIR / "media"))

# If set (e.g. "https://d1234.cloudfront.net/stimuli"), video filenames in the
# manifest are resolved against this. If empty, they resolve to /media/<file>.
VIDEO_BASE_URL = os.environ.get("STUDY_VIDEO_BASE_URL", "")

# Token required for the data-export endpoints. CHANGE THIS before deploying.
ADMIN_TOKEN = os.environ.get("STUDY_ADMIN_TOKEN", "change-me")

# Comma-separated list of allowed CORS origins (dev server default included).
CORS_ORIGINS = os.environ.get(
    "STUDY_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")

# Built frontend (served at / when present, so one process serves everything).
FRONTEND_DIST = Path(
    os.environ.get("STUDY_FRONTEND_DIST", BACKEND_DIR.parent / "frontend" / "dist")
)
