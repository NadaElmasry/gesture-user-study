import { useState } from "react";

const FIELDS: { key: string; label: string; options: string[] }[] = [
  {
    key: "age",
    label: "Age range",
    options: ["18–24", "25–34", "35–44", "45–54", "55–64", "65+", "Prefer not to say"],
  },
  {
    key: "gender",
    label: "Gender",
    options: ["Woman", "Man", "Non-binary", "Prefer to self-describe", "Prefer not to say"],
  },
  {
    key: "english",
    label: "English proficiency",
    options: ["Native speaker", "Fluent", "Intermediate", "Basic"],
  },
  {
    key: "familiarity",
    label: "Familiarity with 3D animation, games, or motion capture",
    options: ["None", "A little", "Moderate", "High (student/professional in the area)"],
  },
  {
    key: "vision",
    label: "Normal or corrected-to-normal vision",
    options: ["Yes", "No"],
  },
  {
    key: "hearing",
    label: "Normal hearing",
    options: ["Yes", "No"],
  },
];

export default function Demographics({
  onSubmit,
  submitting,
}: {
  onSubmit: (demographics: Record<string, string>, comments: string) => void;
  submitting: boolean;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [comments, setComments] = useState("");
  const complete = FIELDS.every((f) => values[f.key]);

  return (
    <div>
      <h2>Almost done — a few questions about you</h2>
      <p className="lede">
        These answers are anonymous and used only to describe the participant group as a
        whole.
      </p>
      <div className="demo-form">
        {FIELDS.map((f) => (
          <label key={f.key} className="demo-field">
            <span>{f.label}</span>
            <select
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            >
              <option value="" disabled>
                Select…
              </option>
              {f.options.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="demo-field">
          <span>Comments about the study or the motions you saw (optional)</span>
          <textarea
            rows={4}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Anything that stood out, was confusing, or was broken…"
          />
        </label>
      </div>
      <div className="trial-footer">
        <button
          type="button"
          className="btn-primary"
          disabled={!complete || submitting}
          onClick={() => onSubmit(values, comments)}
        >
          {submitting ? "Submitting…" : "Finish study"}
        </button>
      </div>
    </div>
  );
}
