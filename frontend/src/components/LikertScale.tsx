interface Props {
  anchors: string[];
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
}

export default function LikertScale({ anchors, value, onChange, disabled }: Props) {
  return (
    <div className="likert" role="radiogroup" aria-label="rating">
      {anchors.map((anchor, i) => {
        const v = i + 1;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={value === v ? "likert-option selected" : "likert-option"}
            disabled={disabled}
            onClick={() => onChange(v)}
          >
            <span className="likert-number">{v}</span>
            <span className="likert-anchor">{anchor}</span>
          </button>
        );
      })}
    </div>
  );
}
