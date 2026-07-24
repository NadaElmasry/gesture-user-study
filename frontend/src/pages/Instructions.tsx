export default function Instructions({ onDone }: { onDone: () => void }) {
  return (
    <div>
      <h2>Instructions</h2>
      <p className="lede">
        You will watch short clips of an animated character and answer one question per
        clip. The study has five short parts; each part explains its question before it
        starts. A few things to know:
      </p>
      <ul className="instruction-list">
        <li>
          <strong>Watch first, then rate.</strong> The answer buttons unlock only after
          you have watched every clip on the page all the way through. You may replay
          clips as often as you like.
        </li>
        <li>
          <strong>The systems are anonymous.</strong> The clips were produced by
          different computer systems. You will never be told which system made which
          clip, and clip order is randomized.
        </li>
        <li>
          <strong>Ignore finger motion.</strong> The characters&apos; fingers are not
          fully animated. Please base your judgements on the body motion — arms, torso,
          head — not the fingers.
        </li>
        <li>
          <strong>There are no right or wrong answers</strong> (except a few simple
          attention checks). Go with your honest impression.
        </li>
        <li>
          <strong>Definitions appear on every page</strong>, so you never need to
          memorize anything.
        </li>
      </ul>
      <div className="trial-footer">
        <button type="button" className="btn-primary" onClick={onDone}>
          Start practice trial
        </button>
      </div>
    </div>
  );
}
