const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const { intelInputBounds, intelInputScrollTarget } = require("../utils/intel-input-scroll.ts");

test("reserve a keyboard gap even in a short viewport", () => {
  assert.deepEqual(intelInputBounds(0, 120), { minHeight: 120 });
  assert.deepEqual(intelInputBounds(480, 120), { minHeight: 120, maxHeight: 448 });
  assert.deepEqual(intelInputBounds(128, 120), { minHeight: 96, maxHeight: 96 });
  assert.equal(intelInputScrollTarget(0, 0, 400, 100), null);
  assert.equal(intelInputScrollTarget(380, 128, 396, 96), null);
  assert.equal(intelInputScrollTarget(480, 128, 396, 96), 380);
});

// Exercise the screen's focus and layout handlers with synthetic native events.
// Actual cursor positioning within a capped native input needs a phone.
const source = readFileSync("app/(tabs)/stop.tsx", "utf8");
const handlers = ts.transpile(source.slice(source.indexOf("type WritingField ="),
  source.indexOf("const scrollTarget =", source.indexOf("type WritingField ="))),
  { target: ts.ScriptTarget.ES2022 });

function harness() {
  const scrolls = [], frames = [];
  const env = {
    useRef: current => ({ current }), useState: () => [0, () => {}],
    requestAnimationFrame: fn => frames.push(fn),
    cardTop: { current: 100 }, fieldTops: { current: {} },
    measureField: field => e => { env.fieldTops.current[field] = e.nativeEvent.layout.y; },
    additionalIntelScrollRef: { current: { scrollTo: ({ y }) => scrolls.push(y) } },
    intelInputScrollTarget,
  };
  const controls = Function(...Object.keys(env), handlers +
    ";return {state:writing.current, writingEvents, revealWritingField}")(...Object.values(env));
  return { ...controls, scrolls, flush() {
    while (frames.length) frames.shift()();
    if (scrolls.length) controls.state.offset = scrolls.at(-1);
  } };
}
const layout = (y, height) => ({ nativeEvent: { layout: { y, height } } });

for (const field of ["approachHint", "notes"]) {
  test(field + " follows wrapping, pauses on drag, and keeps text unchanged", () => {
    const h = harness();
    let text;
    const events = h.writingEvents(field, value => { text = value; });
    h.state.viewport = 760;
    events.onLayout(layout(330, 120));
    events.onFocus();
    h.flush();
    assert.deepEqual(h.scrolls, []);
    h.state.viewport = 480;
    h.revealWritingField();
    h.flush();
    assert.deepEqual(h.scrolls, [86]);
    events.onLayout(layout(330, 146));
    h.flush();
    assert.deepEqual(h.scrolls, [86, 112]);
    events.onLayout(layout(330, 172));
    h.state.manual = true;
    h.flush();
    assert.equal(h.scrolls.length, 2);
    const note = "A dictated sentence. ".repeat(60);
    events.onChangeText(note);
    events.onLayout(layout(330, 448));
    h.flush();
    assert.equal(text, note);
    assert.deepEqual(h.scrolls, [86, 112, 414]);
    events.onChangeText(note + "End.");
    h.flush();
    assert.equal(h.scrolls.length, 3);
  });
}

test("switching fields or closing the keyboard cancels stale corrections", () => {
  const h = harness();
  h.state.viewport = 320;
  const notes = h.writingEvents("notes", () => {});
  const approach = h.writingEvents("approachHint", () => {});
  notes.onLayout(layout(600, 120));
  approach.onLayout(layout(100, 60));
  notes.onFocus();
  approach.onFocus();
  notes.onBlur();
  h.flush();
  assert.deepEqual(h.scrolls, []);
  approach.onLayout(layout(100, 220));
  approach.onBlur();
  h.flush();
  assert.deepEqual(h.scrolls, []);
});

function checkInHarness() {
  const moves = [], frames = [], timers = [];
  const state = { manual: false, revision: 0 };
  const input = {
    focused: true, height: 88, isFocused: () => input.focused,
    measureInWindow: callback => callback(0, 302, 280, input.height),
  };
  const viewport = { measureInWindow: callback => callback(0, 60, 320, 360) };
  const scroll = {
    getNativeScrollRef: () => viewport, scrollTo: ({ y }) => moves.push(y),
    scrollResponderScrollNativeHandleToKeyboard: () => moves.push("old contact"),
  };
  const env = {
    checkInInput: { current: input }, checkInScroll: { current: state },
    scrollViewRef: { current: scroll }, stopScrollY: { current: 150 },
    requestAnimationFrame: fn => frames.push(fn), setTimeout: fn => timers.push(fn),
    intelInputScrollTarget, originalContact: { current: {} },
    Platform: { OS: "android" }, usesAccessibilityLayout: false,
  };
  const body = ts.transpile(source.slice(source.indexOf("function revealCheckIn()"),
    source.indexOf("const deliveryZonePreviewRegion =")), { target: ts.ScriptTarget.ES2022 });
  const controls = Function(...Object.keys(env), body +
    ";return {revealCheckIn, keepContactFieldVisible}")(...Object.values(env));
  return { ...controls, moves, state, input, flush() {
    while (frames.length) frames.shift()();
    while (timers.length) timers.shift()();
  } };
}

test("Check-In uses the nested field position and scrolls only for overflow", () => {
  const h = checkInHarness();
  h.revealCheckIn();
  h.flush();
  assert.deepEqual(h.moves, []);
  h.input.height = 160;
  h.revealCheckIn();
  h.revealCheckIn();
  h.flush();
  assert.deepEqual(h.moves, [208]);
  assert.deepEqual(intelInputBounds(360, 88), { minHeight: 88, maxHeight: 328 });
});

test("Check-In ignores delayed contact scrolls, manual drag and stale measurements", () => {
  const h = checkInHarness();
  h.input.focused = false;
  h.keepContactFieldVisible(1);
  h.input.focused = true;
  h.input.height = 200;
  h.revealCheckIn();
  h.state.manual = true;
  h.flush();
  assert.deepEqual(h.moves, []);
  h.state.manual = false;
  let finish;
  h.input.measureInWindow = fn => { finish = fn; };
  h.revealCheckIn();
  h.flush();
  h.input.focused = false;
  finish(0, 302, 280, 200);
  assert.deepEqual(h.moves, []);
  h.keepContactFieldVisible(1);
  h.flush();
  assert.deepEqual(h.moves, ["old contact"]);
});
