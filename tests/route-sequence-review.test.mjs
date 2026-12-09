import assert from "node:assert/strict";
import { test } from "node:test";
import { compareSequenceReview, measureSequence } from "../utils/route-sequence-review.ts";

const durations = [
  [0, 5, 5, 5, 5],
  [5, 0, 8, 10, 50],
  [5, 8, 0, 8, 5],
  [5, 10, 8, 0, 8],
  [5, 50, 5, 8, 0],
];
const input = {
  baseline: [1, 2, 3, 4],
  start: 0,
  finish: 0,
  pinnedFirst: 1,
  pinnedLast: null,
  durations,
  distances: durations.map(row => row.map(value => value * 10)),
  zones: [0, 1, 2, 3, 1],
  guidance: [{ before: [1, 4], after: [2] }],
};

test("review independently measures driving, zone reentry and approved guidance", () => {
  const comparison = compareSequenceReview(input, { order: [1, 4, 2, 3], seconds: 0 });
  assert.deepEqual(comparison.baseline, { seconds: 34, meters: 340, reentries: 1, guidanceViolations: 1 });
  assert.deepEqual(comparison.candidate, { seconds: 73, meters: 730, reentries: 0, guidanceViolations: 0 });
  assert.equal(comparison.extraSeconds, 39);
});

test("invalid review preserves the baseline", () => {
  for (const order of [null, [1, 4, 2], [1, 4, 4, 2], [1, 4, 2, 5], [4, 1, 2, 3], input.baseline]) {
    assert.equal(compareSequenceReview(input, { order }), undefined);
  }
  assert.equal(compareSequenceReview({ ...input, pinnedLast: 4 }, { order: [1, 4, 2, 3] }), undefined);
  const unreachable = durations.map(row => [...row]);
  unreachable[1][4] = null;
  assert.equal(compareSequenceReview({ ...input, durations: unreachable }, { order: [1, 4, 2, 3] }), undefined);
  assert.equal(compareSequenceReview(input, undefined), undefined);
});

test("open finish omits the return and measures the active stop once", () => {
  assert.equal(measureSequence({ ...input, start: 1, finish: null }, input.baseline).seconds, 24);
  assert.equal(compareSequenceReview({ ...input, start: 1, pinnedFirst: null }, { order: [4, 1, 2, 3] }), undefined);
  assert.equal(compareSequenceReview({ ...input, finish: 4 }, { order: [1, 4, 2, 3] }), undefined);
});

test("review runner sends anonymous input and measures a structured model response", async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const dir = await mkdtemp(join(tmpdir(), "freightiq-review-test-"));
  try {
    const fixture = join(dir, "input.json");
    await writeFile(fixture, JSON.stringify({ ...input, customerName: "PRIVATE_FIXTURE", street: "PRIVATE_ADDRESS" }));
    const run = (option) => {
      const interceptor = `data:text/javascript,${encodeURIComponent(`
        import assert from "node:assert/strict";
        globalThis.fetch = async (url, options) => {
          assert.equal(url, "https://api.openai.com/v1/responses");
          const request = JSON.parse(options.body);
          assert.equal(request.store, false);
          assert.equal(request.text.format.strict, true);
          assert.equal(options.signal.aborted, false);
          assert(!request.input.includes("PRIVATE_"));
          return ${option};
        };
      `)}`;
      return spawnSync(process.execPath,
        ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--import", interceptor,
          "routing-lab/scripts/review-smart-sequence.mjs", fixture], {
          encoding: "utf8", timeout: 5000,
          env: { ...process.env, OPENAI_API_KEY: "test-only", FREIGHTIQ_ROUTE_REVIEW_MODEL: "test-only" },
        });
    };
    const success = run(`Response.json({
      status: "completed",
      output: [{ content: [{ type: "output_text", text: JSON.stringify({
        order: [1, 4, 2, 3], explanation: "Finish the first zone in one pass."
      }) }] }]
    })`);
    assert.equal(success.status, 0, success.stderr);
    const accepted = JSON.parse(success.stdout);
    assert.equal(accepted.outcome, "candidate_measured");
    assert.equal(accepted.comparison.extraSeconds, 39);
    assert.equal(accepted.explanation, "Finish the first zone in one pass.");

    const failure = run(`Response.json({error: "test failure"}, {status: 503})`);
    assert.equal(failure.status, 1);
    const retained = JSON.parse(failure.stdout);
    assert.equal(retained.outcome, "provider_unavailable");
    assert.equal(retained.baseline.seconds, 34);
    assert.equal(retained.comparison, null);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("driver preview requires an approved cap and independently verified improvement", async () => {
  const { selectReviewedSequence } = await import("../utils/route-sequence-review.ts");
  const proposal = { order: [1, 4, 2, 3], explanation: "Unverified narrative" };
  assert.equal(selectReviewedSequence(input, { proposal, extraSeconds: null }), undefined);
  assert.equal(selectReviewedSequence(input, { proposal, extraSeconds: 38 }), undefined);
  assert.equal(selectReviewedSequence(input, { proposal, extraSeconds: 601 }), undefined);
  assert.deepEqual(selectReviewedSequence(input, { proposal, extraSeconds: 39 }), {
    order: [1, 4, 2, 3], note: "Clears more stops in one pass.",
  });
});
