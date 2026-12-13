import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const mapSource = readFileSync(new URL("../app/(tabs)/(map)/index.tsx", import.meta.url), "utf8");

test("Delivery Zone inspection identifies both map markers without relying on color alone", () => {
  assert.match(mapSource, /deliveryZoneInspectionSource \? \(/);
  assert.match(mapSource, /accessibilityLabel="Map legend\. Green pin: Stop\. Blue truck pin: Delivery Zone\."/);
  assert.match(mapSource, /<StopMapMarker small\s*\/>\s*<Text[^>]*>Stop<\/Text>/);
  assert.match(mapSource, /<DeliveryZoneMapMarker small\s*\/>\s*<Text[^>]*>Delivery Zone<\/Text>/);
  assert.match(mapSource, /accessibilityLabel="Delivery Zone"/);
});

test("the legend remains scoped to the existing Delivery Zone return controls", () => {
  assert.match(mapSource, /deliveryZoneInspectionControls/);
  assert.match(mapSource, /Viewing Delivery Zone/);
  assert.match(mapSource, /onPress=\{exitDeliveryZoneInspection\}/);
});
