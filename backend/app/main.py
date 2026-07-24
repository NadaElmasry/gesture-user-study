import csv
import hashlib
import io
import uuid
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config
from .assignment import build_playlist, sanitize_playlist
from .db import db, dumps, loads

app = FastAPI(title="Gesture Generation User Study")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def completion_code(session_id: str) -> str:
    return hashlib.sha256(f"study:{session_id}".encode()).hexdigest()[:8].upper()


class SessionCreate(BaseModel):
    prolific_pid: str | None = None
    user_agent: str | None = None
    screen: str | None = None


class ResponseIn(BaseModel):
    trial_id: str
    block: str
    kind: str
    answer: dict = Field(default_factory=dict)
    replays: dict = Field(default_factory=dict)
    time_on_trial_ms: int | None = None


class CompleteIn(BaseModel):
    demographics: dict = Field(default_factory=dict)
    comments: str | None = None


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/sessions")
def create_session(body: SessionCreate):
    session_id = str(uuid.uuid4())
    with db() as conn:
        rotation = conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0]
        playlist = build_playlist(rotation, seed=session_id)
        conn.execute(
            "INSERT INTO sessions (id, created_at, prolific_pid, user_agent, screen, rotation, playlist_json)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (session_id, now(), body.prolific_pid, body.user_agent, body.screen,
             rotation, dumps(playlist)),
        )
    return {"session_id": session_id, "playlist": sanitize_playlist(playlist)}


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str):
    """Used by the frontend to resume after a refresh."""
    with db() as conn:
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "unknown session")
        answered = [r["trial_id"] for r in conn.execute(
            "SELECT trial_id FROM responses WHERE session_id = ?", (session_id,))]
    return {
        "session_id": session_id,
        "playlist": sanitize_playlist(loads(row["playlist_json"])),
        "answered_trial_ids": answered,
        "completed": row["completed_at"] is not None,
    }


@app.post("/api/sessions/{session_id}/responses")
def save_response(session_id: str, body: ResponseIn):
    with db() as conn:
        row = conn.execute("SELECT id FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "unknown session")
        conn.execute(
            "INSERT INTO responses (session_id, trial_id, block, kind, answer_json,"
            " replays_json, time_on_trial_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            " ON CONFLICT(session_id, trial_id) DO UPDATE SET answer_json=excluded.answer_json,"
            " replays_json=excluded.replays_json, time_on_trial_ms=excluded.time_on_trial_ms",
            (session_id, body.trial_id, body.block, body.kind, dumps(body.answer),
             dumps(body.replays), body.time_on_trial_ms, now()),
        )
    return {"ok": True}


@app.post("/api/sessions/{session_id}/complete")
def complete_session(session_id: str, body: CompleteIn):
    with db() as conn:
        row = conn.execute("SELECT id FROM sessions WHERE id = ?", (session_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "unknown session")
        conn.execute(
            "UPDATE sessions SET demographics_json = ?, comments = ?, completed_at = ? WHERE id = ?",
            (dumps(body.demographics), body.comments, now(), session_id),
        )
    return {"ok": True, "completion_code": completion_code(session_id)}


def _check_token(token: str):
    if token != config.ADMIN_TOKEN:
        raise HTTPException(403, "bad token")


@app.get("/api/admin/export.csv")
def export_csv(token: str):
    """One row per response, joined with the hidden condition meta."""
    _check_token(token)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "session_id", "prolific_pid", "rotation", "session_created", "completed_at",
        "trial_id", "block", "kind", "clip_id", "style", "system", "positions",
        "attention", "answer", "replays", "time_on_trial_ms", "response_at",
    ])
    with db() as conn:
        sessions = {r["id"]: r for r in conn.execute("SELECT * FROM sessions")}
        for resp in conn.execute("SELECT * FROM responses ORDER BY session_id, created_at"):
            sess = sessions[resp["session_id"]]
            playlist = loads(sess["playlist_json"])
            meta_by_id = {t["trial_id"]: t.get("meta", {}) for t in playlist["trials"]}
            meta_by_id["practice"] = playlist["practice"].get("meta", {})
            meta = meta_by_id.get(resp["trial_id"], {})
            writer.writerow([
                sess["id"], sess["prolific_pid"], sess["rotation"], sess["created_at"],
                sess["completed_at"], resp["trial_id"], resp["block"], resp["kind"],
                meta.get("clip_id"), meta.get("style"), meta.get("system"),
                dumps(meta.get("positions")) if meta.get("positions") else "",
                meta.get("attention"), resp["answer_json"], resp["replays_json"],
                resp["time_on_trial_ms"], resp["created_at"],
            ])
    return PlainTextResponse(buf.getvalue(), media_type="text/csv")


@app.get("/api/admin/sessions.json")
def export_sessions(token: str):
    _check_token(token)
    with db() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM sessions")]
    for r in rows:
        r["playlist"] = loads(r.pop("playlist_json"))
        r["demographics"] = loads(r.pop("demographics_json"))
    return rows


config.MEDIA_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=config.MEDIA_DIR), name="media")

if config.FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=config.FRONTEND_DIST, html=True), name="frontend")
