# FreightIQ cost tracking V1 · Approved build specification

Approved December 28, 2026. Local implementation only. Implement locally in two stages. This adds private operational counters for usage attribution. It amends the active route specification section 12 solely to permit these counters. No cloud route history or route synchronization.

## 1 · Backend AI

Use the authenticated account and server time. In the existing manifest endpoint and shared sequence AI service, capture provider usage immediately after reading the response, before accepting or rejecting output. Separate photo extraction, sequence review and rule drafting. Count each provider call including paid retries. Deduplicate repeated recording of the same response with an opaque key. Track incomplete or missing usage separately. Do not infer tokens from quota reservations or treat unknown costs as zero.

Keep actual model, relevant billing tier, input, cached input and output units. Subtract cached input from total input when pricing. Avoid double counting reasoning or image tokens. Apply verified date-effective rates in a private report. Show unknown models or missing rates as unpriced. Compare totals with provider charges before credits. Isolate cost collection failures from feature results. Support existing clients as unknown platform and build type unless reliably tagged.

## 2 · iPhone and Android

Add platform and dev or release tags to AI requests and usage counters. Treat tags as reporting hints only. Count actual starts of guidance legs, separately identifying reattachment, rerouting and changes of route. Exclude previews and repeated progress callbacks. Distinguish normal and curbside Smart Sequence matrix elements on each attempt including reruns, arrival checks, explicit directions requests, and actual permanent geocoding calls versus saved-stop lookups. Do not charge a driver or change free allowances based on cost measurements.

Reuse the account-scoped offline reporting pattern with idempotent retries and bounded queues. No change to routing, location permissions, guidance lifecycle or driver controls. Compare daily totals with provider dashboards on matching UTC dates and flag lag. Separate account-wide tier costs from estimated individual use. Project totals may include other clients and tests.

## Privacy and release gates

Minimize to private daily counters and short-lived opaque deduplication keys. Retention is 30 days for keys and 90 days for daily totals with account deletion cleanup. No stops, customer data, coordinates, route identifiers, manifest contents, prompts, output or access tokens. Keep AI writes server-only. Reject cross-account mobile writes and bound values. No direct client reads of private reporting. Recheck privacy disclosures before rollout.

Follow the December 28 cost section of the field checklist. Verify stage one locally before stage two. A failed measurement must never change a driver result. Review the diff and validation separately. Live database changes, deployment, builds, distribution and publishing are outside this approval.
