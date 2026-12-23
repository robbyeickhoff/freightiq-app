import AsyncStorage from "@react-native-async-storage/async-storage";

// Device-local troubleshooting only. Never accept free-form data or route identifiers.
const events = [
  "startup", "foreground", "inactive", "background", "memory-warning",
  "session-renewed", "signed-out", "account-event",
  "screen-open", "screen-removed", "focused", "covered", "guidance-started",
  "user-end", "home-arrival", "native-close", "native-error", "no-active-stop",
  "stale-link", "back-blocked", "back-confirmed", "stack-back", "stack-replace",
  "stack-other", "board-open", "board-back", "board-unavailable", "board-saved",
  "board-current", "board-no-driver", "board-timeout", "route-resume",
] as const;
type Event = typeof events[number];
type Entry = { at: number; event: Event };
const valid = new Set<string>(events);
const key = "freightiq:navigation-trace:v1";
let pending = Promise.resolve();

export async function readNavigationTrace(): Promise<Entry[]> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(key)) ?? "[]");
    const now = Date.now();
    if (!Array.isArray(raw)) return [];
    return raw.filter(row => row && valid.has(row.event) && Number.isSafeInteger(row.at)
      && row.at <= now && row.at >= now - 86400000).slice(-160)
      .map(({ at, event }) => ({ at, event }));
  } catch { return []; }
}

export function traceNavigation(event: Event) {
  if (!valid.has(event)) return;
  const at = Date.now();
  pending = pending.then(async () => {
    const rows = await readNavigationTrace();
    rows.push({ at, event });
    await AsyncStorage.setItem(key, JSON.stringify(rows.slice(-160)));
  }).catch(() => undefined);
}
