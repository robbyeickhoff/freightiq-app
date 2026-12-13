export function withoutNameApostrophes(value: string): string {
  return value.replace(/['‘’]/g, "");
}
