// node --experimental-strip-types --test scripts/verify-login-code-mail.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { handler } from "../supabase/functions/notify-login-code/handler.ts";

const id = "12345678-1234-4234-8234-123456789abc";
const cfg = { enabled: true, secret: "s".repeat(40), apiKey: "fake", logKey: "logs" };
const requested = "2026-12-28T10:13:35Z";
const invoke = (payload, fetcher, secret = cfg.secret) => handler(cfg, fetcher)(
  new Request("https://example.invalid", { method: "POST", body: JSON.stringify(payload),
    headers: { "x-security-alert-secret": secret } }));
test("no calls from unauthenticated requests", async () => {
  assert.equal((await invoke({}, assert.fail, "bad")).status, 401);
});
test("ignore unrelated locations and ambiguous matches", async () => {
  const audit = { source: "auth_audit_logs", ts: Date.parse(requested)/1000, rid: "a" };
  const edge = { source: "edge_logs", rid: "a", city: "Ouray", network: "Sample" };
  const result = [audit, edge, { ...edge, rid: "other", city: "Wrong" }];
  const run = () => invoke({ actor: id, requested }, async () => Response.json({ result }));
  assert.deepEqual(await (await run()).json(), { matched: true, location: "Ouray", network: "Sample" });
  result.push(edge);
  assert.equal((await (await run()).json()).matched, false);
  audit.ts -= 600;
  assert.equal((await (await run()).json()).matched, false);
});
test("fixed recipient, no codes, idempotent, distinguishes subsequent login", async () => {
  for (const signedIn of [null, requested]) {
    const input = { id, requested, signedIn, kind: "login_or_recovery", account: "test@example.invalid",
      token: "99999999", to: "elsewhere", location: "Denver", network: "Sample" };
    let sent;
    const res = await invoke(input, async (url, options) => {
      sent = { url, ...options };
      return Response.json({ id });
    });
    assert.equal((await res.json()).state,"accepted");
    assert.equal(sent.headers["Idempotency-Key"],"freightiq-code/"+id);
    const msg = JSON.parse(sent.body);
    assert.deepEqual(msg.to, ["hello@freightiqapp.com"]);
    assert.doesNotMatch(sent.body,/99999999|elsewhere/);
    assert.match(msg.text,/Denver/);
    assert.match(msg.text,/Sample/);
    assert.equal(msg.text.includes("signed in at"),!!signedIn);
  }
});
test("delivery verification does not send again", async () => {
  const res = await invoke({ check:id }, async (url, options) => {
    assert.equal(options.method,undefined);
    return Response.json({ id, last_event:"delivered", text:"private" });
  });
  assert.deepEqual(await res.json(),{ id, state:"delivered" });
});
