export function fitSequenceRuleText(value: string): string {
  const text = value.trim();
  if (text.length < 300) return text;

  // Older servers can return exactly 300 characters with the last sentence clipped.
  const prefix = text.slice(0, 300);
  const sentences = [...prefix.matchAll(/[.!?](?=\s|$)/g)];
  const last = sentences.at(-1);
  return last ? prefix.slice(0, last.index + 1) : "";
}
