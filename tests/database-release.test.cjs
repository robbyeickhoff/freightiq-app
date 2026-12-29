const test = require("node:test");
const assert = require("node:assert/strict");
const { release } = require("../scripts/database-release.cjs");
const files = ["20260101000000_one.sql", "20260102000000_two.sql"];
function fixture(done = 1) {
  const state = { done, writes: 0, reads: 0 };
  state.run = (args, write) => {
    if (write) {
      state.writes++;
      if (state.fail) throw Error("push failed");
      if (!state.partial) state.done = 2;
      return;
    }
    if (args[0] === "migration") {
      state.reads++;
      const migrations = files.map((file, i) => {
        const local = file.slice(0, 14);
        return { local, remote: i < state.done ? local : "" };
      });
      if (state.drift) migrations.push({ local: "", remote: "20260103000000" });
      return { migrations };
    }
    assert.ok(args.includes("--dry-run"));
    return {
      dryRun: true,
      upToDate: state.done === 2,
      migrations: state.proposed ?? files.slice(state.done),
    };
  };
  return state;
}
test("checks and plans never write", () => {
  const state = fixture(2);
  release(["check"], files, state.run);
  state.done = 1;
  release(["plan", files[1]], files, state.run);
  assert.equal(state.writes, 0);
});
test("unexpected history, proposals, approvals and duplicate IDs stop before push", () => {
  for (const options of [
    { drift: true },
    { proposed: files },
    { done: 0 },
    { done: 2 },
    { duplicate: true },
  ]) {
    const state = Object.assign(fixture(), options);
    assert.throws(() =>
      release(["deploy", files[1]], options.duplicate ? [files[0], files[0]] : files, state.run),
    );
    assert.equal(state.writes, 0);
  }
  assert.throws(() => release(["deploy"], files, fixture().run));
});
test("rechecks after success, partial deployment or error without retrying", () => {
  for (const options of [{}, { partial: true }, { fail: true }]) {
    const state = Object.assign(fixture(), options);
    const deploy = () => release(["deploy", files[1]], files, state.run);
    if (state.partial || state.fail) assert.throws(deploy);
    else deploy();
    assert.equal(state.reads, 2);
    assert.equal(state.writes, 1);
  }
});
