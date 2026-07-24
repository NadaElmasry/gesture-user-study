# Gesture Generation User Study

Web app for the perceptual evaluation of the thesis gesture-generation model
(vs. ZeroEGGS + one more baseline). React + TypeScript frontend, FastAPI backend,
SQLite response storage, stimuli on S3/CloudFront (local placeholders for now).

## Study flow

Consent → audio/video setup check → instructions → practice trial → 5 rated blocks
→ demographics + comments → debrief with completion code.

Blocks per participant (~26 trials, ~15 min), balanced by a rotation index that
increments per session:

| Block | Trials | Question | Stimuli |
|---|---|---|---|
| Human-likeness | 6 + 1 catch | 1–5 scale, silent clips | 2 rotated styles × 3 systems |
| Appropriateness | 6 + 1 catch | 1–5 scale, with audio | the other 2 styles × 3 systems |
| Pairwise | 4 | pick most appropriate (or tie) | each style, 3 systems side by side, positions randomized |
| Style match | 4 | 1–5 vs. REFERENCE clip | one generated system per style, rotated |
| Style recognition | 4 | forced choice + "Cannot tell" | one generated system per style, rotated (offset) |

Every trial: rating controls unlock only after all clips play to the end
(seek-ahead is blocked until the first full watch), replays are counted, and
time-on-trial is logged. Condition identity (style/system/position) never leaves
the server — the browser gets a sanitized playlist; the mapping is re-joined at
export time.

## Running locally (dev)

```powershell
# backend (needs fastapi + uvicorn; see requirements.txt)
cd user_study/backend
python -m uvicorn app.main:app --port 8000 --reload

# frontend (hot reload, proxies /api and /media to :8000)
cd user_study/frontend
npm install
npm run dev     # http://localhost:5173
```

Single-process mode: `npm run build`, then just run uvicorn — the backend serves
`frontend/dist` at `/` and placeholder videos at `/media`.

## Replacing the placeholders

1. **Stimuli** — render real clips and edit `backend/stimuli/manifest.json` 1:1
   (keep ids stable). Each clip needs a `video` (with speech audio) and a
   `video_muted` (audio track stripped, e.g. `ffmpeg -i in.mp4 -c copy -an out.mp4`).
   **Use opaque filenames** (`stim_017.mp4`, not `ours_happy.mp4`) — URLs are
   visible in devtools.
   Also needed: per-style reference clips, one obviously-broken clip for the
   catch trial (e.g. frozen/jittered motion), a practice clip, and a setup-check
   clip. Encode H.264 + AAC, `yuv420p`, ≤720p, ~8–12 s.
2. **Consent + debrief text** — placeholders marked `[CONSENT DOCUMENT PLACEHOLDER]`
   in `frontend/src/pages/Consent.tsx` and `[DEBRIEF PLACEHOLDER]` in
   `Debrief.tsx`; paste the MREB-approved text (sync with Yanbo).

## Moving videos to S3

1. Create a bucket, upload clips, put CloudFront in front of it (or make the
   prefix public-read); make sure CORS allows GET from the site origin and that
   range requests work (S3/CloudFront support them natively).
2. Set `STUDY_VIDEO_BASE_URL=https://<distribution>.cloudfront.net/stimuli`
   before starting the backend. Manifest filenames are resolved against it;
   `/media` is then unused.

## Configuration (env vars)

| Var | Default | Meaning |
|---|---|---|
| `STUDY_ADMIN_TOKEN` | `change-me` | token for export endpoints — **change before deploying** |
| `STUDY_VIDEO_BASE_URL` | *(empty → /media)* | S3/CloudFront base URL for stimuli |
| `STUDY_DB_PATH` | `backend/study.db` | SQLite file |
| `STUDY_CORS_ORIGINS` | localhost:5173 | comma-separated origins |

## Getting the data out

- `GET /api/admin/export.csv?token=…` — one row per response, joined with the
  hidden condition meta (clip, style, system, position map, attention-check
  expectations), plus replay counts and time-on-trial.
- `GET /api/admin/sessions.json?token=…` — full sessions incl. demographics,
  comments, playlists.

Attention-check rows carry `attention` = `broken_clip` (expect rating ≤ 2) or
`instructed` (expect rating = 2). Decide and write down the exclusion rule
before collecting data.

## Prolific

Send participants to `https://<site>/?PROLIFIC_PID={{%PROLIFIC_PID%}}` — the PID
is stored with the session; the completion code shown at debrief is
deterministic per session (`sha256("study:"+session_id)[:8]`).

## Deployment

The app is one Docker image (`Dockerfile` at the repo root, multi-stage:
builds the frontend, then copies `dist/` into the Python image). One
container running it behind HTTPS is the whole deployment — it serves the
API, the built frontend, and (until S3 is wired up) local media, all from a
single `uvicorn` process. Verified locally with `docker build` + `docker run`.

Note: `.dockerignore` excludes `backend/media/*.mp4` on purpose, so
placeholder/test footage never ends up baked into a shipped image. Once real
clips are on S3 (`STUDY_VIDEO_BASE_URL` set), the image never needs local
video at all. If you want to smoke-test a deploy *before* S3 is set up,
temporarily comment out that line in `.dockerignore` so the placeholders get
copied in.

### Recommended: Fly.io

Fly gives you HTTPS, a persistent volume for `study.db` (so the container can
restart without losing responses), and a free-tier machine that's plenty for
a few hundred participants.

```powershell
# one-time
iwr https://fly.io/install.ps1 -useb | iex
fly auth login
fly launch --no-deploy          # detects the Dockerfile, edit fly.toml's `app` name to something unique
fly volumes create study_data --size 1 --region yyz   # match fly.toml's primary_region
fly secrets set STUDY_ADMIN_TOKEN=<a-real-random-token>

# every deploy
fly deploy
```

Your site is then live at `https://<app-name>.fly.dev`. Update
`STUDY_CORS_ORIGINS` in `fly.toml` (or via `fly secrets set`) to match that
URL once you know it, then redeploy. Send Prolific participants to
`https://<app-name>.fly.dev/?PROLIFIC_PID={{%PROLIFIC_PID%}}`.

### Alternative: any VM / Render / Railway

Anything that can run a Dockerfile and mount a persistent volume at `/data`
works the same way: build the image, run it with `STUDY_DB_PATH=/data/study.db`,
put it behind HTTPS (a managed platform gives you this for free; on a bare VM,
put Caddy or nginx in front for the TLS cert). Minimum: 512MB RAM, 1 shared
CPU — this app does essentially no computation, it's I/O to SQLite and static
file serving.

### Before going live

- Set `STUDY_ADMIN_TOKEN` to a real random value — the default is `change-me`.
- Set `STUDY_CORS_ORIGINS` to your real domain (multiple origins if you also
  keep a staging URL).
- Set `STUDY_VIDEO_BASE_URL` once clips are on S3/CloudFront.
- Back up `study.db` periodically during data collection (`fly ssh sftp get
  /data/study.db` on Fly, or just copy the volume off a VM) — it's your only
  copy of participant responses until you export.
