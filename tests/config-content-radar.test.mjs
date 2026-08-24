import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const script = join(root, "plugins/content-radar/skills/content-radar/scripts/config.ts");

function run(home, args, env = {}) {
  return spawnSync("npx", ["tsx", script, ...args], {
    cwd: root,
    env: { ...process.env, HOME: home, ...env },
    encoding: "utf8",
  });
}

test("init creates a secure standalone profile without echoing the API key", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-config-"));
  const secret = "sf_test_secret_that_must_not_be_printed";
  const result = run(home, ["init", "--topics", "AI products and creator businesses", "--api-key", secret]);

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(secret));

  const configDir = join(home, ".config/content-radar");
  const config = JSON.parse(await readFile(join(configDir, "config.json"), "utf8"));
  const profile = JSON.parse(await readFile(join(configDir, "profile.json"), "utf8"));
  const sources = JSON.parse(await readFile(join(configDir, "sources.json"), "utf8"));
  const env = await readFile(join(configDir, ".env"), "utf8");

  assert.equal(config.default_period_days, 7);
  assert.equal(config.long_period_confirmation_days, 30);
  assert.equal(config.data_dir, join(configDir, "data"));
  assert.equal(profile.topics, "AI products and creator businesses");
  assert.deepEqual(profile.scoring.positive_signals, []);
  assert.deepEqual(profile.scoring.exclusions, []);
  assert.deepEqual(Object.keys(sources.platforms), ["x", "telegram", "youtube", "site"]);
  assert.match(env, /^SOCIALFETCH_API_KEY=sf_test_secret_that_must_not_be_printed\n$/u);
  assert.equal((await stat(join(configDir, ".env"))).mode & 0o777, 0o600);
});

test("check reports the external ego-browser and local configuration without network access", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-doctor-"));
  assert.equal(run(home, ["init", "--topics", "AI", "--api-key", "sf_test"]).status, 0);
  const bin = join(home, "bin");
  await mkdir(bin);
  const browser = join(bin, "ego-browser");
  await writeFile(browser, "#!/bin/sh\necho ego-browser-test\n");
  await chmod(browser, 0o755);

  const result = run(home, ["check"], { PATH: `${bin}:${process.env.PATH}` });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ego_browser.installed, true);
  assert.equal(report.socialfetch_api_key.configured, true);
  assert.equal(report.configuration.ready, true);
});

test("show returns the profile and config but never returns secrets", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-config-show-"));
  const secret = "sf_private_value";
  assert.equal(run(home, ["init", "--topics", "B2B marketing", "--api-key", secret]).status, 0);

  const result = run(home, ["show"]);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(secret));
  const shown = JSON.parse(result.stdout);
  assert.equal(shown.profile.topics, "B2B marketing");
  assert.equal(shown.secrets.socialfetch_api_key_configured, true);
});

test("init refuses to overwrite an existing user profile", async () => {
  const home = await mkdtemp(join(tmpdir(), "content-radar-config-existing-"));
  assert.equal(run(home, ["init", "--topics", "Original topics", "--api-key", "sf_original"]).status, 0);

  const second = run(home, ["init", "--topics", "Replacement", "--api-key", "sf_replacement"]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /already configured/iu);
  const profile = JSON.parse(await readFile(join(home, ".config/content-radar/profile.json"), "utf8"));
  const env = await readFile(join(home, ".config/content-radar/.env"), "utf8");
  assert.equal(profile.topics, "Original topics");
  assert.match(env, /sf_original/u);
  assert.doesNotMatch(env, /sf_replacement/u);
});
