import { useMemo, useRef, useState } from "react";
import type { Trial, TrialResult } from "../types";
import GatedVideo from "./GatedVideo";
import LikertScale from "./LikertScale";

interface Props {
  trial: Trial;
  onSubmit: (result: TrialResult) => void;
  submitting?: boolean;
}

const SLOT_LABELS: Record<string, string> = {
  left: "Left",
  center: "Center",
  right: "Right",
  main: "",
  reference: "Reference",
};

/**
 * Renders one trial of any kind. Mount with key={trial.trial_id} so all
 * state (watch gates, timers, selections) resets between trials.
 */
export default function TrialView({ trial, onSubmit, submitting }: Props) {
  const startTime = useRef(Date.now());
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [replays, setReplays] = useState<Record<string, number>>({});
  const [rating, setRating] = useState<number | null>(null);
  const [choice, setChoice] = useState<string | null>(null);

  const requiredSlots = useMemo(() => {
    const slots = trial.videos.map((v) => v.slot);
    if (trial.reference) slots.push("reference");
    return slots;
  }, [trial]);

  const allWatched = requiredSlots.every((s) => watched.has(s));

  const markWatched = (slot: string) =>
    setWatched((prev) => new Set(prev).add(slot));
  const addReplay = (slot: string) =>
    setReplays((prev) => ({ ...prev, [slot]: (prev[slot] ?? 0) + 1 }));

  const answerReady =
    trial.kind === "single_rating" || trial.kind === "style_match"
      ? rating !== null
      : choice !== null;

  const submit = () => {
    const answer =
      trial.kind === "single_rating" || trial.kind === "style_match"
        ? { rating }
        : { choice };
    onSubmit({
      answer,
      replays,
      time_on_trial_ms: Date.now() - startTime.current,
    });
  };

  const isSideBySide = trial.kind === "pairwise" || trial.kind === "style_match";

  return (
    <div className={isSideBySide ? "trial trial-wide" : "trial"}>
      <p className="trial-question">{trial.question}</p>
      {trial.muted && (
        <p className="trial-note">This clip is silent by design — judge the motion only.</p>
      )}

      <div className={isSideBySide ? "video-row" : "video-single"}>
        {trial.reference && (
          <GatedVideo
            src={trial.reference.url}
            label="REFERENCE"
            onWatched={() => markWatched("reference")}
            onReplay={() => addReplay("reference")}
          />
        )}
        {trial.videos.map((v) => (
          <GatedVideo
            key={v.slot}
            src={v.url}
            muted={trial.muted}
            label={
              trial.kind === "style_match" ? "GENERATED" : SLOT_LABELS[v.slot] ?? v.slot
            }
            onWatched={() => markWatched(v.slot)}
            onReplay={() => addReplay(v.slot)}
          />
        ))}
      </div>

      {(trial.kind === "single_rating" || trial.kind === "style_match") && (
        <LikertScale
          anchors={trial.anchors ?? ["Bad", "Poor", "Fair", "Good", "Excellent"]}
          value={rating}
          onChange={setRating}
          disabled={!allWatched}
        />
      )}

      {trial.kind === "pairwise" && (
        <div className="choice-row">
          {trial.videos.map((v) => (
            <button
              key={v.slot}
              type="button"
              className={choice === v.slot ? "choice-btn selected" : "choice-btn"}
              disabled={!allWatched}
              onClick={() => setChoice(v.slot)}
            >
              {SLOT_LABELS[v.slot] ?? v.slot}
            </button>
          ))}
          {trial.allow_tie && (
            <button
              type="button"
              className={choice === "tie" ? "choice-btn selected" : "choice-btn"}
              disabled={!allWatched}
              onClick={() => setChoice("tie")}
            >
              They are equal
            </button>
          )}
        </div>
      )}

      {trial.kind === "style_choice" && (
        <div className="option-list">
          {(trial.options ?? []).map((opt) => (
            <label
              key={opt}
              className={choice === opt ? "option-item selected" : "option-item"}
            >
              <input
                type="radio"
                name="style-choice"
                checked={choice === opt}
                disabled={!allWatched}
                onChange={() => setChoice(opt)}
              />
              {opt}
            </label>
          ))}
        </div>
      )}

      <div className="trial-footer">
        <button
          type="button"
          className="btn-primary"
          disabled={!allWatched || !answerReady || submitting}
          onClick={submit}
        >
          {submitting ? "Saving…" : "Continue"}
        </button>
      </div>
    </div>
  );
}
