import assert from "node:assert/strict";
import test from "node:test";
import { disclosureScrollTarget } from "../utils/disclosure-scroll";

test("a fully visible report does not move, including an exact fit", () => {
  assert.equal(disclosureScrollTarget(100, 700, 400, 750, 12), null);
  assert.equal(disclosureScrollTarget(100, 700, 400, 800, 12), null);
});

test("a clipped report brings the heading under the fixed back button", () => {
  assert.equal(disclosureScrollTarget(100, 700, 650, 1000, 12), 638);
  assert.equal(disclosureScrollTarget(100, 700, 650, 1345, 12), 645);
});

test("an oversized report starts at the heading, never at the end", () => {
  assert.equal(disclosureScrollTarget(100, 700, 650, 2100, 12), 650);
});

test("switching accordion answers can move the new heading above the viewport", () => {
  assert.equal(disclosureScrollTarget(500, 600, 250, 620, 12), 238);
  assert.equal(disclosureScrollTarget(500, 600, 4, 510, 12), 0);
});

test("ignore unmeasured views", () => {
  assert.equal(disclosureScrollTarget(0, 0, 230, 640, 12), null);
  assert.equal(disclosureScrollTarget(0, 600, 640, 640, 12), null);
});
