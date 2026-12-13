const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const path = require("node:path");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;
const origin = "https://freightiqapp.com";
const contact = { name: "Test", email: "test@example.invalid", topic: "other", message: "Demo" };
const application = { name: "Test", email: contact.email, platform: "iPhone" };

function harness() {
  const calls = [];
  const env = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "fake-service",
    RESEND_API_KEY: "fake-mail",
  };
  const context = vm.createContext({
    Request,
    Response,
    Headers,
    AbortSignal,
    TextDecoder,
    exports: {},
    Deno: { env: { get: (name) => env[name] } },
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, body });
      if (url === env.SUPABASE_URL + "/rest/v1/rpc/reserve_form_notification_v1") {
        return Response.json(context.allowed, { status: context.guardStatus });
      }
      if (url !== "https://api.resend.com/emails") throw new Error("Unexpected URL");
      return new Response("private provider error", { status: context.mailStatus });
    },
    allowed: true,
    guardStatus: 200,
    mailStatus: 200,
  });
  const code = fs.readFileSync("supabase/functions/_shared/public-forms.ts", "utf8");
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    context,
  );
  const submit = (data, endpoint = "contact", site = origin, method = "POST") => {
    const headers = { "Content-Type": "application/json" };
    if (site) headers.Origin = site;
    return context.exports.handlePublicForm(
      new Request("https://example.invalid", {
        method,
        headers,
        body: method === "POST" ? JSON.stringify(data) : undefined,
      }),
      endpoint,
    );
  };
  return { context, submit, calls };
}

test("public notification preflight permits just the two production origins and never sends", async () => {
  const { submit, calls } = harness();
  for (const site of [origin, "https://www.freightiqapp.com"]) {
    const response = await submit(null, "contact", site, "OPTIONS");
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), site);
  }
  for (const site of ["", "http://freightiqapp.com", "https://freightiqapp.com.invalid"]) {
    const response = await submit(contact, "contact", site);
    assert.equal(response.status, 403);
    assert.equal(response.headers.has("access-control-allow-origin"), false);
  }
  assert.equal((await submit(null, "contact", origin, "GET")).status, 405);
  assert.deepEqual(calls, []);
});

test("all forms check the correct allowance before mailing the fixed inbox", async () => {
  for (const [form, subject] of [
    ["contact", "Contact Message - Other"],
    ["early_access", "Early Access Request - iPhone"],
    ["founding_driver", "Founding Drivers Program Request - iPhone"],
  ]) {
    const { submit, calls } = harness();
    const data = form === "contact" ? contact : { ...application, requestType: form };
    const response = await submit(
      { ...data, to: "other@example.invalid" },
      form === "contact" ? form : "early_access",
    );
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0].body, { p_form: form, p_email: contact.email });
    assert.deepEqual(calls[1].body.to, ["hello@freightiqapp.com"]);
    assert.equal(calls[1].body.subject, "New FreightIQ " + subject);
    assert.equal(calls[1].body.reply_to, contact.email);
  }
});

test("malformed submissions never consume a slot or reach email", async () => {
  const { submit, calls } = harness();
  for (const input of [
    null,
    [],
    { ...contact, email: "wrong" },
    { ...contact, topic: "invalid" },
    { ...contact, message: "a".repeat(4001) },
    { ...contact, extra: "x".repeat(33000) },
  ]) {
    assert.equal((await submit(input)).status, 400);
  }
  assert.equal(
    (await submit({ ...application, requestType: "contact" }, "early_access")).status,
    400,
  );
  assert.deepEqual(calls, []);
});

test("over limit or unavailable guard never sends, provider details stay private", async () => {
  const { submit, calls, context } = harness();
  context.allowed = false;
  const limited = await submit(contact);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "900");
  context.allowed = "true";
  assert.equal((await submit(contact)).status, 503);
  context.allowed = true;
  context.guardStatus = 500;
  assert.equal((await submit(contact)).status, 503);
  assert.equal(calls.length, 3);
  context.guardStatus = 200;
  context.mailStatus = 400;
  const failed = await submit(contact);
  assert.equal(failed.status, 503);
  assert.deepEqual(await failed.json(), { error: "Notification is unavailable" });
});

// Disposable local Postgres only. No network or live credentials.
test(
  "real application policies, rolling limits, anonymous isolation and rollback",
  { skip: !engine },
  async () => {
    const { PGlite } = require(engine);
    const { pgcrypto } = require(path.join(engine, "dist/contrib/pgcrypto.cjs"));
    const db = new PGlite({ extensions: { pgcrypto } });
    const migration = (name) => fs.readFileSync("supabase/migrations/" + name + ".sql", "utf8");
    const baseline = migration("20260801104324_remote_schema_baseline");
    const secure = migration("20260803022155_complete_security_remediation");
    try {
      await db.exec(`create schema extensions; create extension pgcrypto with schema extensions;
      create schema private; create role anon; create role authenticated; create role service_role bypassrls;
      grant usage on schema private to service_role;
      ${baseline.slice(baseline.indexOf("CREATE TABLE public.early_access_requests"), baseline.indexOf("CREATE TABLE public.mfi_report_votes"))}
      ${secure.slice(secure.indexOf("revoke all privileges\n  on table public.early_access_requests"), secure.indexOf("update storage.buckets", secure.indexOf("early_access_requests")))}
      ${migration("20260808170330_add_founding_driver_request_type")}
      begin;
      ${migration("20261212162205_guard_public_form_submissions")}
      commit;`);
      const save = (email, form = "early_access") =>
        db.query(
          "insert into public.early_access_requests(name,email,platform,request_type) values ('Test',$1,'Android',$2)",
          [email, form],
        );
      const reserve = async (form, email) =>
        (await db.query("select public.reserve_form_notification_v1($1,$2) ok", [form, email]))
          .rows[0].ok;
      await db.exec("set role anon");
      await assert.rejects(save(contact.email), { code: "PT403" });
      await db.exec(`set request.headers = '{"origin":"https://freightiqapp.com.invalid"}'`);
      await assert.rejects(save(contact.email), { code: "PT403" });
      await db.exec(`set request.headers = '{"origin":"https://www.freightiqapp.com"}'`);
      await assert.rejects(reserve("contact", contact.email), { code: "42501" });
      await assert.rejects(db.query("select * from private.form_limit_events"), { code: "42501" });
      await assert.rejects(db.query("select * from public.early_access_requests"), {
        code: "42501",
      });
      await assert.rejects(
        db.query("insert into public.early_access_requests (status) values ('invited')"),
        { code: "42501" },
      );
      await db.exec("begin");
      await save(contact.email);
      await db.exec("rollback");
      for (let i = 0; i < 3; i++) await save(contact.email);
      await assert.rejects(save(" TeST@example.invalid "), { code: "PT429" });
      await save(contact.email, "founding_driver");
      for (let i = 0; i < 27; i++) await save("driver" + i + "@example.invalid");
      await assert.rejects(save("extra@example.invalid"), { code: "PT429" });
      await db.exec("set role authenticated");
      await assert.rejects(reserve("early_access", contact.email), { code: "42501" });
      await db.exec("set role service_role");
      for (const form of ["contact", "early_access", "founding_driver"]) {
        for (let i = 0; i < 3; i++) assert.equal(await reserve(form, contact.email), true);
        assert.equal(await reserve(form, contact.email.toUpperCase()), false);
      }
      for (let i = 0; i < 27; i++)
        assert.equal(await reserve("contact", "driver" + i + "@example.invalid"), true);
      assert.equal(await reserve("contact", "extra@example.invalid"), false);
      await db.exec("reset role");
      assert.equal(
        (await db.query("select count(*)::int n from public.early_access_requests")).rows[0].n,
        31,
      );
      await db.exec(
        "update private.form_limit_events set accepted_at=accepted_at-interval '11 minutes'; set role service_role",
      );
      assert.equal(await reserve("contact", "extra@example.invalid"), true);
      assert.equal(await reserve("contact", contact.email), false);
      await db.exec(
        "reset role; update private.form_limit_events set accepted_at=accepted_at-interval '5 minutes'; set role service_role",
      );
      assert.equal(await reserve("contact", contact.email), true);
      await db.exec("set role anon");
      await save(contact.email);
    } finally {
      await db.close();
    }
  },
);
