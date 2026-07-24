import { useState } from "react";

export default function SetupCheck({
  videoUrl,
  onDone,
}: {
  videoUrl: string;
  onDone: () => void;
}) {
  const [canSee, setCanSee] = useState(false);
  const [canHear, setCanHear] = useState(false);
  return (
    <div>
      <h2>Audio &amp; video check</h2>
      <p className="lede">
        Play the clip below. Make sure you can see the character clearly and hear the
        audio at a comfortable volume before continuing.
      </p>
      <div className="video-single">
        <div className="video-frame">
          <video src={videoUrl} controls playsInline preload="auto" />
        </div>
      </div>
      <label className="consent-check">
        <input type="checkbox" checked={canSee} onChange={(e) => setCanSee(e.target.checked)} />
        I can see the video clearly.
      </label>
      <label className="consent-check">
        <input type="checkbox" checked={canHear} onChange={(e) => setCanHear(e.target.checked)} />
        I can hear the audio clearly.
      </label>
      <div className="trial-footer">
        <button type="button" className="btn-primary" disabled={!canSee || !canHear} onClick={onDone}>
          Continue
        </button>
      </div>
    </div>
  );
}
