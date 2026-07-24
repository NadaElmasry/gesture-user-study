"""Thin sqlite3 wrapper. Thesis-scale traffic does not need an ORM or a
connection pool; a single serialized connection with WAL is plenty."""
import json
import sqlite3
import threading
from contextlib import contextmanager

from .config import DATABASE_PATH

_lock = threading.Lock()
_conn: sqlite3.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id            TEXT PRIMARY KEY,
    created_at    TEXT NOT NULL,
    prolific_pid  TEXT,
    user_agent    TEXT,
    screen        TEXT,
    rotation      INTEGER NOT NULL,
    playlist_json TEXT NOT NULL,          -- full playlist incl. hidden condition meta
    demographics_json TEXT,
    comments      TEXT,
    completed_at  TEXT
);
CREATE TABLE IF NOT EXISTS responses (
    session_id    TEXT NOT NULL,
    trial_id      TEXT NOT NULL,
    block         TEXT NOT NULL,
    kind          TEXT NOT NULL,
    answer_json   TEXT NOT NULL,
    replays_json  TEXT,
    time_on_trial_ms INTEGER,
    created_at    TEXT NOT NULL,
    PRIMARY KEY (session_id, trial_id)
);
"""


def get_conn() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
        _conn = sqlite3.connect(DATABASE_PATH, check_same_thread=False)
        _conn.row_factory = sqlite3.Row
        _conn.execute("PRAGMA journal_mode=WAL")
        _conn.executescript(SCHEMA)
        _conn.commit()
    return _conn


@contextmanager
def db():
    conn = get_conn()
    with _lock:
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise


def dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


def loads(text: str | None):
    return None if text is None else json.loads(text)
