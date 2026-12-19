import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Run the actual arrival handlers with a controlled callback queue and no GPS updates.
function handler(file, signature) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const start = source.indexOf(signature);
  assert.ok(start >= 0);
  return source.slice(start, source.indexOf('\n  }', start) + 4);
}

function run(check) {
  const cwd = mkdtempSync(join(tmpdir(), 'home-arrival-'));
  try {
    check((name, code) => writeFileSync(join(cwd, name), code),
      (bin, ...args) => execFileSync(bin, args, { cwd, stdio: 'inherit' }));
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

test('iOS ends only direct Home Base guidance on arrival', { skip: process.platform !== 'darwin' }, () => {
  const arrival = handler('../native-navigation/FreightIQNavigation.swift', '  private func reportArrival(');
  run((write, execute) => {
    write('main.swift', `
struct Stop { let id: String }
struct FreightIQNavigationRequest {
  var id = "trip", stopId = "direct:home-base", homeBase = true, preview = false
  var stops = [Stop(id: "direct:home-base")]
}
class DispatchQueue {
  static let main = DispatchQueue()
  var pending: [() -> Void] = []
  func async(_ task: @escaping () -> Void) { pending.append(task) }
}
struct Activity { func end() {} }
class View {
  var request: FreightIQNavigationRequest? = .init()
  var guidanceId: String? = "trip", reportedArrivalStopId: String?, finishedHomeRequestId: String?, selectedRoutes: String?
  var events = [String]()
  let liveActivity = Activity()
  func clearTurnNotification() {}
  func stop() { events.append("stop") }
  func emit(_ state: String, _ trip: FreightIQNavigationRequest) { events.append(state) }
  ${arrival}
  func check(_ mode: String, _ state: String) {
    if mode == "preview" { request?.preview = true }
    if mode == "ordinary" { request?.homeBase = false }
    if mode == "pickup" { request?.stopId = "pickup" }
    if mode == "multi" { request?.stops.append(Stop(id: "other")) }
    reportArrival(state, request!)
    reportArrival(state, request!)
    if mode == "superseded" { request?.id = "new" }
    while !DispatchQueue.main.pending.isEmpty { DispatchQueue.main.pending.removeFirst()() }
    let expected = mode == "home" ? ["stop", state] : (["preview","superseded"].contains(mode) ? [] : [state])
    precondition(events == expected, mode)
  }
}
for mode in ["home","preview","ordinary","pickup","multi","superseded"] {
  for state in ["arrived","arrivedNearby"] { View().check(mode, state) }
}`);
    execute('xcrun', 'swift', 'main.swift');
  });
});

test('Android ends only direct Home Base guidance on arrival', {
  skip: !process.env.PATH.split(':').some(dir => existsSync(join(dir, 'kotlinc'))),
}, () => {
  const arrival = handler('../native-navigation-android/FreightIQAndroidNavigationView.kt', '  private fun markArrival(');
  run((write, execute) => {
    write('Check.kt', `
class Stop(val id: String)
class Request {
  val id = "trip"
  var stopId = "direct:home-base"
  var homeBase = true
  var preview = false
  val stops = mutableListOf(Stop(stopId))
}
class View {
  var request: Request? = Request()
  var activeRequest = request
  var arrived = false
  var finishedHomeRequestId: String? = null
  val events = mutableListOf<String>()
  val pending = mutableListOf<() -> Unit>()
  fun clearTurnNotification() {}
  fun stop() { events.add("stop") }
  fun emit(current: Request, state: String) { events.add(state) }
  fun post(task: () -> Unit) { pending.add(task) }
  ${arrival}
  fun verify(mode: String, state: String) {
    when (mode) {
      "preview" -> request!!.preview = true
      "ordinary" -> request!!.homeBase = false
      "pickup" -> request!!.stopId = "pickup"
      "multi" -> request!!.stops.add(Stop("other"))
    }
    markArrival(state)
    markArrival(state)
    if (mode == "superseded") request = Request()
    pending.forEach { it() }
    val expected = when (mode) {
      "home" -> listOf("stop", state)
      "preview", "superseded" -> emptyList()
      else -> listOf(state)
    }
    check(events == expected) { mode }
  }
}
fun main() {
  for (mode in listOf("home","preview","ordinary","pickup","multi","superseded"))
    for (state in listOf("arrived","arrivedNearby")) View().verify(mode, state)
}`);
    execute('kotlinc', 'Check.kt', '-include-runtime', '-d', 'check.jar');
    execute('java', '-jar', 'check.jar');
  });
});
