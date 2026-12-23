const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const { AuthClient, isAuthRetryableFetchError } = require("@supabase/auth-js");
const { createStartupRecovery, protectedDriverId, temporaryServerStatus } = require("../utils/offline-session.ts");
const origin = "https://offline.invalid";
const id = "00000000-0000-4000-8000-000000000001";
const root = readFileSync("app/_layout.tsx", "utf8");
// Run the real startup and reconnect decisions without mounting native views.
function execute(start, end, env, tail) {
  env = { temporaryServerStatus, ...env };
  const a = root.indexOf(start),
    b = root.indexOf(end, a);
  assert.ok(a >= 0 && b > a);
  const js = ts.transpile(
    root.slice(
      root.indexOf("function rejectedAccount"),
      root.indexOf("const ONBOARDING_SEEN_KEY"),
    ) +
      root.slice(a, b) +
      tail,
    { target: ts.ScriptTarget.ES2022 },
  );
  return Function(...Object.keys(env), "return (async()=>{" + js + "})()")(...Object.values(env));
}
const noop = () => {};
const ref = () => ({ current: null });
for (const os of ["ios", "android"])
  for (const scenario of [
    "warm",
    "refused",
    "expired",
    "valid",
    "missing",
    "invalid",
    "incomplete",
    "revoked",
    "profile transport",
    "online",
    ...["expired", "warm", "valid", "profile transport"].flatMap(mode =>
      [408, 429, 500, 502, 503, 504, 400, 401, 403].map(status => ({ mode, status }))),
  ]) {
    const { mode, status } = typeof scenario === "string" ? { mode: scenario } : scenario;
    const denial = [400, 401, 403].includes(status);
    test(os + " startup " + mode + (status ? " HTTP " + status : ""), async (t) => {
      let online = mode === "online" || mode === "warm" || mode === "refused",
        screen,
        locked = false,
        loaded,
        checks = 0,
        rejected = mode === "invalid";
      const report = console.error;
      t.mock.method(console, "error", (error, ...args) => {
        if (!isAuthRetryableFetchError(error)) report(error, ...args);
      });
      const now = Date.now;
      let offset = 0;
      t.mock.method(Date, "now", () => now() + offset);
      const session = {
        user: { id },
        expires_at:
          Math.floor(now() / 1000) +
          (["valid", "profile transport", "warm", "refused"].includes(mode) ? 3600 : -10),
        refresh_token: "fixture",
        access_token: "synthetic",
      };
      const db = new Map();
      if (mode !== "missing") db.set("key", JSON.stringify(session));
      const startupRecovery = createStartupRecovery(origin);
      startupRecovery.subscribe((driver) => {
        loaded = driver;
      });
      let failures = 0;
      t.mock.method(globalThis, "fetch", async (url) => {
        const profile = String(url).startsWith(origin + "/rest/v1/profiles?");
        if (status && !online && profile === (mode === "profile transport")) {
          failures++;
          offset += 31000;
          return Response.json(status === 400
            ? { msg: "Invalid Refresh Token: Refresh Token Not Found", error_code: "refresh_token_not_found" }
            : { message: "simulated server response", code: "" },
            { status, headers: status === 429 ? { "Retry-After": "120" } : {} });
        }
        if (profile) return Response.json([{ username: "test", tractor_type: "test" }]);
        if (mode === "refused" && String(url).endsWith("/user"))
          return Response.json({ msg: "user rejected" }, { status: 403 });
        if (rejected)
          return Response.json(
            {
              error_code: "refresh_token_not_found",
              msg: "Invalid Refresh Token: Refresh Token Not Found",
            },
            { status: 400 },
          );
        if (!online && mode !== "profile transport") {
          offset += 31000; // advance past SDK retry budget without waiting in wall time
          throw new TypeError("Network request failed");
        }
        return Response.json(
          String(url).includes("/token")
            ? { ...session, expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600 }
            : session.user,
        );
      });
      const auth = new AuthClient({
        url: origin + "/auth/v1",
        storageKey: "key",
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        storage: {
          getItem: (k) => db.get(k) ?? null,
          setItem: (k, v) => db.set(k, v),
          removeItem: (k) => db.delete(k),
        },
        fetch: async (...args) => {
          const before = offset;
          try {
            return await startupRecovery.fetch(...args);
          } finally {
            // A locally deferred renewal never reaches the mock server.
            if (status === 429 && offset === before && !online) offset += 31000;
          }
        },
      });
      t.after(() => auth.stopAutoRefresh());
      const env = {
        supabase: { auth },
        startupRecovery,
        readProtectedDriverId: async () => protectedDriverId(db.get("key")),
        Platform: { OS: os },
        Linking: { getInitialURL: async () => null },
        ONBOARDING_SEEN_KEY: "seen",
        AsyncStorage: {
          removeItem: async () => {},
          getItem: async (k) => (k === id && mode === "incomplete" ? null : "true"),
        },
        isAuthRetryableFetchError,
        completedProfileKey: (x) => x,
        clearOfflinePrivateNotesForOtherAccount: async () => {},
        stopPriorDrivingAccount: noop,
        clearInvalidStoredSession: () => auth.signOut({ scope: "local" }),
        isInvalidStoredSessionError: (e) => /invalid refresh token/i.test(e?.message),
        setInitialRouteName: (x) => (screen = x),
        offlineStartupUserIdRef: ref(),
        appLockUserIdRef: ref(),
        isAppLockEnabledRef: ref(),
        appLockBackgroundTimeoutRef: ref(),
        getAppLockEnabled: async (x) => {
          assert.equal(x, id);
          checks++;
          return true;
        },
        getAppLockBackgroundTimeout: async () => 60000,
        setIsAppLocked: (b) => (locked = b),
        setAppLockUserId: noop,
        setIsAppLockEnabled: noop,
        routeSignedInUser: async () => {
          if (!online && mode === "profile transport") throw { code: "" };
          return "(tabs)";
        },
        AppState: { currentState: "active" },
        router: { replace: (path) => (screen = path) },
      };
      if (status && mode === "profile transport") {
        const { PostgrestClient } = require("@supabase/postgrest-js");
        const rest = new PostgrestClient(origin + "/rest/v1", { fetch: startupRecovery.fetch, retry: false });
        env.supabase.from = rest.from.bind(rest);
        env.AsyncStorage.setItem = async () => {};
        env.routeSignedInUser = await execute("const routeSignedInUser = useCallback(",
          "useEffect(() => {", { ...env, useCallback: fn => fn }, "return routeSignedInUser;");
      }
      const { data } = auth.onAuthStateChange((e, s) => {
        startupRecovery.observe(e, s?.user.id ?? null);
        if (e === "SIGNED_OUT") {
          loaded = null;
          env.offlineStartupUserIdRef.current = null;
          screen = "/auth";
        }
      });
      t.after(() => data.subscription.unsubscribe());
      await execute(
        "let mounted = true;",
        "void resolveInitialRoute();",
        env,
        "await resolveInitialRoute();",
      );
      const blocked = (denial && mode !== "warm") || ["invalid", "missing", "incomplete", "refused"].includes(mode);
      assert.equal(screen, blocked ? "auth" : "(tabs)");
      assert.equal(locked, !blocked);
      assert.equal(checks, blocked ? 0 : 1);
      if (blocked && denial) {
        assert.ok(failures);
        assert.equal(db.has("key"), mode === "profile transport" || (mode === "valid" && status === 400));
        return;
      }
      if (blocked || mode === "online") {
        assert.equal(loaded, ["invalid", "refused"].includes(mode) ? null : undefined);
        return;
      }
      if (mode === "warm") {
        online = false;
        let resume;
        Object.assign(env, {
          AppState: {
            addEventListener: (_, fn) => {
              resume = fn;
            },
          },
          backgroundStartedAtRef: ref(),
          setIsAppContentCovered: noop,
          readDrivingAlerts: async () => ({}),
        });
        await execute(
          "const subscription = AppState.addEventListener",
          "return () => subscription.remove();",
          env,
          "",
        );
        locked = false;
        resume("background");
        offset += 3700000;
        resume("active");
        await new Promise(setImmediate);
        if (denial) {
          assert.equal(screen, "/auth");
          assert.equal(db.has("key"), false);
          return;
        }
        assert.equal(screen, "(tabs)");
        assert.equal(locked, true);
        assert.ok(db.has("key"));
        if (status) {
          assert.ok(failures);
          offset += 120001;
          online = true;
          assert.equal((await auth.getSession()).data.session.user.id, id);
          assert.ok(JSON.parse(db.get("key")).expires_at > Date.now() / 1000);
        }
        return;
      }
      assert.equal(loaded, id);
      assert.ok(db.has("key"));
      env.appLockUserId = id;
      const check = () =>
        execute(
          "const id = offlineStartupUserIdRef.current;",
          "const timer = setInterval",
          env,
          "await recheck();",
        );
      await check();
      assert.equal(screen, "(tabs)");
      if (status === 429) assert.equal(failures, 1);
      if (status) {
        assert.ok(failures);
        offset += 120001;
      }
      online = true;
      rejected = mode === "revoked";
      await check();
      assert.equal(env.offlineStartupUserIdRef.current, null);
      assert.equal(screen, rejected ? "/auth" : "(tabs)");
      assert.equal(db.has("key"), !rejected);
      assert.equal(locked, true);
    });
  }
test("unreadable or incomplete storage cannot identify a driver", () => {
  for (const value of [
    null,
    "",
    "bad",
    "{}",
    JSON.stringify({ user: { id } }),
    JSON.stringify({ user: { id: "bad" }, expires_at: 1, access_token: "a", refresh_token: "b" }),
  ])
    assert.equal(protectedDriverId(value), null);
});
test("transport failure releases local startup while SDK is still retrying", async (t) => {
  const recovery = createStartupRecovery(origin);
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Network request failed");
  });
  const pending = Promise.withResolvers();
  const waiting = recovery.wait(pending.promise);
  await assert.rejects(recovery.fetch(origin + "/auth/v1/token?grant_type=refresh_token"));
  assert.equal(await waiting, null);
  pending.resolve("finished");
  assert.equal(await recovery.wait(pending.promise), "finished");
});

for (const os of ["ios", "android"]) {
  test(os + " account update during guidance preserves lock and pending verification", async (t) => {
    const auth = new AuthClient({
      url: origin + "/auth/v1",
      storageKey: "key",
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => key === "key" ? JSON.stringify({
          user: { id },
          access_token: "synthetic",
          refresh_token: "fixture",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        }) : null,
        setItem: noop,
        removeItem: noop,
      },
      fetch: async (url, init) => {
        assert.equal(String(url), origin + "/auth/v1/user");
        assert.equal(init.method, "PUT");
        return Response.json({ id, user_metadata: { updated: true } });
      },
    });
    await auth.initialize();
    const events = [];
    const listener = await authListener("/active-navigation", {
      Platform: { OS: os },
      isAppLockEnabledRef: { current: true },
      routeSignedInUser: async () => {
        throw { code: "", message: "offline" };
      },
    });
    const { data } = auth.onAuthStateChange((event, session) => {
      events.push(event);
      listener.callback(event, session);
    });
    t.after(() => data.subscription.unsubscribe());
    const { error } = await auth.updateUser({ data: { updated: true } });
    assert.equal(error, null);
    await new Promise(setImmediate);
    assert.ok(events.includes("USER_UPDATED"));
    if (listener.delayed) {
      listener.delayed();
      await new Promise(setImmediate);
    }
    assert.equal(listener.cleared, false);
    assert.deepEqual(listener.routes, []);
    assert.equal(listener.delayed, undefined);
    assert.equal(listener.env.appLockUserIdRef.current, id);
    assert.equal(listener.env.offlineStartupUserIdRef.current, id);
    assert.equal(listener.env.authRevision.current, 0);
  });
}

async function authListener(pathname = "/active-navigation", overrides = {}) {
  let callback,
    delayed,
    cleared = false;
  const routes = [];
  const env = {
    traceNavigation: noop,
    supabase: {
      auth: {
        onAuthStateChange(fn) {
          callback = fn;
          return { data: {} };
        },
      },
    },
    pathname,
    authRevision: { current: 0 },
    appLockUserIdRef: { current: id },
    offlineStartupUserIdRef: { current: id },
    clearOfflinePrivateNotesForOtherAccount: async () => {},
    clearOfflinePrivateNotes: async () => {},
    stopPriorDrivingAccount: noop,
    isAppLockEnabledRef: ref(),
    appLockBackgroundTimeoutRef: ref(),
    DEFAULT_APP_LOCK_BACKGROUND_TIMEOUT_MS: 10,
    setAppLockUserId: noop,
    setIsAppLockEnabled: noop,
    setIsAppLocked: (b) => (cleared = !b),
    setIsAppContentCovered: noop,
    router: { replace: (x) => routes.push(x) },
    setTimeout: (fn) => (delayed = fn),
    getAppLockEnabled: async () => true,
    getAppLockBackgroundTimeout: async () => 10,
    routeSignedInUser: async () => "(tabs)",
    ...overrides,
  };
  await execute("const { data: authSubscription }", "return () => {", env, "");
  return {
    callback, routes, env,
    get cleared() { return cleared; },
    get delayed() { return delayed; },
  };
}

test("same-driver sign-in preserves guidance and lock, signed-out cancels an older switch", async () => {
  const listener = await authListener();
  const { callback, routes, env } = listener;
  callback("SIGNED_IN", { user: { id } });
  assert.equal(listener.cleared, false);
  assert.equal(listener.delayed, undefined);
  callback("SIGNED_IN", { user: { id: "another" } });
  callback("SIGNED_OUT", null);
  listener.delayed();
  await new Promise(setImmediate);
  assert.equal(env.offlineStartupUserIdRef.current, null);
  assert.equal(env.appLockUserIdRef.current, null);
  assert.deepEqual(routes, ["/auth"]);
});

test("same-driver update outside offline startup keeps guidance and App Lock", async () => {
  const listener = await authListener();
  listener.env.offlineStartupUserIdRef.current = null;
  listener.callback("USER_UPDATED", { user: { id } });
  assert.equal(listener.delayed, undefined);
  assert.equal(listener.cleared, false);
  assert.deepEqual(listener.routes, []);
});

test("explicit login and driver changes still resolve the incoming profile", async () => {
  for (const [path, incoming] of [["/auth", id], ["/active-navigation", "another"]]) {
    const listener = await authListener(path);
    listener.callback("SIGNED_IN", { user: { id: incoming } });
    listener.delayed();
    await new Promise(setImmediate);
    assert.equal(listener.env.appLockUserIdRef.current, incoming);
    assert.equal(listener.env.offlineStartupUserIdRef.current, null);
    assert.deepEqual(listener.routes, ["/(tabs)/(map)"]);
  }
});

test("password recovery keeps control until explicit logout", async () => {
  const listener = await authListener("/update-password");
  listener.callback("USER_UPDATED", { user: { id } });
  assert.equal(listener.delayed, undefined);
  listener.callback("SIGNED_OUT", null);
  assert.deepEqual(listener.routes, ["/auth"]);
});

test("an unsuccessful logout leaves downloaded work intact", async () => {
  const settings = readFileSync("app/(tabs)/profile/settings.tsx", "utf8");
  const js = ts.transpile(
    settings.slice(
      settings.indexOf("async function logOut()"),
      settings.indexOf("async function openPrivacyPolicy()"),
    ),
    { target: ts.ScriptTarget.ES2022 },
  );
  const calls = [];
  const clear = async (id) => calls.push(id);
  const env = {
    routeUserId: id,
    supabase: { auth: { signOut: async () => ({ error: Error("offline") }) } },
    stopDrivingAlerts: clear,
    clearOfflineStopSnapshots: clear,
    clearAppLockPreference: clear,
    clearStoredTodayRoute: clear,
    Alert: { alert: (x) => calls.push(x) },
    router: { replace: (x) => calls.push(x) },
  };
  const run = () => Function(...Object.keys(env), js + ";return logOut()")(...Object.values(env));
  await run();
  assert.deepEqual(calls, ["Logout failed"]);
  calls.length = 0;
  env.supabase.auth.signOut = async () => ({ error: null });
  await run();
  assert.deepEqual(calls, [id, id, id, id, "Logged out", "/auth"]);
});

for (const os of ["ios", "android"]) {
  test(os + " slow startup shares a single deadline and guards late decisions", async () => {
    const modes = ["session", "user", "profile", "refused", "switched", "unverified", "incomplete", "profile denied", "profile switched", "profile busy"];
    await Promise.all(modes.map(async mode => {
      const pending = Promise.withResolvers();
      const recovery = createStartupRecovery(origin);
      const screens = [];
      const deadlines = [];
      let locked, loaded, cleared = false;
      recovery.subscribe(driver => { loaded = driver; });
      const session = { data: { session: { user: { id } } }, error: null };
      const valid = { data: { user: { id } }, error: null };
      const env = {
        Platform: { OS: os },
        Linking: { getInitialURL: async () => null },
        ONBOARDING_SEEN_KEY: "seen",
        AsyncStorage: {
          getItem: async k => mode === "unverified" && k === id ? null : "true",
          removeItem: async () => {},
        },
        startupRecovery: {
          ...recovery,
          withinDeadline(request, deadline) {
            deadlines.push(deadline);
            return recovery.withinDeadline(request, deadline);
          },
        },
        supabase: { auth: {
          getSession: async () => mode === "session" ? pending.promise : session,
          getUser: async () => (mode.startsWith("profile") || mode === "incomplete") ? valid : pending.promise,
        } },
        routeSignedInUser: () => pending.promise,
        authRevision: { current: 0 },
        readProtectedDriverId: async () => id,
        completedProfileKey: x => x,
        isAuthRetryableFetchError,
        isInvalidStoredSessionError: () => false,
        clearInvalidStoredSession: async () => { cleared = true; },
        clearOfflinePrivateNotesForOtherAccount: async () => {},
        stopPriorDrivingAccount: noop,
        setInitialRouteName: x => screens.push(x),
        offlineStartupUserIdRef: ref(),
        appLockUserIdRef: ref(),
        isAppLockEnabledRef: ref(),
        appLockBackgroundTimeoutRef: ref(),
        getAppLockEnabled: async () => true,
        getAppLockBackgroundTimeout: async () => 60000,
        setIsAppLocked: b => { locked = b; },
        setAppLockUserId: noop, setIsAppLockEnabled: noop,
      };
      const start = Date.now();
      await execute("let mounted = true;", "void resolveInitialRoute();", env, "await resolveInitialRoute();");
      assert.equal(new Set(deadlines).size, 1);
      assert.ok(deadlines[0] >= start + 3000);
      assert.ok(Date.now() >= deadlines[0] - 5);
      if (mode === "unverified") {
        assert.deepEqual(screens, ["auth"]);
        assert.equal(loaded, undefined);
        pending.resolve(valid);
        return;
      }
      assert.equal(locked, true);
      assert.equal(loaded, id);
      assert.deepEqual(screens, ["(tabs)"]);
      if (mode === "switched" || mode === "profile switched") {
        env.authRevision.current++;
        recovery.observe("SIGNED_IN", "other");
      }
      if (["refused", "switched"].includes(mode)) {
        pending.resolve({ error: { status: 403 }, data: { user: null } });
      } else if (mode.startsWith("profile ")) {
        pending.reject({ status: mode === "profile busy" ? 500 : 403 });
      } else if (mode === "incomplete") pending.resolve("setup-profile");
      else if (mode === "profile") pending.resolve("(tabs)");
      else pending.resolve(mode === "session" ? session : valid);
      await new Promise(setImmediate);
      assert.equal(cleared, mode === "refused");
      assert.deepEqual(screens, ["refused", "profile denied"].includes(mode) ? ["(tabs)", "auth"] :
        mode === "incomplete" ? ["(tabs)", "setup-profile"] : ["(tabs)"]);
      assert.equal(locked, true);
    }));
  });

  test(os + " twelve hours of offline resumes, repeated renewals and reconnection", async t => {
    let now = Date.now(), online = true, attempts = 0, resume, locked = false;
    t.mock.method(Date, "now", () => now);
    const report = console.error;
    t.mock.method(console, "error", (e, ...args) => {
      if (!isAuthRetryableFetchError(e)) report(e, ...args);
    });
    const session = () => ({
      user: { id }, expires_at: Math.floor(now / 1000) + 3600,
      access_token: "synthetic", refresh_token: "fixture", expires_in: 3600,
    });
    const db = new Map([["key", JSON.stringify(session())]]);
    const auth = new AuthClient({
      url: origin + "/auth/v1", storageKey: "key", persistSession: true,
      autoRefreshToken: false, detectSessionInUrl: false,
      storage: {
        getItem: k => db.get(k) ?? null,
        setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k),
      },
      fetch: async () => {
        if (!online) {
          attempts++;
          now += 31000; // Advance beyond this retry window.
          throw new TypeError("Network request failed");
        }
        return Response.json(session());
      },
    });
    await auth.initialize();
    const events = [], screens = [];
    const recovery = createStartupRecovery(origin);
    recovery.subscribe(noop);
    const { data } = auth.onAuthStateChange((event, s) => {
      events.push(event);
      recovery.observe(event, s?.user.id);
    });
    t.after(() => data.subscription.unsubscribe());
    const env = {
      traceNavigation: noop, supabase: { auth }, Platform: { OS: os }, pathname: "/active-navigation",
      AppState: { addEventListener: (_, fn) => { resume = fn; } },
      backgroundStartedAtRef: ref(), appLockBackgroundTimeoutRef: { current: 60000 },
      appLockUserIdRef: { current: id }, isAppLockEnabledRef: { current: true },
      offlineStartupUserIdRef: ref(), authRevision: { current: 0 },
      setIsAppLocked: b => { locked = b; }, setIsAppContentCovered: noop,
      router: { replace: p => screens.push(p) }, readDrivingAlerts: async () => ({ session: null }),
      clearOfflinePrivateNotesForOtherAccount: async () => {},
    };
    await execute("const { data: authSubscription }", "return () => {", env, "");
    await execute("const subscription = AppState.addEventListener", "return () => subscription.remove();", env, "");
    await new Promise(setImmediate);
    const start = now;
    for (let minute = 5; minute <= 720; minute += 5) {
      locked = false;
      resume("background");
      online = minute % 90 === 0;
      now = start + minute * 60000;
      resume("active");
      await new Promise(setImmediate);
      assert.ok(locked);
      assert.equal(recovery.localDriver(), id);
      assert.equal(protectedDriverId(db.get("key")), id);
      assert.deepEqual(screens, []);
    }
    assert.ok(attempts >= 8);
    assert.equal(events.filter(e => e === "TOKEN_REFRESHED").length, 8);
    assert.ok(!events.includes("SIGNED_OUT"));
  });
}

for (const [path, method] of [
  ["/auth/v1/token?grant_type=refresh_token", "POST"],
  ["/auth/v1/user", "GET"],
  ["/rest/v1/profiles?select=username%2Ctractor_type&id=eq.test", "GET"],
]) {
  test("Retry-After limits only " + path, async t => {
    let now = Date.UTC(2026, 11, 22);
    t.mock.method(Date, "now", () => now);
    const recovery = createStartupRecovery(origin);
    const url = origin + path;
    const request = () => recovery.fetch(url, { method });
    let calls = 0;
    t.mock.method(globalThis, "fetch", async (input, init) => {
      if (input !== url || init.method !== method) return new Response(null, { status: 403 });
      calls++;
      const wait = [null, "120", new Date(now + 60000).toUTCString(), "invalid"][calls];
      return wait ? new Response(null, { status: 429, headers: { "Retry-After": wait } })
        : new Response(null, { status: 401 });
    });
    for (const [i, delay] of [120000, 60000, 30000].entries()) {
      if (method === "POST") await assert.rejects(request(), isAuthRetryableFetchError);
      else assert.equal((await request()).status, 429);
      for (const [other, verb] of [
        [origin + "/auth/v1/logout", "POST"],
        [origin + "/auth/v1/token?grant_type=password", "POST"],
        [origin + "/auth/v1/user", "PUT"],
        [origin + "/rest/v1/profiles?select=id", "GET"],
        [url, "PATCH"],
      ]) assert.equal((await recovery.fetch(other, { method: verb })).status, 403);
      now += delay - 1;
      await assert.rejects(request(), isAuthRetryableFetchError);
      assert.equal(calls, i + 1);
      now++;
    }
    assert.equal((await request()).status, 401);
    assert.equal(calls, 4);
  });
}

test("rechecking a locally opened route respects delayed profile denial and driver changes", async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    for (const switched of [false, true]) {
      const screens = [];
      const pending = { current: id };
      const env = {
        offlineStartupUserIdRef: pending, appLockUserId: id,
        AppState: { currentState: "active" }, isAuthRetryableFetchError,
        supabase: { auth: { getUser: async () => ({ data: { user: { id } }, error: null }) } },
        routeSignedInUser: async () => {
          if (switched) pending.current = "other";
          throw { status };
        },
        router: { replace: path => screens.push(path) },
      };
      await execute("const id = offlineStartupUserIdRef.current;", "const timer = setInterval", env, "await recheck();");
      const blocked = !switched && (status === 401 || status === 403);
      assert.deepEqual(screens, blocked ? ["/auth"] : []);
      assert.equal(pending.current, switched ? "other" : blocked ? null : id);
    }
  }
});
