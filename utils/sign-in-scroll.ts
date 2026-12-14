// Coordinates are relative to the visible part of the form above the keyboard.
export function signInScrollDelta(
  height: number,
  inputTop: number,
  switchBottom: number,
  margin: number,
) {
  if (height <= 0 || switchBottom <= inputTop) return 0;
  // If space is tight, keep the active input visible even on a small screen.
  const roomAbove = inputTop - margin;
  const covered = switchBottom + margin - height;
  return Math.min(roomAbove, Math.max(0, covered));
}
