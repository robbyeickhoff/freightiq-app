const { Buffer } = require("node:buffer");
// Run only the repository's search functions, scoped to this local session.
// No app tables, real stop rows, hosted access or persistent database objects.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");

function definition(name) {
  const dir = "supabase/migrations/";
  for (const file of fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .reverse()) {
    const sql = fs.readFileSync(dir + file, "utf8");
    const start = sql.toLowerCase().indexOf("create or replace function " + name + "(");
    if (start < 0) continue;
    const body = sql.slice(start).match(/^.*?\bas\s+(\$\w*\$).*?\1;/is)?.[0];
    assert.ok(body, "Check migration format: " + file);
    const scoped = body
      .replaceAll("public.mfi_stops", "pg_temp.stops")
      .replaceAll("public.search_mfi_stops", "pg_temp.search_mfi_stops")
      .replaceAll("private.normalize_stop_", "pg_temp.normalize_stop_");
    assert.doesNotMatch(scoped, /\b(public|private)\./i);
    return scoped;
  }
  throw Error("Missing migration for " + name);
}

module.exports = function directory(rows) {
  const host =
    process.env.DOCKER_HOST ||
    execFileSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], {
      encoding: "utf8",
    }).trim();
  assert.match(host, /^unix:\/\//, "Use a local Docker socket");
  const functions = [
    "private.normalize_stop_name_v2",
    "private.normalize_stop_address_v1",
    "public.search_mfi_stops",
  ]
    .map(definition)
    .join("\n");
  const json = (x) =>
    "convert_from(decode('" +
    Buffer.from(JSON.stringify(x)).toString("base64") +
    "','base64'),'UTF8')::jsonb";
  const pending = [];
  let batches = 0;
  function flush() {
    const jobs = pending.splice(0);
    const queries = jobs.map(({ args: a }, i) => ({
      i,
      q: a.p_search_text,
      x: a.p_center_lng,
      y: a.p_center_lat,
      radius: a.p_radius_meters,
      cap: a.p_result_limit,
    }));
    batches++;
    const sql = `begin;
      set local statement_timeout = '90s';
      set local jit = off;
      create temp table stops as select *, extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326)::extensions.geography as search_location
        from jsonb_to_recordset(${json(rows)}) as s(id text,name text,address text,lat float8,lng float8,moderation_status text);
      ${functions}
      select jsonb_build_array(i,(select coalesce(jsonb_agg(r),'[]'::jsonb) from pg_temp.search_mfi_stops(q,y,x,radius,cap) r))
        from jsonb_to_recordset(${json(queries)}) as t(i int,q text,x float8,y float8,radius float8,cap int);
      rollback;`;
    const output = execFileSync(
      "docker",
      [
        "--host",
        host,
        "exec",
        "-i",
        "supabase_db_mfi",
        "psql",
        "-XqAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      { input: sql, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    const replies = new Map(
      output
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    );
    assert.equal(replies.size, jobs.length);
    jobs.forEach(({ resolve }, i) => resolve(replies.get(i)));
  }
  return {
    read(method, args) {
      assert.equal(method, "search_stops");
      return new Promise((resolve) => {
        pending.push({ args, resolve });
        if (pending.length === 1) setImmediate(flush);
      });
    },
    batches: () => batches,
  };
};
