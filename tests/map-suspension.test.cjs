const assert = require("node:assert/strict");
const test = require("node:test");
const { compile } = require("./helpers/manifest-storage.cjs");

function mapScreen() {
  let suspended = false;
  let route;
  let cleanup;
  const { useMapSuspension } = compile("hooks/use-map-suspension.ts")({
    react: {
      useState: () => [suspended, value => { suspended = value; }],
      useEffect: effect => { cleanup = effect(); },
    },
    "expo-router": { usePathname: () => route },
  });
  return (pathname, focused) => {
    cleanup?.();
    route = pathname;
    return useMapSuspension(focused);
  };
}

test("only covered maps suspend, stay released through other screens, and return on focus", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const main = mapScreen();
  const addStop = mapScreen();
  assert.equal(main("/active-navigation", false), false);
  assert.equal(addStop("/active-navigation", true), false);
  t.mock.timers.tick(501);
  assert.equal(main("/active-navigation", false), true);
  assert.equal(addStop("/active-navigation", true), false);
  assert.equal(main("/navigation-operations", false), true);
  assert.equal(main("/todays-route", false), true);
  assert.equal(main("/", true), false);
  assert.equal(main("/stop", false), false);
  t.mock.timers.tick(1000);
  assert.equal(main("/stop", false), false);
});

test("backing out during the transition cancels suspension", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const overview = mapScreen();
  overview("/active-navigation", false);
  t.mock.timers.tick(100);
  assert.equal(overview("/todays-route", true), false);
  t.mock.timers.tick(1000);
  assert.equal(overview("/stop", false), false);
});
