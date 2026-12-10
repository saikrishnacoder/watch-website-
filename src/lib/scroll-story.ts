import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ACTS, ACT_IDS, actAt } from "./journey";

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

let lenisRef: { scrollTo: (target: number, options?: { duration?: number }) => void } | null = null;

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
  lenisRef = lenis;
  syncLenisClass(true);
  return {
    instance: lenis,
    destroy() {
      gsap.ticker.remove(tick);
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
};

/**
 * The scrub timeline. `scrub: 0.6` means the camera chases the scrollbar with a
 * short settle instead of snapping to it — the disassembly is still literally
 * tied to scroll, it just has weight. One act of the story is one screen of
 * scroll; four acts, four screens, whatever the viewport.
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

    mm.add("(prefers-reduced-motion: reduce)", () => {
      // No scrub and no pin: progress follows the scrollbar exactly, and the
      // copy is already fully present in the markup. The static layout is
      // rendered by the page, so there is nothing to pin here.
      story.scrubbing = false;
      const trigger = ScrollTrigger.create({
        trigger: track,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          story.value = self.progress;
          report(self.progress, self.progress);
        },
      });
      return () => trigger.kill();
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      story.scrubbing = true;
      const timeline = gsap.timeline({
        scrollTrigger: {
          // The stage holds itself on screen with position: sticky; the track's
          // four extra screens of height are what the scrub reads. No pin spacer
          // means the copy keeps the layout box it is drawn in.
          trigger: track,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.6,
          invalidateOnRefresh: true,
          onRefresh: (self) => {
            story.range = { start: self.start, end: self.end };
          },
          onUpdate: (self) => {
            story.raw = self.progress;
          },
        },
      });
      timeline.to(story, {
        value: 1,
        ease: "none",
        duration: 1,
        onUpdate: () => report(story.value, story.raw),
      });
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

/**
 * Copy is on the same clock as the camera: each act rises as its share of the
 * scroll begins, holds for the length of the act, and hands over at the
 * boundary. Nothing is triggered — it is all read from the scrollbar.
 */
export function createPanelTimeline(
  track: HTMLElement,
  panels: (HTMLElement | null)[],
  reduced: boolean,
) {
  registerStoryPlugins();
  if (reduced) return { destroy: () => {} };
  const context = gsap.context(() => {
    const timeline = gsap.timeline({
      scrollTrigger: {
        trigger: track,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.45,
        invalidateOnRefresh: true,
      },
    });

    // The opening act is already on screen when the page lands: it is the h1,
    // and a story that starts by showing nothing has no first frame.
    panels.forEach((panel, index) => {
      if (!panel) return;
      gsap.set(panel, { autoAlpha: index === 0 ? 1 : 0, y: index === 0 ? 0 : 46 });
    });

    ACTS.forEach((act, index) => {
      const panel = panels[index];
      if (!panel) return;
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
      // The last act holds to the end: it carries the call to action.
      if (index < ACTS.length - 1) {
        timeline.to(panel, { autoAlpha: 0, y: -34, duration: rise, ease: "none" }, act.end - rise);
      }
    });
  });
  return { destroy: () => context.revert() };
}

export { gsap, ScrollTrigger };
