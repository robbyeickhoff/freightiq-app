// Only fixed labels and counts leave this module. Never submit URLs or stop IDs.
type Road = "matrix" | "curb_matrix" | "arrival_matrix" | "directions" | "yard_permanent_geocode";
type Guidance = "guidance_leg" | "reattach" | "reroute" | "route_change";
export type Operation = Road | Guidance;
export type Outcome = "completed" | "http_error" | "unconfirmed" | "cancelled";
type Observer = {
  platform: string; build: string;
  record: (operation: Operation, outcome: Outcome, units: number) => void;
};
let current: Observer | undefined;
export function installObservation(observer: Observer) {
  current = observer;
  return () => { if (current === observer) current = undefined; };
}
export function costHints() {
  return current ? { platform: current.platform, build: current.build } : {};
}

function capture(observer: Observer | undefined, op: Operation, outcome: Outcome, units: number) {
  try { observer?.record(op, outcome, units); } catch { /* Optional measurement. */ }
}

export async function roadRequest(op: Road, units: number, request: () => Promise<Response>) {
  const observer = current;
  try {
    const result = await request();
    capture(observer, op, result.ok ? "completed" : "http_error", units);
    return result;
  } catch (error) {
    capture(observer, op, error instanceof Error && error.name === "AbortError" ? "cancelled" : "unconfirmed", units);
    throw error;
  }
}

// FreightIQ advances deliveries explicitly. Native progress updates are not new trips.
export function guidanceCounter() {
  let last: { requestId: string; stopId: string; started: boolean } | undefined;
  return (state: string, requestId: string, stopId: string) => {
    if (state === "costRecovery") {
      // Recovery restarts the current guidance after a failed reroute.
      if (last?.requestId === requestId) last.started = false;
      return;
    }
    if (state === "costReroute") {
      capture(current, "reroute", "completed", 1);
      return;
    }
    if (state !== "started" && state !== "progress") return;
    if (last?.requestId === requestId) {
      if (state === "started") {
        if (last.started) capture(current, "reattach", "completed", 1);
        last.started = true;
      }
      return;
    }
    capture(current, last?.stopId === stopId ? "route_change" : "guidance_leg", "completed", 1);
    last = { requestId, stopId, started: state === "started" };
  };
}
