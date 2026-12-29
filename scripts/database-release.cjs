const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

const project = "finjqunyuyfxiesumuxk";

// Only the disposable production copy needs this override. The pinned CLI
// enables its post-push catalog export if either the file or the environment opts in.
function prepareProductionConfig(dir, env = process.env) {
  const file = path.join(dir, "supabase/config.toml");
  const config = fs.readFileSync(file, "utf8");
  const setting = /^(\[experimental\.pgdelta\]\r?\nenabled = )(true|false)$/gm;
  assert.equal(config.match(setting)?.length, 1, "Review the Supabase pg-delta setting");
  fs.writeFileSync(file, config.replace(setting, "$1false"));
  return { ...env, SUPABASE_EXPERIMENTAL_PG_DELTA: "false" };
}

function verify(files, history, plan, approved) {
  const versions = files.map((file) => {
    assert.match(file, /^\d{14}_[\w]+\.sql$/);
    return file.slice(0, 14);
  });
  assert.ok(
    files.length && new Set(versions).size === files.length,
    "Empty or duplicate migration versions",
  );
  assert.deepEqual(
    history.migrations.map((row) => row.local),
    versions,
    "Unexpected or missing history entries",
  );
  const pending = files.filter((_, i) => {
    const { local, remote } = history.migrations[i];
    assert.ok(remote === "" || remote === local, "Supabase version mismatch");
    return remote === "";
  });
  assert.equal(plan.dryRun, true);
  assert.equal(plan.upToDate, pending.length === 0);
  assert.deepEqual(plan.migrations ?? [], pending);
  assert.deepEqual(plan.roles ?? [], []);
  assert.deepEqual(plan.seeds ?? [], []);
  assert.deepEqual(
    pending,
    approved,
    "Pending files must exactly match approval in timestamp order",
  );
}

function release(args, files, run) {
  const [mode, ...approved] = args;
  assert.ok(["check", "plan", "deploy"].includes(mode));
  assert.ok(mode === "check" ? !approved.length : approved.length > 0);
  const push = ["db", "push", "--linked", ...(approved.length ? ["--include-all"] : [])];
  const inspect = (expected) => {
    const history = run(["migration", "list", "--linked"]);
    const plan = run([...push, "--dry-run"]);
    verify(files, history, plan, expected);
    console.log(files.length, "versions checked.", expected.length, "pending.");
  };
  inspect(approved);
  if (mode === "deploy") {
    try {
      run([...push, "--yes"], true);
    } finally {
      // Even a failed push may have recorded some migrations. Never retry automatically.
      inspect([]);
    }
  }
}

function main() {
  const root = path.resolve(__dirname, "..");
  process.chdir(root);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  assert.equal(git("branch", "--show-current"), "clean-main");
  const head = git("rev-parse", "HEAD");
  assert.equal(
    git("ls-remote", "origin", "refs/heads/clean-main").split(/\s/)[0],
    head,
    "Sync GitHub first",
  );
  assert.equal(
    git(
      "status",
      "--porcelain",
      "--",
      "supabase/migrations",
      "supabase/config.toml",
      "scripts/database-release.cjs",
      "package.json",
    ),
    "",
    "Commit the reviewed inputs first",
  );
  const cli = path.join(root, "node_modules/.bin/supabase");
  assert.equal(
    execFileSync(cli, ["--version"], { encoding: "utf8" }).trim(),
    require("../package.json").devDependencies.supabase,
  );
  // Freeze the reviewed commit for the entire operation, including the second history check.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "freightiq-db-"));
  try {
    const archive = execFileSync(
      "git",
      ["archive", head, "supabase/migrations", "supabase/config.toml"],
      { maxBuffer: 32 * 1024 * 1024 },
    );
    execFileSync("tar", ["-xf", "-", "-C", dir], { input: archive });
    const env = prepareProductionConfig(dir);
    const temp = path.join(dir, "supabase/.temp");
    fs.mkdirSync(temp);
    for (const key of ["project-ref", "pooler-url", "postgres-version", "linked-project.json"])
      fs.copyFileSync(path.join("supabase/.temp", key), path.join(temp, key));
    const read = (key) => fs.readFileSync(path.join(temp, key), "utf8").trim();
    assert.equal(read("project-ref"), project);
    assert.equal(JSON.parse(read("linked-project.json")).ref, project);
    const pool = new URL(read("pooler-url"));
    assert.equal(pool.username, "postgres." + project);
    assert.ok(pool.hostname.endsWith(".pooler.supabase.com"));
    const files = fs.readdirSync(path.join(dir, "supabase/migrations")).sort();
    console.log("Checking", project, head);
    release(process.argv.slice(2), files, (args, write = false) => {
      const output = execFileSync(cli, [...args, "--agent", "yes"], {
        cwd: dir,
        env,
        encoding: "utf8",
        stdio: ["ignore", write ? "inherit" : "pipe", "inherit"],
      });
      if (!write) return JSON.parse(output);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) main();
module.exports = { release, prepareProductionConfig };
