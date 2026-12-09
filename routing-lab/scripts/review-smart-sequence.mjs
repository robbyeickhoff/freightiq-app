// Local comparison only. Input JSON contains anonymous stop indices and road costs.
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { compareSequenceReview, measureSequence } from "../../utils/route-sequence-review.ts";
import { askSequenceAI, parseSequenceAIInput } from "../../supabase/functions/_shared/sequence-ai.ts";

const [inputPath, proposalPath] = process.argv.slice(2);
if (!inputPath) {
  console.error("Usage: node routing-lab/scripts/review-smart-sequence.mjs <anonymous-input.json> [proposal.json]");
  process.exit(1);
}

const parse = async path => JSON.parse(await readFile(path, "utf8"));
const input = parseSequenceAIInput(await parse(inputPath));
if (!input) throw new Error("Invalid anonymous route-review input.");

async function requestReview(signal) {
  const model = process.env.FREIGHTIQ_ROUTE_REVIEW_MODEL;
  const key = process.env.OPENAI_API_KEY;
  if (!model || !key) throw new Error("No authorized live model is configured for the replay.");
  return askSequenceAI({ fetch, model, key }, "review_sequence", input, signal);
}

const start = performance.now();
let proposal;
let failure;
try {
  proposal = proposalPath ? await parse(proposalPath) : await requestReview(AbortSignal.timeout(10000));
} catch (error) {
  failure = proposalPath ? "fixture_unavailable" : "provider_unavailable";
  console.error(error instanceof Error ? error.message : failure);
}
const comparison = compareSequenceReview(input, proposal);
console.log(JSON.stringify({
  reviewMilliseconds: Math.round(performance.now() - start),
  baseline: measureSequence(input, input.baseline),
  comparison: comparison ?? null,
  explanation: typeof proposal?.explanation === "string" ? proposal.explanation.slice(0, 300) : null,
  outcome: comparison ? "candidate_measured" : failure ?? "baseline_retained",
}, null, 2));
if (failure) process.exitCode = 1;
