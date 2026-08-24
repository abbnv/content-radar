import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const configScript = join(root, "plugins/content-radar/skills/content-radar/scripts/config.ts");
const profileScript = join(root, "plugins/content-radar/skills/content-radar/scripts/profile.ts");

function run(home, script, args) {
  return spawnSync("npx", ["tsx", script, ...args], {
    cwd: root,
    env: { ...process.env, HOME: home },
    encoding: "utf8",
  });
}

test("profile set atomically stores topics and confirmed scoring rules", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-profile-"));
  assert.equal(run(home, configScript, ["init", "--topics", "temporary", "--api-key", "replace_me"]).status, 0);

  const result = run(home, profileScript, [
    "set",
    "--topics", "AI products, creator businesses",
    "--positive-signals-json", '["specific cases","contrarian opinions"]',
    "--exclusions-json", '["celebrity gossip"]',
    "--custom-rules-json", '["Prefer small-team examples"]',
  ]);
  assert.equal(result.status, 0, result.stderr);

  const path = join(home, ".config/content-radar/profile.json");
  const profile = JSON.parse(await readFile(path, "utf8"));
  assert.deepEqual(profile, {
    version: 1,
    topics: "AI products, creator businesses",
    scoring: {
      positive_signals: ["specific cases", "contrarian opinions"],
      exclusions: ["celebrity gossip"],
      custom_rules: ["Prefer small-team examples"],
    },
  });

  const shown = run(home, profileScript, ["show"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.deepEqual(JSON.parse(shown.stdout), profile);
});

test("profile set rejects malformed rule arrays without changing the profile", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-profile-invalid-"));
  assert.equal(run(home, configScript, ["init", "--topics", "Original", "--api-key", "replace_me"]).status, 0);
  const result = run(home, profileScript, [
    "set", "--topics", "Replacement", "--positive-signals-json", '{"not":"an array"}',
  ]);
  assert.equal(result.status, 1);
  const profile = JSON.parse(await readFile(join(home, ".config/content-radar/profile.json"), "utf8"));
  assert.equal(profile.topics, "Original");
});
