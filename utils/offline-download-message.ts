export const offlineRouteConnectionMessage = "Connect to the internet to download your route.";

// Native exception formatting may append implementation details. Keep the driver's message plain.
export function offlineDownloadMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message :
    error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : "";
  if (!raw || /undefined reason/i.test(raw)) return "Could not download this route. Check your connection and try again.";
  if (/internet connection appears to be offline|network request failed|failed to fetch|fetch failed|network connection was lost/i.test(raw)) return offlineRouteConnectionMessage;
  return raw.replace(/^[\w.]+:\s*/, "").replace(/\s*\(at [^\n]*\)/g, "").trim();
}

// Only the offline hint needs probing. Stop at the first successful response.
// Slow down repeated failures without overlapping requests on a weak signal.
export function watchRouteConnection(
  probe: (signal: AbortSignal) => Promise<unknown>,
  connected: () => void,
  immediate = false,
) {
  let stopped = false;
  let delay = 3_000;
  let timer: ReturnType<typeof setTimeout>;
  let pending: AbortController | undefined;
  async function check() {
    if (stopped) return;
    const controller = new AbortController();
    pending = controller;
    timer = setTimeout(() => controller.abort(), 5_000);
    let reached = false;
    try {
      await probe(controller.signal);
      reached = !controller.signal.aborted;
    } catch {
      // Expected while disconnected.
    } finally {
      clearTimeout(timer);
      pending = undefined;
    }
    if (stopped) return;
    if (reached) return connected();
    delay = Math.min(delay * 2, 15_000);
    timer = setTimeout(check, delay);
  }
  timer = setTimeout(check, immediate ? 0 : delay);
  return () => {
    stopped = true;
    clearTimeout(timer);
    pending?.abort();
  };
}
