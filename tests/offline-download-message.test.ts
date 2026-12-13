import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node strip-types uses explicit extensions.
import { offlineDownloadMessage, watchRouteConnection } from "../utils/offline-download-message.ts";

test("offline errors stay readable and never expose Swift implementation details", () => {
  assert.equal(offlineDownloadMessage(new Error("DOWNLOAD: undefined reason (at ExpoModulesCore/Promise.swift:65)")), "Could not download this route. Check your connection and try again.");
  assert.equal(offlineDownloadMessage(new Error("OfflineRouteException: Not enough storage. (at FreightIQNavigation.swift:65)")), "Not enough storage.");
  assert.equal(offlineDownloadMessage({ message: "Offline map resources could not be downloaded." }), "Offline map resources could not be downloaded.");
  assert.equal(offlineDownloadMessage(null), "Could not download this route. Check your connection and try again.");
});

test("a lost connection tells the driver how to start an offline download", () => {
  const error = new Error("AuthRetryableFetchError: fetch failed: The Internet connection appears to be offline.");
  assert.equal(offlineDownloadMessage(error), "Connect to the internet to download your route.");
});

test("visible download hint backs off, then stops on reconnect", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  let connected = 0;
  const stop = watchRouteConnection(async () => {
    if (++calls < 5) throw Error("offline");
  }, () => { connected++; });
  for (const delay of [3000, 6000, 12000, 15000, 15000]) {
    const before = calls;
    t.mock.timers.tick(delay - 1);
    assert.equal(calls, before);
    t.mock.timers.tick(1);
    await Promise.resolve();
    assert.equal(calls, before + 1);
  }
  assert.equal(connected, 1);
  t.mock.timers.tick(60000);
  assert.equal(calls, 5);
  stop();
});

test("leaving the screen aborts the probe and ignores a late result", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const signals: AbortSignal[] = [];
  let finish!: () => void;
  const stop = watchRouteConnection(signal => {
    signals.push(signal);
    return new Promise<void>(resolve => { finish = resolve; });
  }, () => assert.fail("cleared a newer message"), true);
  t.mock.timers.tick(0);
  stop();
  assert.equal(signals[0].aborted, true);
  finish();
  await Promise.resolve();
  t.mock.timers.tick(60000);
  assert.equal(signals.length, 1);
});
