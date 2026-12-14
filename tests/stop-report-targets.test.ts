import assert from "node:assert/strict";
import test from "node:test";
import { stopReportTargets } from "../utils/stop-report-targets";

const report = { id: "post", user_id: "author", username: "Sam", updated_at: "2026-07-19" };

test("the same author can have distinct stop and driver report targets", () => {
  assert.deepEqual(stopReportTargets("place", "author", "viewer", [report]), [
    { subjectType: "stop", subjectId: "place", ownerId: "author" },
    { subjectType: "report", subjectId: "post", ownerId: "author", ownerName: "Sam", updatedAt: "2026-07-19" },
  ]);
});

test("only other drivers' visible contributions can be reported", () => {
  assert.deepEqual(stopReportTargets("place", "author", "author", [report]), []);
  assert.deepEqual(stopReportTargets("place", null, "viewer", []), []);
  assert.deepEqual(stopReportTargets("place", "other", "author", [report]), [
    { subjectType: "stop", subjectId: "place", ownerId: "other" },
  ]);
  const targets = stopReportTargets("place", "viewer", "viewer", [
    report, { ...report, id: "second", user_id: "other" },
  ]);
  assert.deepEqual(targets.map(t => t.subjectId), ["post", "second"]);
});
