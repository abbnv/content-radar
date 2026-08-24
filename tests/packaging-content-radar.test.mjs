import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;

test("repository is an installable Codex marketplace with a nested plugin", async () => {
  const marketplace = JSON.parse(await readFile(join(root, ".agents/plugins/marketplace.json"), "utf8"));
  assert.equal(marketplace.name, "content-radar");
  assert.equal(marketplace.plugins.length, 1);
  const entry = marketplace.plugins[0];
  assert.equal(entry.name, "content-radar");
  assert.deepEqual(entry.source, { source: "local", path: "./plugins/content-radar" });
  assert.deepEqual(entry.policy, { installation: "AVAILABLE", authentication: "ON_INSTALL" });
  await access(join(root, entry.source.path, ".codex-plugin/plugin.json"));
});

test("README documents public installation, external dependencies, setup, and updates", async () => {
  const readme = await readFile(join(root, "README.md"), "utf8");
  for (const required of [
    "codex plugin marketplace add abbnv/content-radar --ref main",
    "codex plugin add content-radar@content-radar",
    "ego (lite)",
    "Social Fetch",
    "$content-radar-setup",
    "Пропустить",
    "последние 7 дней",
    "codex plugin marketplace upgrade content-radar",
  ]) {
    assert.match(readme, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "u"));
  }
});
