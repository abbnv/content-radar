import assert from "node:assert/strict";
import { access, chmod, mkdtemp, readFile, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const checkpointScript = join(root, "plugins/content-radar/skills/content-radar/scripts/checkpoint.ts");

function run(args, options = {}) {
  return spawnSync("npx", ["--yes", "tsx", checkpointScript, ...args], {
    encoding: "utf8",
    ...options,
  });
}

test("save atomically checkpoints normalized data and read resumes without network", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-checkpoint-"));
  const payload = {
    provider: "socialfetch",
    period: { start: "2026-08-12T10:00:00.000Z", end: "2026-08-19T10:00:00.000Z" },
    coverage_complete: false,
    coverage: [],
    tweets: [{ id: "1", text: "paid result" }],
  };
  const env = { ...process.env, HOME: home };

  const saved = run(["save", "x", "--now", "2026-08-19T10:00:00Z"], {
    env,
    input: JSON.stringify(payload),
  });
  assert.equal(saved.status, 0, saved.stderr);
  const receipt = JSON.parse(saved.stdout);
  assert.equal(receipt.platform, "x");
  assert.equal(receipt.expires_at, "2026-08-20T10:00:00.000Z");
  assert.ok(!saved.stdout.includes("paid result"));
  assert.equal((await stat(receipt.checkpoint_path)).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(await readFile(receipt.checkpoint_path, "utf8")), payload);

  const resumed = run(["read", "x", "--now", "2026-08-19T11:00:00Z"], { env });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(JSON.parse(resumed.stdout), payload);
});

test("invalid input does not leave a checkpoint", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-checkpoint-"));
  const result = run(["save", "telegram"], {
    env: { ...process.env, HOME: home },
    input: "not-json",
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /valid normalized JSON/u);
  await assert.rejects(access(join(home, ".config/content-radar/checkpoints/telegram")));
});

test("site browser manifests round-trip through the private checkpoint", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-site-checkpoint-"));
  const env = { ...process.env, HOME: home };
  const payload = {
    provider: "ego-browser",
    platform: "site",
    period: { start: "2026-08-17T10:00:00.000Z", end: "2026-08-24T10:00:00.000Z" },
    coverage: [{ handle: "example-news", status: "partial_browser", accepted: 1 }],
    articles: [{ id: "url-hash", url: "https://example.com/news/story", text: "Article body" }],
  };

  const saved = run(["save", "site", "--now", "2026-08-24T10:00:00Z"], {
    env,
    input: JSON.stringify(payload),
  });
  assert.equal(saved.status, 0, saved.stderr);
  const receipt = JSON.parse(saved.stdout);
  assert.equal(receipt.platform, "site");
  assert.ok(!saved.stdout.includes("Article body"));
  assert.equal((await stat(receipt.checkpoint_path)).mode & 0o777, 0o600);

  const resumed = run(["read", "site", "--now", "2026-08-24T11:00:00Z"], { env });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.deepEqual(JSON.parse(resumed.stdout), payload);
});

test("read refuses an expired checkpoint and prune removes it", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-checkpoint-"));
  const env = { ...process.env, HOME: home };
  const payload = JSON.stringify({ provider: "socialfetch", period: {}, coverage: [] });
  const saved = run(["save", "youtube", "--now", "2026-08-17T10:00:00Z"], {
    env,
    input: payload,
  });
  assert.equal(saved.status, 0, saved.stderr);
  const receipt = JSON.parse(saved.stdout);

  const expired = run(["read", "youtube", "--now", "2026-08-19T10:00:01Z"], { env });
  assert.equal(expired.status, 1);
  assert.match(expired.stderr, /expired/u);

  const pruned = run(["prune", "--now", "2026-08-19T10:00:01Z"], { env });
  assert.equal(pruned.status, 0, pruned.stderr);
  assert.equal(JSON.parse(pruned.stdout).removed, 1);
  await assert.rejects(access(receipt.checkpoint_path));
});

test("replace atomically promotes a hybrid checkpoint and removes older X staging", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-checkpoint-"));
  const env = { ...process.env, HOME: home };
  const social = JSON.stringify({ provider: "socialfetch", period: {}, coverage: [], tweets: [] });
  const hybrid = JSON.stringify({ provider: "hybrid", period: {}, coverage: [], tweets: [] });

  const staged = run(["save", "x", "--now", "2026-08-19T10:00:00Z"], { env, input: social });
  assert.equal(staged.status, 0, staged.stderr);

  const replaced = run(["replace", "x", "--now", "2026-08-19T10:01:00Z"], { env, input: hybrid });
  assert.equal(replaced.status, 0, replaced.stderr);
  assert.equal(JSON.parse(replaced.stdout).removed_older, 1);

  const read = run(["read", "x", "--now", "2026-08-19T10:02:00Z"], { env });
  assert.equal(read.status, 0, read.stderr);
  assert.deepEqual(JSON.parse(read.stdout), JSON.parse(hybrid));
});
