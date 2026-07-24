"""Builds a balanced per-participant playlist from the stimulus manifest.

Balancing: a rotation index r (= number of sessions created so far) walks a
Latin-square-style schedule so that styles and systems are covered evenly
across participants while each session stays ~15 minutes:

  - human-likeness:        2 styles x 3 systems (muted clips) + 1 catch trial
  - appropriateness (1-5): the other 2 styles x 3 systems  + 1 instructed catch
  - appropriateness (choice): all 4 styles, 3 systems side by side
  - style match:           4 styles, generated system rotates per participant
  - style recognition:     4 styles, generated system rotates (offset by 1)

Condition identity (style/system/position mapping) lives in each trial's
"meta" field. The full playlist is stored server-side; meta is stripped
before the playlist is sent to the browser so participants stay blind even
with devtools open.
"""
import json
import random

from .config import MANIFEST_PATH, VIDEO_BASE_URL

LIKERT_ANCHORS = ["Bad", "Poor", "Fair", "Good", "Excellent"]

QUESTIONS = {
    "human_likeness": "How human-like is this motion? Judge only the movement itself, not whether it matches any speech.",
    "appropriateness": "How well does the character's motion match the speech in timing and content?",
    "pairwise": "Which character's motion is the most appropriate for what is being said?",
    "style_match": "How well does the generated motion match the style of the reference clip?",
    "style_recognition": "Which style does this motion portray?",
    "attention_instructed": "How well does the character's motion match the speech in timing and content? To show that you are reading carefully, please select \"Poor\" for this clip regardless of the motion.",
}

BLOCK_INTROS = {
    "practice": {
        "title": "Practice trial",
        "body": "This first trial is a practice run so you can get used to the interface. Your answer here is not scored. You must watch each clip fully before the rating buttons unlock; you can replay clips as often as you like.",
    },
    "human_likeness": {
        "title": "Part 1 — Human-likeness",
        "body": "These clips are silent. Rate how human-like the motion looks on its own. Judge only the movement itself — do not worry about speech, and please ignore finger motion.",
    },
    "appropriateness": {
        "title": "Part 2 — Speech appropriateness",
        "body": "These clips include speech audio. Rate how well the character's motion matches the speech in timing and content. Please ignore finger motion.",
    },
    "pairwise": {
        "title": "Part 3 — Side-by-side comparison",
        "body": "You will see the same speech acted by different characters. Watch every clip, then choose the character whose motion is the most appropriate for what is being said.",
    },
    "style_match": {
        "title": "Part 4 — Style match",
        "body": "You will see a REFERENCE clip showing a movement style, and a generated clip. Rate how well the generated motion matches the style of the reference. The reference is always the clip labelled REFERENCE.",
    },
    "style_recognition": {
        "title": "Part 5 — Style recognition",
        "body": "Watch the clip and choose which style you think the motion portrays. If you really cannot tell, choose \"Cannot tell\".",
    },
}


def load_manifest() -> dict:
    with open(MANIFEST_PATH, encoding="utf-8") as f:
        return json.load(f)


def resolve(filename: str) -> str:
    if VIDEO_BASE_URL:
        return f"{VIDEO_BASE_URL.rstrip('/')}/{filename}"
    return f"/media/{filename}"


def _clip_index(manifest: dict) -> dict:
    return {(c["style"], c["system"]): c for c in manifest["clips"]}


def build_playlist(rotation: int, seed: str) -> dict:
    m = load_manifest()
    styles: list[str] = m["styles"]
    systems: list[str] = m["systems"]
    clips = _clip_index(m)
    rng = random.Random(seed)
    r = rotation

    trials: list[dict] = []

    def add(trial: dict):
        trial["trial_id"] = f"t{len(trials):02d}_{trial['block']}"
        trials.append(trial)

    # ---- Block 1: human-likeness (muted), 2 rotated styles x all systems ----
    hl_styles = [styles[r % len(styles)], styles[(r + 1) % len(styles)]]
    hl = []
    for style in hl_styles:
        for system in systems:
            c = clips[(style, system)]
            hl.append({
                "block": "human_likeness", "kind": "single_rating", "muted": True,
                "question": QUESTIONS["human_likeness"], "anchors": LIKERT_ANCHORS,
                "videos": [{"slot": "main", "url": resolve(c["video_muted"])}],
                "meta": {"clip_id": c["id"], "style": style, "system": system},
            })
    hl.append({
        "block": "human_likeness", "kind": "single_rating", "muted": True,
        "question": QUESTIONS["human_likeness"], "anchors": LIKERT_ANCHORS,
        "videos": [{"slot": "main", "url": resolve(m["attention"]["broken_clip"]["video_muted"])}],
        "meta": {"clip_id": m["attention"]["broken_clip"]["id"], "attention": "broken_clip", "expected_max": 2},
    })
    rng.shuffle(hl)
    for t in hl:
        add(t)

    # ---- Block 2: appropriateness scalar, the other 2 styles x all systems ----
    ap_styles = [styles[(r + 2) % len(styles)], styles[(r + 3) % len(styles)]]
    ap = []
    for style in ap_styles:
        for system in systems:
            c = clips[(style, system)]
            ap.append({
                "block": "appropriateness", "kind": "single_rating", "muted": False,
                "question": QUESTIONS["appropriateness"], "anchors": LIKERT_ANCHORS,
                "videos": [{"slot": "main", "url": resolve(c["video"])}],
                "meta": {"clip_id": c["id"], "style": style, "system": system},
            })
    ap.append({
        "block": "appropriateness", "kind": "single_rating", "muted": False,
        "question": QUESTIONS["attention_instructed"], "anchors": LIKERT_ANCHORS,
        "videos": [{"slot": "main", "url": resolve(m["attention"]["instructed"]["video"])}],
        "meta": {"clip_id": m["attention"]["instructed"]["id"], "attention": "instructed", "expected": 2},
    })
    rng.shuffle(ap)
    for t in ap:
        add(t)

    # ---- Block 3: pairwise choice, every style, all systems side by side ----
    pw = []
    slot_names = ["left", "center", "right"]
    for style in styles:
        order = systems[:]
        rng.shuffle(order)
        pw.append({
            "block": "pairwise", "kind": "pairwise", "muted": False,
            "question": QUESTIONS["pairwise"],
            "videos": [
                {"slot": slot_names[i], "url": resolve(clips[(style, sys_)]["video"])}
                for i, sys_ in enumerate(order)
            ],
            "allow_tie": True,
            "meta": {"style": style, "positions": {slot_names[i]: sys_ for i, sys_ in enumerate(order)}},
        })
    rng.shuffle(pw)
    for t in pw:
        add(t)

    # ---- Block 4: style match (reference + one generated clip per style) ----
    sm = []
    for i, style in enumerate(styles):
        system = systems[(r + i) % len(systems)]
        c = clips[(style, system)]
        sm.append({
            "block": "style_match", "kind": "style_match", "muted": False,
            "question": QUESTIONS["style_match"], "anchors": LIKERT_ANCHORS,
            "reference": {"url": resolve(m["references"][style])},
            "videos": [{"slot": "main", "url": resolve(c["video"])}],
            "meta": {"clip_id": c["id"], "style": style, "system": system},
        })
    rng.shuffle(sm)
    for t in sm:
        add(t)

    # ---- Block 5: style recognition (forced choice + escape option) ----
    sr = []
    display = {s: s.capitalize() for s in styles}
    for i, style in enumerate(styles):
        system = systems[(r + i + 1) % len(systems)]
        c = clips[(style, system)]
        options = [display[s] for s in styles]
        rng.shuffle(options)
        sr.append({
            "block": "style_recognition", "kind": "style_choice", "muted": True,
            "question": QUESTIONS["style_recognition"],
            "options": options + ["Cannot tell"],
            "videos": [{"slot": "main", "url": resolve(c["video_muted"])}],
            "meta": {"clip_id": c["id"], "style": style, "system": system, "correct": display[style]},
        })
    rng.shuffle(sr)
    for t in sr:
        add(t)

    practice = {
        "trial_id": "practice", "block": "practice", "kind": "single_rating",
        "muted": False, "question": QUESTIONS["appropriateness"], "anchors": LIKERT_ANCHORS,
        "videos": [{"slot": "main", "url": resolve(m["practice_video"])}],
        "meta": {"practice": True},
    }

    return {
        "setup_check_video": resolve(m["setup_check_video"]),
        "practice": practice,
        "trials": trials,
        "block_intros": BLOCK_INTROS,
        "style_labels": [display[s] for s in styles],
    }


def sanitize_playlist(playlist: dict) -> dict:
    """Strip condition identity before the playlist leaves the server."""
    def strip(trial: dict) -> dict:
        return {k: v for k, v in trial.items() if k != "meta"}

    out = dict(playlist)
    out["practice"] = strip(playlist["practice"])
    out["trials"] = [strip(t) for t in playlist["trials"]]
    return out
