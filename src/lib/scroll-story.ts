import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ACTS, ACT_IDS, actAt } from "./journey";
import { keyJumpTarget } from "./scroll-keys";

/**
 * One scroll story per page.
 *
 * Lenis smooths the wheel, GSAP's ScrollTrigger owns the timeline, and the two
 * are joined by driving Lenis from the GSAP ticker so there is a single clock.
 * The 3D stage never listens to the scrollbar itself: it reads `story.value`,
 * which the scrub timeline moves, so camera, light and copy share one progress
 * number and cannot drift apart.
 */

export { story } from "./story-state";
import { story } from "./story-state";

let lenisRef: {
  scrollTo: (target: number, options?: { duration?: number; immediate?: boolean }) => void;
} | null = null;

/** Jump straight to an act — the rail is navigation, not decoration. */
export function scrollToAct(index: number) {
  const { start, end } = story.range;
  if (end <= start) return;
  const act = ACTS[Math.min(ACTS.length - 1, Math.max(0, index))];
  // Land a quarter into the act: its first frame is the fade-in, and arriving
  // on top of a panel that is still transparent reads as a broken link.
  const into = act.start + (act.end - act.start) * 0.25;
  const y = start + into * (end - start);
  if (lenisRef) {
    lenisRef.scrollTo(y, { duration: 1 });
  } else {
    window.scrollTo({ top: y, behavior: "smooth" });
  }
}

let registered = false;

export function registerStoryPlugins() {
  if (registered) return;
  gsap.registerPlugin(ScrollTrigger);
  registered = true;
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lenis writes two classes the stylesheet needs to settle native scrolling. */
function syncLenisClass(on: boolean) {
  const root = document.documentElement;
  root.classList.toggle("lenis", on);
  root.classList.toggle("lenis-smooth", on);
}

export function createLenis() {
  // Reduced motion means the scrollbar, not a simulation of it.
  if (prefersReduced()) return null;
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 1, smoothWheel: true });
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  lenis.on("scroll", ScrollTrigger.update);
  // Home and End land immediately: eased, they race each other and the page
  // never arrives at the other end.
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const editingText = Boolean(
      target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)),
    );
    const jump = keyJumpTarget(event.key, editingText);
    if (jump === null) return;
    event.preventDefault();
    lenis.scrollTo(jump === "end" ? document.documentElement.scrollHeight : jump, {
      immediate: true,
    });
  };
  window.addEventListener("keydown", onKey);
  lenisRef = lenis;
  syncLenisClass(true);
  return {
    instance: lenis,
    destroy() {
      gsap.ticker.remove(tick);
      window.removeEventListener("keydown", onKey);
      if (lenisRef === lenis) lenisRef = null;
      lenis.destroy();
      syncLenisClass(false);
    },
  };
}

export type StoryHandle = {
  destroy: () => void;
  refresh: () => void;
};

type StoryOptions = {
  /** Called when the active act changes, so the rail and copy can react. */
  onAct?: (index: number) => void;
  /** Called every scrub frame with the smoothed progress. */
  onProgress?: (value: number) => void;
  /** The four act panels, in order. They are tweened on the same timeline. */
  panels?: (HTMLElement | null)[];
  /** The closing call to action. It resolves at the end of the same timeline. */
  finale?: HTMLElement | null;
};

/**
 * The scrub timeline.
 *
 * There is one timeline and one clock: the camera number, each act's copy and
 * the closing call to action are all tweens of the same scrubbed timeline, so
 * the copy cannot arrive on a different easing from the lens, and the finale
 * cannot fire as a state change while the watch is still turning. `scrub: 0.6`
 * means the story chases the scrollbar with a short settle instead of snapping
 * to it — the disassembly is still literally tied to scroll, it just has weight.
 * One act of the story is one screen of scroll; four acts, four screens.
 */
export function createStoryTimeline(
  track: HTMLElement,
  options: StoryOptions = {},
): StoryHandle {
  registerStoryPlugins();
  const context = gsap.context(() => {
    const mm = gsap.matchMedia();

    const report = (value: number, raw: number) => {
      story.raw = raw;
      const act = actAt(value);
      const index = ACT_IDS.indexOf(act.id);
      if (index !== story.act) {
        story.act = index;
        options.onAct?.(index);
      }
      // The closing call to action is live from the frame it starts resolving,
      // decided here, on the same progress as the camera — not from a read-back
      // of a tween's opacity, which lags a scrub by design.
      options.finale?.classList.toggle("is-live", value >= 0.865);
      options.onProgress?.(value);
    };

    // Desktop and phone get the same timeline; only the camera path and the
    // copy offsets differ, which the stage and the panels decide themselves.
    mm.add("(min-width: 768px)", () => {
      story.path = "wide";
    });
    mm.add("(max-width: 767px)", () => {
      story.path = "narrow";
    });

    /**
     * One timeline, built twice: reduced motion scrubs with no settle and no
     * smooth scroll, everything else glides. In both cases the panels and the
     * finale are tweens of it, at their own positions on the same progress.
     */
    const build = (scrub: number | boolean) => {
      const panels = options.panels ?? [];
      const finale = options.finale ?? null;

      const timeline = gsap.timeline({
        scrollTrigger: {
          // The stage holds itself on screen with position: sticky; the track's
          // four extra screens of height are what the scrub reads. No pin spacer
          // means the copy keeps the layout box it is drawn in.
          trigger: track,
          start: "top top",
          end: "bottom bottom",
          scrub,
          invalidateOnRefresh: true,
          onRefresh: (self) => {
            story.range = { start: self.start, end: self.end };
          },
          onUpdate: (self) => {
            story.raw = self.progress;
          },
        },
      });

      timeline.to(
        story,
        {
          value: 1,
          ease: "none",
          duration: 1,
          onUpdate: () => report(story.value, story.raw),
        },
        0,
      );

      // Copy rides the same tween list: each act rises as its share of the
      // scroll begins, holds for the length of the act, hands over at the
      // boundary. The opening act is already on screen when the page lands — it
      // is the h1, and a story that starts by showing nothing has no first frame.
      panels.forEach((panel, index) => {
        if (!panel) return;
        const act = ACTS[index];
        if (!act) return;
        gsap.set(panel, { autoAlpha: index === 0 ? 1 : 0, y: index === 0 ? 0 : 46 });
        const span = act.end - act.start;
        const rise = Math.min(0.055, span * 0.22);
        const hold = Math.max(0.001, span - rise * 2);
        if (index > 0) {
          timeline.fromTo(
            panel,
            { autoAlpha: 0, y: 46 },
            { autoAlpha: 1, y: 0, duration: rise, ease: "none" },
            act.start,
          );
        }
        timeline.to(panel, { autoAlpha: 1, duration: hold, ease: "none" }, act.start + rise);
        if (index < ACTS.length - 1) {
          timeline.to(
            panel,
            { autoAlpha: 0, y: -34, duration: rise, ease: "none" },
            act.end - rise,
          );
        }
      });

      // The closing shot. The call to action resolves over the last half screen
      // of the pull-back, in the same tween list as the camera, so it arrives
      // with the light sweep rather than after it.
      if (finale) {
        gsap.set(finale, { autoAlpha: 0, y: 22 });
        timeline.to(
          finale,
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.07,
            ease: "none",
          },
          0.87,
        );
      }

      return timeline;
    };

    mm.add("(prefers-reduced-motion: reduce)", () => {
      // No smooth scroll and no settle: progress still follows the scrollbar
      // exactly, so the copy and the call to action stay on their marks when a
      // visitor has asked the page for the motion anyway.
      story.scrubbing = false;
      const timeline = build(true);
      return () => {
        timeline.scrollTrigger?.kill();
        timeline.kill();
      };
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      story.scrubbing = true;
      const timeline = build(0.6);
      return () => {
        timeline.scrollTrigger?.kill();
        timeline.kill();
      };
    });

    return () => mm.revert();
  });

  // Fonts and images change the height of the track; the trigger must follow.
  const refresh = () => ScrollTrigger.refresh();
  if (document.fonts?.ready) void document.fonts.ready.then(refresh);
  const onLoad = () => refresh();
  window.addEventListener("load", onLoad);

  return {
    destroy() {
      window.removeEventListener("load", onLoad);
      context.revert();
      story.value = 0;
      story.raw = 0;
      story.act = 0;
      story.range = { start: 0, end: 0 };
    },
    refresh,
  };
}

export { gsap, ScrollTrigger };
