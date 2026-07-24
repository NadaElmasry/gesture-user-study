import { useEffect, useState } from "react";
import { completeSession, createSession, getSession, saveResponse } from "./api";
import type { Phase, Playlist, Trial, TrialResult } from "./types";
import ProgressBar from "./components/ProgressBar";
import TrialView from "./components/TrialView";
import Consent from "./pages/Consent";
import SetupCheck from "./pages/SetupCheck";
import Instructions from "./pages/Instructions";
import Demographics from "./pages/Demographics";
import Debrief from "./pages/Debrief";

const STORAGE_KEY = "user-study-state-v1";

interface Saved {
  sessionId: string;
  phase: Phase;
  trialIndex: number;
  completionCode?: string;
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [phase, setPhase] = useState<Phase>("consent");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [trialIndex, setTrialIndex] = useState(0);
  const [completionCode, setCompletionCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [introsSeen, setIntrosSeen] = useState<Set<string>>(new Set());
  const [restoring, setRestoring] = useState(true);

  // Resume a session after a refresh so ratings already given are not lost.
  useEffect(() => {
    const saved = loadSaved();
    if (!saved) {
      setRestoring(false);
      return;
    }
    getSession(saved.sessionId)
      .then((s) => {
        setSessionId(s.session_id);
        setPlaylist(s.playlist);
        setCompletionCode(saved.completionCode ?? "");
        if (s.completed) {
          setPhase("debrief");
        } else {
          const firstUnanswered = s.playlist.trials.findIndex(
            (t) => !s.answered_trial_ids.includes(t.trial_id),
          );
          setTrialIndex(firstUnanswered === -1 ? s.playlist.trials.length : firstUnanswered);
          setPhase(saved.phase === "debrief" ? "demographics" : saved.phase);
        }
      })
      .catch(() => localStorage.removeItem(STORAGE_KEY))
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    if (sessionId) {
      const saved: Saved = { sessionId, phase, trialIndex, completionCode };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    }
  }, [sessionId, phase, trialIndex, completionCode]);

  const start = async () => {
    setBusy(true);
    try {
      const pid = new URLSearchParams(window.location.search).get("PROLIFIC_PID");
      const s = await createSession(pid);
      setSessionId(s.session_id);
      setPlaylist(s.playlist);
      setPhase("setup");
    } catch (e) {
      alert(`Could not start the study. Please try again.\n${e}`);
    } finally {
      setBusy(false);
    }
  };

  const submitTrial = async (trial: Trial, result: TrialResult, isPractice: boolean) => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await saveResponse(sessionId, trial, result);
      if (isPractice) {
        setPhase("trials");
      } else {
        setTrialIndex((i) => i + 1);
      }
    } catch (e) {
      alert(`Your answer could not be saved. Please check your connection and try again.\n${e}`);
    } finally {
      setBusy(false);
    }
  };

  const finish = async (demographics: Record<string, string>, comments: string) => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await completeSession(sessionId, demographics, comments);
      setCompletionCode(res.completion_code);
      setPhase("debrief");
    } catch (e) {
      alert(`Submission failed. Please try again.\n${e}`);
    } finally {
      setBusy(false);
    }
  };

  if (restoring) {
    return (
      <main className="page">
        <div className="card">Loading…</div>
      </main>
    );
  }

  let content: React.ReactNode = null;
  let wide = false;

  if (phase === "consent") {
    content = <Consent onConsent={start} starting={busy} />;
  } else if (phase === "setup" && playlist) {
    content = <SetupCheck videoUrl={playlist.setup_check_video} onDone={() => setPhase("instructions")} />;
  } else if (phase === "instructions") {
    content = <Instructions onDone={() => setPhase("practice")} />;
  } else if (phase === "practice" && playlist) {
    const intro = playlist.block_intros["practice"];
    if (!introsSeen.has("practice")) {
      content = (
        <BlockIntro title={intro.title} body={intro.body}
          onBegin={() => setIntrosSeen((s) => new Set(s).add("practice"))} />
      );
    } else {
      content = (
        <TrialView
          key="practice"
          trial={playlist.practice}
          submitting={busy}
          onSubmit={(r) => submitTrial(playlist.practice, r, true)}
        />
      );
    }
  } else if (phase === "trials" && playlist) {
    if (trialIndex >= playlist.trials.length) {
      setPhase("demographics");
    } else {
      const trial = playlist.trials[trialIndex];
      wide = trial.kind === "pairwise" || trial.kind === "style_match";
      const intro = playlist.block_intros[trial.block];
      if (intro && !introsSeen.has(trial.block)) {
        wide = false;
        content = (
          <BlockIntro title={intro.title} body={intro.body}
            onBegin={() => setIntrosSeen((s) => new Set(s).add(trial.block))} />
        );
      } else {
        content = (
          <>
            <ProgressBar done={trialIndex} total={playlist.trials.length} />
            <p className="trial-count">
              Trial {trialIndex + 1} of {playlist.trials.length}
            </p>
            <TrialView
              key={trial.trial_id}
              trial={trial}
              submitting={busy}
              onSubmit={(r) => submitTrial(trial, r, false)}
            />
          </>
        );
      }
    }
  } else if (phase === "demographics") {
    content = <Demographics onSubmit={finish} submitting={busy} />;
  } else if (phase === "debrief") {
    content = <Debrief completionCode={completionCode} />;
  }

  return (
    <main className="page">
      <div className={wide ? "card card-wide" : "card"}>{content}</div>
    </main>
  );
}

function BlockIntro({ title, body, onBegin }: { title: string; body: string; onBegin: () => void }) {
  return (
    <div>
      <h2>{title}</h2>
      <p className="lede">{body}</p>
      <div className="trial-footer">
        <button type="button" className="btn-primary" onClick={onBegin}>
          Begin
        </button>
      </div>
    </div>
  );
}
