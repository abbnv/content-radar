import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const configScript = join(root, "plugins/content-radar/skills/content-radar/scripts/config.ts");
const sourcesScript = join(root, "plugins/content-radar/skills/content-radar/scripts/sources.ts");

function run(home, script, args) {
  return spawnSync("npx", ["tsx", script, ...args], {
    cwd: root,
    env: { ...process.env, HOME: home },
    encoding: "utf8",
  });
}

async function initializedHome() {
  const home = await mkdtemp(join(tmpdir(), "content-radar-sources-"));
  const result = run(home, configScript, ["init", "--topics", "AI", "--api-key", "sf_test"]);
  assert.equal(result.status, 0, result.stderr);
  return home;
}

test("each platform can be explicitly skipped without blocking the others", async () => {
  const home = await initializedHome();
  for (const platform of ["x", "telegram", "youtube", "site"]) {
    const result = run(home, sourcesScript, ["skip", platform]);
    assert.equal(result.status, 0, result.stderr);
  }
  const listed = run(home, sourcesScript, ["list"]);
  assert.equal(listed.status, 0, listed.stderr);
  const payload = JSON.parse(listed.stdout);
  assert.deepEqual(
    Object.fromEntries(Object.entries(payload.platforms).map(([name, value]) => [name, value.skipped])),
    { x: true, telegram: true, youtube: true, site: true },
  );
});

test("add normalizes platform links, prevents duplicates, and unskips the platform", async () => {
  const home = await initializedHome();
  assert.equal(run(home, sourcesScript, ["skip", "x"]).status, 0);

  const cases = [
    ["x", "https://x.com/OpenAI", "openai", "https://x.com/openai"],
    ["telegram", "https://t.me/durov", "durov", "https://t.me/durov"],
    ["youtube", "https://www.youtube.com/@OpenAI", "openai", "https://www.youtube.com/@openai"],
    ["site", "https://example.com/news/", "example.com/news", "https://example.com/news"],
  ];

  for (const [platform, input, handle, link] of cases) {
    const added = run(home, sourcesScript, ["add", platform, input]);
    assert.equal(added.status, 0, added.stderr);
    const source = JSON.parse(added.stdout).source;
    assert.equal(source.id, `${platform}:${handle}`);
    assert.equal(source.handle, handle);
    assert.equal(source.link, link);
    assert.equal(source.active, true);
  }

  const duplicate = run(home, sourcesScript, ["add", "x", "@OpenAI"]);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /already exists/iu);

  const listed = JSON.parse(run(home, sourcesScript, ["list", "x"]).stdout);
  assert.equal(listed.skipped, false);
  assert.equal(listed.sources.length, 1);
});

test("disable, enable, and remove update a source by stable id", async () => {
  const home = await initializedHome();
  assert.equal(run(home, sourcesScript, ["add", "telegram", "@durov"]).status, 0);

  assert.equal(run(home, sourcesScript, ["disable", "telegram:durov"]).status, 0);
  let listed = JSON.parse(run(home, sourcesScript, ["list", "telegram"]).stdout);
  assert.equal(listed.sources[0].active, false);

  assert.equal(run(home, sourcesScript, ["enable", "telegram:durov"]).status, 0);
  listed = JSON.parse(run(home, sourcesScript, ["list", "telegram"]).stdout);
  assert.equal(listed.sources[0].active, true);

  assert.equal(run(home, sourcesScript, ["remove", "telegram:durov"]).status, 0);
  listed = JSON.parse(run(home, sourcesScript, ["list", "telegram"]).stdout);
  assert.deepEqual(listed.sources, []);
});

test("validate reports active counts and accepts explicitly skipped platforms", async () => {
  const home = await initializedHome();
  assert.equal(run(home, sourcesScript, ["add", "x", "@openai"]).status, 0);
  assert.equal(run(home, sourcesScript, ["skip", "telegram"]).status, 0);
  assert.equal(run(home, sourcesScript, ["skip", "youtube"]).status, 0);
  assert.equal(run(home, sourcesScript, ["skip", "site"]).status, 0);

  const result = run(home, sourcesScript, ["validate"]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ready, true);
  assert.deepEqual(report.active_sources, { x: 1, telegram: 0, youtube: 0, site: 0 });
  assert.deepEqual(report.skipped, ["telegram", "youtube", "site"]);
});
