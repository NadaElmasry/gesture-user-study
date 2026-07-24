import { useState } from "react";

export default function Consent({ onConsent, starting }: { onConsent: () => void; starting: boolean }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div>
      <h1>Perception of Character Motion</h1>
      <p className="lede">
        A research study on how people perceive animated character motion. The study
        takes about 15–20 minutes and involves watching short video clips (some with
        speech audio) and rating them. Please use a desktop or laptop computer with
        working audio.
      </p>

      <div className="consent-box">
        <p>
          <strong>[CONSENT DOCUMENT PLACEHOLDER]</strong>
        </p>
        <p>
          Insert the MREB-approved Letter of Information / Consent here: study purpose,
          procedures, risks and benefits, confidentiality and data handling, compensation,
          right to withdraw, investigator and ethics-board contact information.
        </p>
      </div>

      <label className="consent-check">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        I have read the information above and I consent to participate in this study.
      </label>

      <div className="trial-footer">
        <button
          type="button"
          className="btn-primary"
          disabled={!agreed || starting}
          onClick={onConsent}
        >
          {starting ? "Starting…" : "Begin"}
        </button>
      </div>
    </div>
  );
}
