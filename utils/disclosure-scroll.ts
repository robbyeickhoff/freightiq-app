// All offsets are relative to the scroll content, excluding the fixed back button.
export function disclosureScrollTarget(
  scrollY: number,
  viewportHeight: number,
  sectionTop: number,
  sectionBottom: number,
  inset: number,
): number | null {
  if (viewportHeight <= 0 || sectionBottom <= sectionTop) return null;
  if (sectionTop >= scrollY && sectionBottom <= scrollY + viewportHeight) return null;
  // Preserve room above the heading only when the section fits with that space.
  const spare = Math.max(0, viewportHeight - (sectionBottom - sectionTop));
  return Math.max(0, sectionTop - Math.min(inset, spare));
}
