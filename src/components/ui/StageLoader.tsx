import { useSyncExternalStore, type ReactNode } from "react";
import { readStage, subscribeStage } from "../../lib/stage-load";

/**
 * The branded wait state for a WebGL stage: a meridian dial turning on
 * transform alone, the real percentage of the load, and the phase it is in.
 *
 * It is not a curtain over the page. The hero copy is already painted and
 * crawlable underneath; this covers the empty stage only, then fades out on
 * opacity once the first frame exists. The chrome is its own layer so that a
 * stage passed as `children` keeps painting while the wait state dissolves:
 * the 3D crossfades in from the frame that was already on screen.
 */
export function StageLoader({
  still = false,
  children,
}: {
  still?: boolean;
  children?: ReactNode;
}) {
  const { percent, label, ready } = useSyncExternalStore(subscribeStage, readStage, readStage);

  return (
    <div className={`stage-loader${ready ? " is-done" : ""}`} data-still={still ? "true" : "false"}>
      <div className="stage-loader-chrome">
        <span className="stage-loader-dial" aria-hidden="true">
          <svg viewBox="0 0 100 100" role="presentation" focusable="false">
            <circle className="stage-loader-ring" cx="50" cy="50" r="45" />
            <circle className="stage-loader-meridian" cx="50" cy="50" r="45" />
            <g className="stage-loader-teeth">
              {Array.from({ length: 12 }, (_, index) => (
                <rect
                  key={index}
                  x="49.2"
                  y="2"
                  width="1.6"
                  height="9"
                  transform={`rotate(${index * 30} 50 50)`}
                />
              ))}
            </g>
            <circle className="stage-loader-hub" cx="50" cy="50" r="3" />
          </svg>
        </span>

        <p className="stage-loader-label">{label}</p>

        <div
          className="stage-loader-meter"
          role="progressbar"
          aria-label="Preparing the three-dimensional watch"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% — ${label}`}
        >
          <span style={{ transform: `scaleX(${percent / 100})` }} />
        </div>

        <p className="stage-loader-pct" aria-hidden="true">
          {percent}
          <span>%</span>
        </p>
      </div>

      {children}
    </div>
  );
}
