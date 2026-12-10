import { useEffect, useState } from "react";

/** How long the branded wait keeps painting after the first live frame. */
export const STAGE_HANDOFF_MS = 640;

/**
 * Keeps the stage's wait state mounted long enough to fade out over the live
 * canvas, instead of being yanked the instant it reports ready. The 3D is never
 * revealed by a cut: it always crossfades from the frame that was already there.
 */
export function useStageHandoff(ready: boolean, ms = STAGE_HANDOFF_MS) {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!ready || gone) return;
    const id = window.setTimeout(() => setGone(true), ms);
    return () => window.clearTimeout(id);
  }, [ready, gone, ms]);

  return gone;
}
