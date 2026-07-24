import type { Playlist, TrialResult } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export function createSession(prolificPid: string | null) {
  return fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prolific_pid: prolificPid,
      user_agent: navigator.userAgent,
      screen: `${window.screen.width}x${window.screen.height}`,
    }),
  }).then((r) => json<{ session_id: string; playlist: Playlist }>(r));
}

export function getSession(sessionId: string) {
  return fetch(`/api/sessions/${sessionId}`).then((r) =>
    json<{
      session_id: string;
      playlist: Playlist;
      answered_trial_ids: string[];
      completed: boolean;
    }>(r),
  );
}

export function saveResponse(
  sessionId: string,
  trial: { trial_id: string; block: string; kind: string },
  result: TrialResult,
) {
  return fetch(`/api/sessions/${sessionId}/responses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      trial_id: trial.trial_id,
      block: trial.block,
      kind: trial.kind,
      answer: result.answer,
      replays: result.replays,
      time_on_trial_ms: result.time_on_trial_ms,
    }),
  }).then((r) => json<{ ok: boolean }>(r));
}

export function completeSession(
  sessionId: string,
  demographics: Record<string, string>,
  comments: string,
) {
  return fetch(`/api/sessions/${sessionId}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ demographics, comments }),
  }).then((r) => json<{ ok: boolean; completion_code: string }>(r));
}
