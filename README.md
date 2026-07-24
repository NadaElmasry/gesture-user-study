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

## Running it locally

**Easiest — Docker Compose (recommended for anyone just cloning this repo):**

```powershell
docker compose up --build
```

Open http://localhost:8000 — this builds the frontend, starts the backend, and
serves the whole app including the placeholder videos, no other setup needed.
Responses persist in a Docker-managed volume across restarts. To change the
admin token or other settings, copy `.env.example` to `.env` first — Compose
reads it automatically.

**Without Docker (dev mode with hot reload):**

```powershell
# backend (needs fastapi + uvicorn; see requirements.txt)
cd user_study/backend
python -m uvicorn app.main:app --port 8000 --reload

# frontend (hot reload, proxies /api and /media to :8000)
cd user_study/frontend
npm install
npm run dev     # http://localhost:5173
```

Single-process mode without Docker: `npm run build` in `frontend/`, then just
run uvicorn — it serves `frontend/dist` at `/` and placeholder videos at `/media`.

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
| `APP_PORT` | `8000` | host port for local `docker compose up` (ignored in prod — only Caddy is exposed) |

All of these can be set via `.env` (copy from `.env.example`) when using
Docker Compose, or as real environment variables otherwise.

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

## Deploying publicly (AWS, Azure, or any other VM)

The app is one Docker image (`Dockerfile` at the repo root, multi-stage:
builds the frontend, then copies `dist/` into the Python image). Deployment
is the same recipe on **any** Linux VM — an AWS EC2 instance, an Azure VM, a
Lightsail/DigitalOcean box, whatever you already have access to — because the
only things that differ between clouds are how you click "create a VM" and
"open a port." Everything after that is identical. Verified locally with
`docker build`/`docker compose up` end to end, including that responses
survive a container restart.

**1. Get a small Linux VM** (Ubuntu 22.04+, 1 vCPU / 512MB–1GB RAM is enough
— this app does almost no computation, it's SQLite I/O and static file
serving):

- *AWS*: EC2 → Launch instance → `t3.micro` (free-tier eligible) → Ubuntu →
  in the security group, allow inbound TCP 22, 80, 443.
- *Azure*: Portal → Create a resource → Ubuntu Server VM → `B1s` size → in
  Networking, allow inbound 22, 80, 443 in the NSG.

Point your domain's DNS A record at the VM's public IP (Caddy, below, needs a
real domain to get a free TLS certificate — it won't issue one for a bare IP).

**2. On the VM**, install Docker and clone the repo:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
git clone <your-repo-url> user_study && cd user_study
```

**3. Configure and start it:**

```bash
cp .env.example .env
nano .env                       # set STUDY_ADMIN_TOKEN and STUDY_CORS_ORIGINS=https://your-domain
nano Caddyfile                  # replace the placeholder with your real domain
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

That's it — Caddy automatically requests and renews a Let's Encrypt
certificate for your domain and reverse-proxies to the app. The app's own
port never gets exposed to the internet directly (see `docker-compose.yml`);
only Caddy's 80/443 are public. Your site is live at `https://your-domain`.
Send Prolific participants to `https://your-domain/?PROLIFIC_PID={{%PROLIFIC_PID%}}`.

**Updating later**: `git pull && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`.

### Managed alternatives (less setup, but tied to one vendor's dashboard)

Render, Railway, and Fly.io can all build straight from this repo's
`Dockerfile` with a few clicks and give you free HTTPS without touching a VM
at all — worth it if you don't want to manage a server, at the cost of being
locked into that platform's account/billing rather than a portable VM. Each
needs a persistent volume/disk mounted at `/data` (where `STUDY_DB_PATH`
points inside the container) so responses survive redeploys.

### Before going live

- Set `STUDY_ADMIN_TOKEN` to a real random value (`openssl rand -hex 16`) —
  the default is `change-me`.
- Set `STUDY_CORS_ORIGINS` to your real domain.
- Set `STUDY_VIDEO_BASE_URL` once real clips are on S3/CloudFront — don't
  commit real stimulus footage to git the way the small placeholder clips are;
  large binary files bloat the repo permanently even if later deleted.
- Back up `/data/study.db` periodically during data collection (e.g. `docker
  compose cp app:/data/study.db ./backup.db`) — it's your only copy of
  participant responses until you export.
- For ownership handover (see below), do this from a GitHub Organization the
  next maintainer already has access to, not your personal account.
