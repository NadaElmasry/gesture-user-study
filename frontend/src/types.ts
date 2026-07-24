export interface VideoRef {
  slot: string;
  url: string;
}

export type TrialKind = "single_rating" | "pairwise" | "style_match" | "style_choice";

export interface Trial {
  trial_id: string;
  block: string;
  kind: TrialKind;
  muted?: boolean;
  question: string;
  anchors?: string[];
  videos: VideoRef[];
  reference?: { url: string };
  options?: string[];
  allow_tie?: boolean;
}

export interface BlockIntro {
  title: string;
  body: string;
}

export interface Playlist {
  setup_check_video: string;
  practice: Trial;
  trials: Trial[];
  block_intros: Record<string, BlockIntro>;
  style_labels: string[];
}

export interface TrialResult {
  answer: Record<string, unknown>;
  replays: Record<string, number>;
  time_on_trial_ms: number;
}

export type Phase =
  | "consent"
  | "setup"
  | "instructions"
  | "practice"
  | "trials"
  | "demographics"
  | "debrief";
