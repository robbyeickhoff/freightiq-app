import { AuthRetryableFetchError } from "@supabase/supabase-js";

export function temporaryServerStatus(status?: number) {
  return status !== undefined && [408, 429, 500, 502, 503, 504].includes(status);
}

function retryTime(response: Response) {
  const value = response.headers.get("Retry-After")?.trim();
  const now = Date.now();
  if (value) {
    const until = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
    if (Number.isFinite(until) && until > now) return until;
  }
  return response.status === 429 ? now + 30_000 : 0;
}

// Only bound the caller's wait. The SDK still owns refresh and token rotation.
export async function withinDeadline<T>(request: Promise<T>, deadline: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), Math.max(0, deadline - Date.now()));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

// Local route selection only. Supabase retains exclusive control of credentials,
// refresh, server requests and SIGNED_OUT. Never synthesize an auth event.
export function protectedDriverId(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    const id = value?.user?.id;
    return typeof id === "string" &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) &&
      typeof value.access_token === "string" &&
      value.access_token.trim() &&
      typeof value.refresh_token === "string" &&
      value.refresh_token.trim() &&
      Number.isFinite(value.expires_at) &&
      value.expires_at > 0
      ? id
      : null;
  } catch {
    return null;
  }
}

export function createStartupRecovery(origin: string) {
  // One in-memory deadline per operation. Never hold login, logout or writes.
  const retryAt = { renewal: 0, verification: 0, profile: 0 };
  let notify: (() => void) | undefined;
  const disconnected = new Promise<null>((resolve) => {
    notify = () => resolve(null);
  });
  let driver: string | null = null;
  let offline = false;
  let signedOut = false;
  let listener: ((id: string) => void) | undefined;

  return {
    withinDeadline,
    // An expired session can queue several long SDK retries before getSession
    // returns. Release local startup on the first failed refresh transport.
    // Account refusals always go through the SDK.
    async fetch(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
      const url = String(input);
      const method = init?.method?.toUpperCase() ?? "GET";
      const operation = method === "POST" && url === origin + "/auth/v1/token?grant_type=refresh_token"
        ? "renewal"
        : method === "GET" && url === origin + "/auth/v1/user"
          ? "verification"
          : method === "GET" && url.startsWith(origin + "/rest/v1/profiles?") &&
              new URL(url).searchParams.get("select") === "username,tractor_type"
            ? "profile"
            : null;
      try {
        if (operation && retryAt[operation] > Date.now())
          throw new AuthRetryableFetchError("fetch failed: waiting for server retry window", 429);
        const response = await fetch(input, init);
        if (operation && temporaryServerStatus(response.status)) {
          retryAt[operation] = Math.max(retryAt[operation], retryTime(response));
          // auth-js 2.98 deletes storage before returning non-retryable refresh
          // errors. Its fetch boundary preserves the session on transport errors.
          if (operation === "renewal")
            throw new AuthRetryableFetchError("fetch failed: temporary renewal failure", response.status);
        }
        if (response.ok && url.startsWith(origin + "/auth/v1/")) offline = false;
        return response;
      } catch (error) {
        if (url.startsWith(origin + "/auth/v1/") && !init?.signal?.aborted)
          offline = true;
        if (
          notify &&
          url === origin + "/auth/v1/token?grant_type=refresh_token" &&
          (error instanceof TypeError || error instanceof AuthRetryableFetchError) &&
          !init?.signal?.aborted
        )
          notify();
        throw error;
      }
    },
    async wait<T>(session: Promise<T>): Promise<T | null> {
      if (!notify) return session;
      try {
        return await Promise.race([session, disconnected]);
      } finally {
        notify = undefined;
      }
    },
    subscribe(load: (id: string) => void) {
      listener = load;
      return () => {
        if (listener === load) listener = undefined;
      };
    },
    allowsLocalOwner(id: string) {
      return !signedOut && (!driver || driver === id);
    },
    localDriver() { return listener ? driver : null; },
    offline() { return offline; },
    observe(event: string, id: string | null) {
      if (event === "SIGNED_OUT") {
        driver = null;
        offline = false;
        signedOut = true;
      } else if (id) {
        driver = id;
        signedOut = false;
      }
    },
    restore(id: string) {
      if (signedOut || (driver && driver !== id) || !listener) return false;
      driver = id;
      offline = true;
      listener(id);
      return true;
    },
  };
}
