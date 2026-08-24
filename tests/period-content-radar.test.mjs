import assert from "node:assert/strict";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const script = join(root, "plugins/content-radar/skills/content-radar/scripts/period.ts");

function run(args) {
  return spawnSync("npx", ["tsx", script, ...args], { cwd: root, encoding: "utf8" });
}

test("period defaults to the last seven rolling days", () => {
  const result = run(["--now", "2026-08-24T12:00:00Z"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    start: "2026-08-17T12:00:00.000Z",
    end: "2026-08-24T12:00:00.000Z",
    days: 7,
  });
});

test("period accepts a custom rolling day count", () => {
  const result = run(["--now", "2026-08-24T12:00:00Z", "--days", "14"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    start: "2026-08-10T12:00:00.000Z",
    end: "2026-08-24T12:00:00.000Z",
    days: 14,
  });
});

test("period accepts explicit dates and normalizes them to UTC", () => {
  const result = run([
    "--now", "2026-08-24T12:00:00Z",
    "--start", "2026-08-01T00:00:00+02:00",
    "--end", "2026-08-15T00:00:00+02:00",
  ]);
  assert.equal(result.status, 0, result.stderr);
  const period = JSON.parse(result.stdout);
  assert.equal(period.start, "2026-07-31T22:00:00.000Z");
  assert.equal(period.end, "2026-08-14T22:00:00.000Z");
  assert.equal(period.days, 14);
});

test("period rejects conflicting, inverted, and future ranges", () => {
  const cases = [
    ["--days", "7", "--start", "2026-08-01T00:00:00Z", "--end", "2026-08-02T00:00:00Z"],
    ["--start", "2026-08-02T00:00:00Z", "--end", "2026-08-01T00:00:00Z"],
    ["--start", "2026-08-01T00:00:00Z", "--end", "2026-08-25T00:00:00Z"],
  ];
  for (const args of cases) {
    const result = run(["--now", "2026-08-24T12:00:00Z", ...args]);
    assert.equal(result.status, 1);
  }
});

test("periods over 30 days require exact long-period confirmation", () => {
  const denied = run(["--now", "2026-08-24T12:00:00Z", "--days", "45"]);
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /--confirm-long-period 45/u);

  const allowed = run([
    "--now", "2026-08-24T12:00:00Z",
    "--days", "45",
    "--confirm-long-period", "45",
  ]);
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(JSON.parse(allowed.stdout).days, 45);
});
