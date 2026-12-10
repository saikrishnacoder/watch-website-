/**
 * Which page jump a key press asks for.
 *
 * Home and End are jump commands, so the smooth-scroll loop must land them at
 * once: played through its easing, a second key press arrives while the first
 * animation is still running and the page never reaches the other end. Keys
 * typed into a field keep their own meaning.
 */
export function keyJumpTarget(key: string, editingText: boolean): 0 | "end" | null {
  if (editingText) return null;
  if (key === "Home") return 0;
  if (key === "End") return "end";
  return null;
}
