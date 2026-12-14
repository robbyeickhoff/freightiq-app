import assert from "node:assert/strict";
import test from "node:test";
import { signInScrollDelta } from "../utils/sign-in-scroll";

test("reveals the switch and Sign In with only the needed movement", () => {
  assert.equal(signInScrollDelta(420, 180, 510, 12), 102);
  assert.equal(signInScrollDelta(420, 78, 408, 12), 0);
});

test("protects the active field when the full form cannot fit", () => {
  assert.equal(signInScrollDelta(300, 100, 510, 12), 88);
  assert.equal(signInScrollDelta(300, 12, 422, 12), 0);
});

test("returns to email if the user switches back from password", () => {
  assert.equal(signInScrollDelta(400, -40, 350, 12), -52);
});
