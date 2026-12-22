// The viewport already excludes the header and keyboard (KeyboardAvoidingView).
const gap = 16;

export function intelInputBounds(viewport: number, minimum: number) {
  if (viewport <= 0) return { minHeight: minimum };
  const maxHeight = Math.max(48, viewport - gap * 2);
  return { minHeight: Math.min(minimum, maxHeight), maxHeight };
}

export function intelInputScrollTarget(offset: number, viewport: number, top: number, height: number) {
  if (viewport <= 0 || height <= 0) return null;
  const bottom = top + height + gap;
  if (bottom > offset + viewport) return Math.max(0, bottom - viewport);
  if (top < offset + gap) return Math.max(0, top - gap);
  return null;
}
