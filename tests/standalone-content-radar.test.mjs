import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const skillRoot = join(root, "plugins/content-radar/skills/content-radar");

test("the shipped skill has no Obsidian or Vault runtime dependency", async () => {
  const files = execFileSync("rg", ["--files", skillRoot], { encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean);
  for (const file of files) {
    const text = await readFile(file, "utf8");
    assert.doesNotMatch(text, /obsidian|vault_path|<vault_path>|\bvault\b/iu, file);
  }
});

test("the main workflow consumes the personal topics profile and configurable period", async () => {
  const skill = await readFile(join(skillRoot, "SKILL.md"), "utf8");
  const scoring = await readFile(join(skillRoot, "references/editorial-scoring.md"), "utf8");
  const output = await readFile(join(skillRoot, "references/output-format.md"), "utf8");

  assert.match(skill, /profile\.json/iu);
  assert.match(skill, /sources\.json/iu);
  assert.match(skill, /за какой период|what period|date range/iu);
  assert.match(scoring, /profile\.json.*topics|topics.*profile\.json/isu);
  assert.match(output, /~\/\.config\/content-radar\/data/iu);
});
