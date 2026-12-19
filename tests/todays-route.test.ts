import assert from "node:assert/strict";
import test from "node:test";

// prettier-ignore
// @ts-expect-error Node's strip-types test runner requires the explicit TypeScript extension.
import { startHomeBasePickup, endRouteExecution, navigateToRouteStop, startRouteExecution, arriveAtRouteStop, skipActiveRouteStop, addRouteStop, carryRouteForward, emptyTodayRoute, isRouteStale, moveUpcomingStop, parseTodayRoute, refreshRouteStopSnapshots, removeRouteStop, setRouteStopCompleted } from "../utils/todays-route.ts";

const morning = new Date("2026-08-23T08:00:00.000Z");
const later = new Date("2026-08-23T09:00:00.000Z");
const tomorrow = new Date("2026-08-24T08:00:00.000Z");

const stop = (id: string) => ({ address: `${id} Main St`, id, lat: 39, lng: -108, name: id });

test("adding during guidance immediately navigates there and preserves the interrupted route", () => {
  let route = emptyTodayRoute(morning);
  for (const id of ["A", "B", "C"]) route = addRouteStop(route, stop(id), morning).route;
  route = startRouteExecution(route, morning);
  route = arriveAtRouteStop(route, "A", "mapbox", later);
  route = moveUpcomingStop(route, "B", -1, later);
  route = addRouteStop(route, stop("D"), later).route;
  assert.equal(route.execution.activeStopId, "D");
  assert.equal(route.execution.arrival, null);
  assert.deepEqual(route.stops.map((s) => s.id), ["D", "A", "B", "C"]);
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
  assert.equal(addRouteStop(route, stop("D"), later).route, route);
  route = setRouteStopCompleted(route, "D", true, later);
  assert.equal(route.execution.activeStopId, "A");
});

test("proximity arrival survives reload without completing or advancing the stop", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  route = addRouteStop(route, stop("B"), morning).route;
  route = startRouteExecution(route, morning);
  assert.equal(arriveAtRouteStop(route, "B", "proximity", later), route);
  route = arriveAtRouteStop(route, "A", "proximity", later);
  assert.equal(route.execution.activeStopId, "A");
  assert.equal(route.stops[0].status, "upcoming");
  assert.equal(route.execution.arrival?.source, "proximity");
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
  assert.equal(arriveAtRouteStop(route, "A", "mapbox", later), route);
  assert.equal(setRouteStopCompleted(route, "A", true, later).execution.activeStopId, "B");
});

test("execution survives reopening, arrival does not complete, and skip advances", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  route = addRouteStop(route, stop("B"), morning).route;
  route = startRouteExecution(route, morning);
  route = arriveAtRouteStop(route, "A", "driver", later);
  assert.equal(route.stops[0].status, "upcoming");
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
  route = skipActiveRouteStop(route, later);
  assert.equal(route.execution.activeStopId, "B");
  assert.equal(route.execution.arrival, null);
  assert.deepEqual(
    route.stops.map((s) => s.id),
    ["B", "A"],
  );
  route = setRouteStopCompleted(route, "B", true, later);
  assert.equal(route.execution.activeStopId, "A");
  route = removeRouteStop(route, "A", later);
  assert.equal(route.execution.status, "finished");
  assert.equal(route.execution.finishedAt, later.toISOString());
});

test("a full active route refuses an addition without interrupting its destination", () => {
  let route = emptyTodayRoute(morning);
  for (let index = 0; index < 50; index++) route = addRouteStop(route, stop(String(index)), morning).route;
  route = startRouteExecution(route, morning);
  const result = addRouteStop(route, stop("extra"), later);
  assert.equal(result.status, "full");
  assert.equal(result.route, route);
  assert.equal(result.route.execution.activeStopId, "0");
});

test("legacy and invalid execution preserve the saved route", () => {
  const route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  const legacy = { ...route, version: 1, execution: undefined };
  const restored = parseTodayRoute(JSON.stringify(legacy))!;
  assert.deepEqual(restored.stops, route.stops);
  assert.equal(restored.execution.status, "draft");
  assert.equal(restored.version, 2);
  assert.deepEqual(
    parseTodayRoute(JSON.stringify({ ...route, execution: { status: "broken" } })),
    route,
  );
});

test("adds unique route stops and rejects duplicates", () => {
  const first = addRouteStop(emptyTodayRoute(morning), stop("A"), later);
  assert.equal(first.status, "added");
  const duplicate = addRouteStop(first.route, stop("A"), later);
  assert.equal(duplicate.status, "duplicate");
  assert.equal(duplicate.route.stops.length, 1);
});

test("active stop survives reorder and unrelated completion, then advances on removal", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  route = addRouteStop(route, stop("B"), morning).route;
  route = addRouteStop(route, stop("C"), morning).route;
  route = startRouteExecution(route, morning);
  route = moveUpcomingStop(route, "B", -1, later);
  assert.equal(route.execution.activeStopId, "A");
  route = setRouteStopCompleted(route, "C", true, later);
  assert.equal(route.execution.activeStopId, "A");
  route = removeRouteStop(route, "A", later);
  assert.equal(route.execution.activeStopId, "B");
  assert.equal(skipActiveRouteStop(route, later), route);
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
});

test("moves only upcoming stops and preserves completed stops", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), later).route;
  route = addRouteStop(route, stop("B"), later).route;
  route = addRouteStop(route, stop("C"), later).route;
  route = setRouteStopCompleted(route, "C", true, later);
  route = moveUpcomingStop(route, "B", -1, later);
  assert.deepEqual(
    route.stops.map(({ id }) => id),
    ["B", "A", "C"],
  );
  assert.equal(route.stops[2].status, "completed");
});

test("completion, undo, and removal preserve predictable state", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), later).route;
  route = addRouteStop(route, stop("B"), later).route;
  route = setRouteStopCompleted(route, "A", true, later);
  assert.deepEqual(
    route.stops.map(({ id }) => id),
    ["B", "A"],
  );
  route = setRouteStopCompleted(route, "A", false, later);
  assert.deepEqual(
    route.stops.map(({ id }) => id),
    ["B", "A"],
  );
  route = removeRouteStop(route, "B", later);
  assert.deepEqual(
    route.stops.map(({ id }) => id),
    ["A"],
  );
});

test("detects and deliberately carries an earlier route forward", () => {
  const route = addRouteStop(emptyTodayRoute(morning), stop("A"), later).route;
  assert.equal(isRouteStale(route, tomorrow), true);
  const carried = carryRouteForward(route, tomorrow);
  assert.equal(isRouteStale(carried, tomorrow), false);
  assert.equal(carried.stops.length, 1);
});

test("rejects malformed or duplicate persisted route state", () => {
  const route = addRouteStop(emptyTodayRoute(morning), stop("A"), later).route;
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
  assert.equal(parseTodayRoute("not json"), null);
  assert.equal(
    parseTodayRoute(JSON.stringify({ ...route, stops: [...route.stops, route.stops[0]] })),
    null,
  );
});

test("refreshes saved stop display data without changing route progress", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), later).route;
  route = setRouteStopCompleted(route, "A", true, later);
  const refreshed = refreshRouteStopSnapshots(
    route,
    [{ address: "Updated", id: "A", lat: 40, lng: -107, name: "Updated A" }],
    later,
  );
  assert.equal(refreshed.stops[0].name, "Updated A");
  assert.equal(refreshed.stops[0].status, "completed");
});


test("individual Navigate selects the destination and preserves the interrupted route", () => {
  let route = emptyTodayRoute(morning);
  for (const id of ["A", "B", "C"]) route = addRouteStop(route, stop(id), morning).route;
  route = startRouteExecution(route, morning);
  route = arriveAtRouteStop(route, "A", "mapbox", later);
  route = navigateToRouteStop(route, stop("C"), later);
  assert.equal(route.execution.activeStopId, "C");
  assert.equal(route.execution.arrival, null);
  assert.deepEqual(route.stops.map((s) => s.id), ["C", "A", "B"]);
  assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
  assert.equal(navigateToRouteStop(route, stop("C"), later), route);
  route = setRouteStopCompleted(route, "C", true, later);
  assert.equal(route.execution.activeStopId, "A");
});

test("Navigate starts a draft or new searched destination without losing other stops", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  route = navigateToRouteStop(route, stop("B"), later);
  assert.equal(route.execution.status, "active");
  assert.equal(route.execution.activeStopId, "B");
  assert.deepEqual(route.stops.map((s) => s.id), ["B", "A"]);
});


test("ending navigation preserves stops and appends new stops after a reload", () => {
  let route = emptyTodayRoute(morning);
  for (const id of ["A", "B", "C"]) route = addRouteStop(route, stop(id), morning).route;
  route = startRouteExecution(route, morning);
  route = setRouteStopCompleted(route, "A", true, later);
  route = arriveAtRouteStop(route, "B", "mapbox", later);
  const ended = endRouteExecution(route, later);
  assert.deepEqual(ended.stops, route.stops);
  assert.equal(ended.execution.status, "draft");
  assert.equal(ended.execution.activeStopId, null);
  assert.equal(ended.execution.arrival, null);
  const restored = parseTodayRoute(JSON.stringify(ended))!;
  const edited = addRouteStop(restored, stop("D"), later).route;
  assert.deepEqual(edited.stops.filter((s) => s.status === "upcoming").map((s) => s.id), ["B", "C", "D"]);
  assert.equal(startRouteExecution(edited, later).execution.activeStopId, "B");
});

test("adding a stop after finishing the route leaves it ready to start", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  route = startRouteExecution(route, morning);
  route = setRouteStopCompleted(route, "A", true, later);
  assert.equal(route.execution.status, "finished");
  assert.equal(addRouteStop(route, stop("B"), later).route.execution.status, "draft");
});

test("the first stop on an empty earlier-day route starts today's route", () => {
  const empty = emptyTodayRoute(morning);
  const first = addRouteStop(empty, stop("A"), tomorrow).route;
  assert.equal(first.date, emptyTodayRoute(tomorrow).date);
  assert.equal(isRouteStale(first, tomorrow), false);
  const second = addRouteStop(first, stop("B"), tomorrow).route;
  assert.deepEqual(second.stops.map(({ id }) => id), ["A", "B"]);
  assert.equal(isRouteStale(second, new Date("2026-08-25T08:00:00.000Z")), true);
});


test("address-only deliveries survive reload, reorder, complete and removal", () => {
  const address = { ...stop("address:38,-107"), freightIqStop: false };
  let route = addRouteStop(emptyTodayRoute(morning), stop("saved"), morning).route;
  route = addRouteStop(route, address, morning).route;
  route = parseTodayRoute(JSON.stringify(route))!;
  assert.equal(route.stops[1].freightIqStop, false);
  route = refreshRouteStopSnapshots(route, [{ ...stop("saved"), name: "Updated" }], later);
  assert.equal(route.stops[1].freightIqStop, false);
  route = moveUpcomingStop(route, address.id, -1, later);
  route = startRouteExecution(route, later);
  assert.equal(route.execution.activeStopId, address.id);
  route = setRouteStopCompleted(route, address.id, true, later);
  assert.equal(route.execution.activeStopId, "saved");
  assert.equal(route.stops.find((item) => item.id === address.id)?.status, "completed");
  route = removeRouteStop(route, address.id, later);
  assert.equal(route.stops.length, 1);
});

test("Home Base pickups keep completed deliveries and require explicit completion", () => {
  const delivery = startRouteExecution(addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route, morning);
  const finished = setRouteStopCompleted(delivery, "A", true, morning);
  for (const input of [stop("B"), stop("A"), { ...stop("address:39,-108"), freightIqStop: false }]) {
    const { status, route } = startHomeBasePickup(finished, input, later);
    assert.equal(status, "added");
    assert.deepEqual(route.stops[0], finished.stops[0]);
    const pickup = route.stops[1];
    assert.notEqual(pickup.id, "A");
    assert.equal(pickup.freightIqStop === false, input.id !== "B");
    assert.equal(route.execution.activeStopId, pickup.id);
    const arrived = arriveAtRouteStop(route, pickup.id, "mapbox", later);
    assert.equal(arrived.execution.activeStopId, pickup.id);
    assert.equal(arrived.stops[1].status, "upcoming");
    const done = setRouteStopCompleted(arrived, pickup.id, true, later);
    assert.equal(done.execution.activeStopId, null);
    assert.equal(done.execution.status, "finished");
    assert.deepEqual(done.stops.find(s => s.id === "A"), finished.stops[0]);
    assert.equal(done.stops.find(s => s.id === pickup.id)?.completedAt, later.toISOString());
    assert.deepEqual(parseTodayRoute(JSON.stringify(done)), done);
  }
});

test("Home Base detours preserve the kept route, including active arrival and return visits", () => {
  let draft = emptyTodayRoute(morning);
  for (const id of "ABCDEFGHI") draft = addRouteStop(draft, stop(id), morning).route;
  const active = arriveAtRouteStop(startRouteExecution(draft, morning), "A", "driver", morning);
  for (const kept of [draft, active, setRouteStopCompleted(active, "A", true, morning)]) {
    for (const input of [stop("J"), stop("A"), { ...stop("address:39,-108"), freightIqStop: false }]) {
      const result = startHomeBasePickup(kept, input, later);
      assert.equal(result.status, "added");
      const { route, visitId } = result;
      assert.ok(!kept.stops.some(item => item.id === visitId));
      assert.deepEqual(route.execution, kept.execution);
      assert.deepEqual(route.stops.slice(0, 9), kept.stops);
      assert.deepEqual(parseTodayRoute(JSON.stringify(route)), route);
      const done = setRouteStopCompleted(route, visitId, true, later);
      assert.deepEqual(done.stops.filter(item => item.id !== visitId), kept.stops);
      assert.deepEqual(done.execution, kept.execution);
      assert.equal(done.stops.find(item => item.id === visitId)?.status, "completed");
    }
  }
});

test("Home Base pickup refuses stale and full routes", () => {
  let route = addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route;
  assert.throws(() => startHomeBasePickup(route, stop("B"), tomorrow));
  route = setRouteStopCompleted(route, "A", true, morning);
  assert.throws(() => startHomeBasePickup(route, stop("B"), tomorrow));
  for (let i = 1; i < 50; i++) {
    const next = startHomeBasePickup(route, stop("A"), later).route;
    route = setRouteStopCompleted(next, next.stops[i].id, true, later);
  }
  assert.equal(new Set(route.stops.map(s => s.id)).size, 50);
  assert.deepEqual(startHomeBasePickup(route, stop("B"), later), { route, status: "full" });
});

test("reopening a manifest address on the map cannot add it twice or change active guidance", () => {
  const imported = { ...stop("manifest:1"), name: "TRAVIS MOHRMAN", freightIqStop: false,
    address: "225 E SERAPIO DR, TELLURIDE, CO 81435" };
  const map = { ...imported, id: "address:39,-108", name: "Travis Mohrman",
    address: "225 East Serapio Drive, Telluride, Colorado 81435, United States" };
  const draft = addRouteStop(addRouteStop(emptyTodayRoute(morning), stop("A"), morning).route, imported, morning).route;
  const active = startRouteExecution(draft, morning);
  for (const route of [draft, active, parseTodayRoute(JSON.stringify(active))!]) {
    for (const name of [map.name, "225 E Serapio Dr"]) {
      const result = addRouteStop(route, { ...map, name }, later);
      assert.equal(result.status, "duplicate");
      assert.equal(result.route, route);
    }
  }
  assert.equal(navigateToRouteStop(active, map, later).execution.activeStopId, imported.id);
  const pickup = startHomeBasePickup(active, map, later);
  assert.equal(pickup.status, "added");
  assert.equal(pickup.route.stops.length, 3);
  assert.deepEqual(pickup.route.execution, active.execution);
  for (const change of [{ name: "Other recipient" }, { address: "225 E Serapio Dr Unit C1, Telluride, CO 81435" },
    { address: "225 W Serapio Dr, Telluride, CO 81435" }, { id: "saved", freightIqStop: true }]) {
    assert.equal(addRouteStop(draft, { ...map, ...change }, later).status, "added");
  }
});
