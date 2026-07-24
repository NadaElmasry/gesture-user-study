import { useRef, useState } from "react";

interface Props {
  src: string;
  muted?: boolean;
  label?: string;
  onWatched: () => void;
  onReplay: () => void;
}

/**
 * Video player that must be watched to the end once before the trial's
 * rating controls unlock. Seeking ahead of the furthest-watched point is
 * snapped back until the first complete watch; replays are unrestricted
 * and counted.
 */
export default function GatedVideo({ src, muted, label, onWatched, onReplay }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const maxPlayed = useRef(0);
  const endedOnce = useRef(false);
  const [watched, setWatched] = useState(false);

  return (
    <div className="video-frame">
      {label && <div className="video-label">{label}</div>}
      <video
        ref={videoRef}
        src={src}
        controls
        muted={muted}
        preload="auto"
        playsInline
        disablePictureInPicture
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (!v.seeking && v.currentTime > maxPlayed.current) {
            maxPlayed.current = v.currentTime;
          }
        }}
        onSeeking={(e) => {
          const v = e.currentTarget;
          if (!endedOnce.current && v.currentTime > maxPlayed.current + 0.75) {
            v.currentTime = maxPlayed.current;
          }
        }}
        onPlay={() => {
          if (endedOnce.current) onReplay();
        }}
        onEnded={() => {
          if (!endedOnce.current) {
            endedOnce.current = true;
            setWatched(true);
            onWatched();
          }
        }}
      />
      <div className={watched ? "watch-badge watched" : "watch-badge"}>
        {watched ? "✓ Watched" : "Watch the full clip to continue"}
      </div>
    </div>
  );
}
