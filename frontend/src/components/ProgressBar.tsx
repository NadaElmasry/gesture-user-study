export default function ProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <div className="progress-wrap" aria-label={`Trial ${done} of ${total}`}>
      <div className="progress-bar" style={{ width: `${(100 * done) / total}%` }} />
    </div>
  );
}
