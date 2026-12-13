import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

// @ts-expect-error Node's strip-types test runner requires the explicit TypeScript extension.
import { stopNamePrefill } from "../utils/stop-name-prefill.ts";

test("address-only results leave the business name blank", () => {
  assert.equal(stopNamePrefill("address", "305 West Colorado Avenue"), "");
});

test("named places retain their business names, including names starting with numbers", () => {
  assert.equal(
    stopNamePrefill("poi", "Canyon Peak Industrial Supply"),
    "Canyon Peak Industrial Supply",
  );
  assert.equal(stopNamePrefill("poi", "7-Eleven"), "7-Eleven");
});

test("streets, cities, categories and unclassified results do not invent a receiver name", () => {
  for (const type of ["street", "place", "category", undefined, null, "unknown"]) {
    assert.equal(stopNamePrefill(type, "Search result"), "");
  }
});

test("empty place names remain empty", () => {
  assert.equal(stopNamePrefill("poi", ""), "");
});

const source = readFileSync(new URL("../app/(tabs)/(map)/index.tsx", import.meta.url), "utf8");

test("Create Stop shortens the state and removes the US suffix without changing the street or city", () => {
  const map = ts.createSourceFile("map.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const helpers = map.statements.filter((node) =>
    ts.isFunctionDeclaration(node) &&
    (node.name?.text === "omitUnitedStatesSuffix" || node.name?.text === "formatNewStopAddress")
  );
  const code = ts.transpileModule(helpers.map(node => node.getText(map)).join("\n"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const format = new Function(code + "\nreturn formatNewStopAddress;")();
  assert.equal(format({
    address: "101 Colorado St, Colorado Springs, Colorado 80903, United States",
    suggestedStateName: "Colorado",
    suggestedStateCode: "CO",
  }), "101 Colorado St, Colorado Springs, CO 80903");
  assert.equal(format(null), "");
});

test("Create Stop wiring retains address/locality and required-name validation", () => {
  assert.match(source, /suggestedName: stopNamePrefill\(props\.feature_type, name\)/);
  assert.match(source, /setNewPinName\(tempSearchPin\.suggestedName \?\? ""\)/);
  assert.match(source, /setNewPinAddress\(formatNewStopAddress\(tempSearchPin\)\)/);
  assert.match(source, /setNewPinCity\(tempSearchPin\.suggestedCity \?\? ""\)/);
  assert.match(source, /setNewPinStateCode\(tempSearchPin\.suggestedStateCode \?\? ""\)/);
  assert.match(source, /setNewPinCountryCode\(tempSearchPin\.suggestedCountryCode \?\? null\)/);
  assert.match(source, /suggestedCountryCode: suggestedLocality\?\.countryCode/);
  assert.equal(source.match(/&country=US,CA/g)?.length, 1);
  assert.match(source, /readMapboxCoordinateLocality\(/);
  assert.match(
    source,
    /if \(!name\) \{\s*Alert\.alert\("Name required", "Enter a business\/receiver name\."\);\s*return;/,
  );
});
