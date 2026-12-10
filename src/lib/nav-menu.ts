/**
 * Where the Watches mega menu should end up after the button is clicked.
 *
 * A pointer entering the button already opens the menu, so the click that
 * follows in the same gesture must not toggle it shut again — the panel
 * would flash open and vanish. That click is consumed by staying open; the
 * next click toggles as usual. Keyboard activation never has a hover, so it
 * keeps the plain open/close toggle.
 */
export function nextMegaOpen(open: boolean, hoverOpened: boolean): boolean {
  if (hoverOpened) return true;
  return !open;
}

/**
 * Whether the bar should tuck away on this scroll position.
 *
 * It hides only while the reader is heading down the page, past the hero, with
 * the mega menu shut. Anything else — the top of the page, the way back up, an
 * open menu — keeps it on screen, so navigation is never a scroll gesture away.
 */
export function navHidesOnScroll(y: number, last: number, megaOpen: boolean): boolean {
  return !megaOpen && y > last && y > 160;
}
