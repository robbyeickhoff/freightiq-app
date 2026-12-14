import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const text = readFileSync(new URL("../app/(tabs)/(map)/operations.tsx", import.meta.url), "utf8");
const source = ts.createSourceFile(
  "operations.tsx",
  text,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const elements: ts.JsxSelfClosingElement[] = [];
function visit(node: ts.Node) {
  if (ts.isJsxSelfClosingElement(node)) elements.push(node);
  ts.forEachChild(node, visit);
}
visit(source);
const lists = elements.filter((node) => node.tagName.getText(source) === "FlatList");
const prop = (name: string) => {
  const attribute = lists[0].attributes.properties.find(
    (node) => ts.isJsxAttribute(node) && node.name.getText(source) === name,
  );
  assert.ok(attribute && ts.isJsxAttribute(attribute));
  return attribute.initializer?.getText(source) ?? "";
};

function assertScrollersStayInModals(file: ts.SourceFile, expectedCount: number) {
  const scrollers: ts.JsxElement[] = [];
  function findScrollers(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === "ScrollView") {
      scrollers.push(node);
    }
    ts.forEachChild(node, findScrollers);
  }
  findScrollers(file);
  assert.equal(scrollers.length, expectedCount);
  for (const scroller of scrollers) {
    let parent: ts.Node | undefined = scroller.parent;
    while (
      parent &&
      !(ts.isJsxElement(parent) && parent.openingElement.tagName.getText(file) === "Modal")
    ) {
      parent = parent.parent;
    }
    assert.ok(parent, "Filter scrolling must stay inside a modal");
  }
}

test("Operations uses one persistent virtualized list with controls inside its scrolling header", () => {
  assert.equal(lists.length, 1);
  assert.match(prop("ListHeaderComponent"), /\{controls\}/);
  assert.match(
    prop("ListHeaderComponent"),
    /OperationsDrivingAlertControl origin="operations" compact/,
  );
  assert.match(prop("ListHeaderComponent"), /^\{\s*<View/);
  // The list is a direct child of the screen, not inside a loading conditional or another scroller.
  assert.ok(ts.isJsxElement(lists[0].parent));
  assert.doesNotMatch(text, /stickyHeaderIndices/);
  // Scrollers are allowed only inside independent filter/legal modals, never around the feed.
  assertScrollersStayInModals(source, 2);

  const pickerText = readFileSync(
    new URL("../components/operations-area-picker.tsx", import.meta.url),
    "utf8",
  );
  const pickerSource = ts.createSourceFile(
    "operations-area-picker.tsx",
    pickerText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  assert.ok(elements.some((node) => node.tagName.getText(source) === "OperationsAreaPicker"));
  assertScrollersStayInModals(pickerSource, 1);
  assert.equal(prop("data"), "{loading ? [] : visibleUpdates}");
});

test("Large text controls wrap and remeasure without remounting the feed or alert session", () => {
  assert.match(text, /key=\{`controls-\$\{fontScale\}`\}/);
  assert.match(text, /largeText && styles.stackedControl/);
  assert.match(text, /largeText && styles.stackedOption/);
  assert.match(text, /largeText && styles.largeTextTitle/);
  assert.match(text, /maxHeight: "85%"/);
  assert.match(text, /height: Math\.max\(360, windowHeight - insets\.top - insets\.bottom - 48\)/);
  assert.match(text, /legalDisclaimerScroll: \{ flex: 1 \}/);
  assert.match(text, /nestedScrollEnabled/);
  assert.match(text, /Read the full required CDOT disclaimer/);
  assert.match(text, /legalDisclaimerText: \{ fontSize: 16, lineHeight: 25 \}/);
  assert.doesNotMatch(
    text,
    /numberOfLines=\{1\}|allowFontScaling=\{false\}|maxFontSizeMultiplier=/,
  );
  assert.ok(
    !lists[0].attributes.properties.some(
      (node) => ts.isJsxAttribute(node) && node.name.getText(source) === "key",
    ),
  );
});

test("Official COtrip cards default to compact independently expandable previews", () => {
  assert.match(text, /expandedOfficialIds/);
  assert.match(text, /numberOfLines=\{expandedOfficialIds\.has\(item\.id\) \? undefined : 2\}/);
  assert.match(text, /accessibilityState=\{\{ expanded: expandedOfficialIds\.has\(item\.id\) \}\}/);
  assert.match(text, /"Hide Details" : "Show Details"/);
  assert.match(text, /const next = new Set\(current\)/);
  assert.equal(prop("extraData"), "{expandedOfficialIds}");
  assert.match(text, /Expected clear/);
  assert.match(text, /View Map/);
});

test("Operations limits official sources to the selected directory scope", () => {
  const official = readFileSync(new URL("../utils/cotrip-conditions.ts", import.meta.url), "utf8");
  assert.match(text, /useState<OfficialSourceFilter>\("drivers"\)/);
  assert.match(text, /availableSources\.map/);
  assert.match(text, /availableSources\.includes\("cotrip"\)/);
  assert.match(text, /availableSources\.includes\("udot"\)/);
  assert.match(text, /availableSources\.includes\("mdt"\)/);
  assert.match(text, /setSource\("drivers"\)/);
  assert.doesNotMatch(text, /That official road source is not available in the area you selected/);
  assert.match(text, /accessibilityLabel=\{label\}/);
  assert.match(text, /value === "drivers" \? "Driver\\nUpdates" : label/);
  assert.match(text, /flex: value === "drivers" \? 1\.35 : 0\.88/);
  assert.match(text, /Read the UDOT source notice/);
  assert.match(text, /Read the MDT source notice/);
  assert.match(official, /Official UDOT Traffic/);
  assert.match(official, /Official MDT/);
  assert.match(official, /UDOT_DISCLAIMER/);
  assert.match(official, /MDT_DISCLAIMER/);
});

test("Loading, empty, failure and pull-to-refresh states remain available in the same list", () => {
  assert.match(prop("ListEmptyComponent"), /loading \? \(/);
  assert.match(prop("ListEmptyComponent"), /ActivityIndicator/);
  assert.match(prop("ListEmptyComponent"), /loadError \? null/);
  assert.match(prop("refreshControl"), /setRefreshing\(true\)/);
  assert.match(prop("refreshControl"), /load\(true\)/);
  assert.match(text, /accessibilityRole="alert"/);
  assert.match(text, /Try Again/);
});

test("Compact alerts are opt-in and preserve font scaling and existing actions", () => {
  const control = readFileSync(
    new URL("../components/operations-driving-alert-control.tsx", import.meta.url),
    "utf8",
  );
  assert.match(control, /compact = false/);
  assert.match(control, /\(compact \|\| origin === "settings"\) && \(fontScale >= 1\.5 \|\| width < 350\)/);
  assert.match(control, /stackCompact && styles.stackedRow/);
  assert.match(control, /stackCompact && styles.stackedCopy/);
  assert.match(control, /stopDrivingAlerts\(userId\)/);
  assert.match(control, /startDrivingAlerts\(userId, origin, duration\)/);
  assert.doesNotMatch(control, /allowFontScaling=\{false\}|maxFontSizeMultiplier=/);
});
