import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const root = new URL("..", import.meta.url).pathname;
const read = (path) => readFile(join(root, path), "utf8");

test("setup follows browser, key, topics, sources, tests, scoring, and first-run order", async () => {
  const setup = await read("plugins/content-radar/skills/content-radar-setup/SKILL.md");
  const flow = await read("plugins/content-radar/skills/content-radar-setup/references/setup-flow.md");
  const ordered = [
    "ego-browser",
    "SOCIALFETCH_API_KEY",
    "На какие темы вам интересно получать контент?",
    "X sources",
    "Telegram sources",
    "YouTube sources",
    "Site sources",
    "config.ts check",
    "sources.ts validate",
    "scoring",
    "За какой период",
  ];
  let cursor = -1;
  for (const marker of ordered) {
    const next = flow.indexOf(marker);
    assert.ok(next > cursor, `${marker} is missing or out of order`);
    cursor = next;
  }
  assert.match(setup, /references\/setup-flow\.md/u);
});

test("every platform source prompt explicitly supports Пропустить", async () => {
  const flow = await read("plugins/content-radar/skills/content-radar-setup/references/setup-flow.md");
  for (const platform of ["X", "Telegram", "YouTube", "Site"]) {
    assert.match(flow, new RegExp(`${platform}[^#]+Пропустить`, "isu"));
  }
});

test("browser setup treats ego-browser as external and verifies first-run onboarding", async () => {
  const flow = await read("plugins/content-radar/skills/content-radar-setup/references/setup-flow.md");
  assert.match(flow, /command -v ego-browser/u);
  assert.match(flow, /https:\/\/lite\.ego\.app\//u);
  assert.match(flow, /~\/\.local\/bin/u);
  assert.match(flow, /ego-browser ready/u);
  assert.match(flow, /не копировать|не включать.*плагин/isu);
});

test("source management exposes show, add, remove, enable, disable, validate, and propose prompts", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar-sources/SKILL.md");
  for (const command of ["покажи источники", "добавь источник", "удали источник", "включи источник", "отключи источник", "проверь источники", "предложи источники"]) {
    assert.match(skill, new RegExp(command, "iu"));
  }
  assert.match(skill, /scripts\/sources\.ts/iu);
  assert.match(skill, /подтвержден.*перед.*добав/isu);
});

test("both companion skills have valid UI prompts that name the skill", async () => {
  const setup = await read("plugins/content-radar/skills/content-radar-setup/agents/openai.yaml");
  const sources = await read("plugins/content-radar/skills/content-radar-sources/agents/openai.yaml");
  assert.match(setup, /\$content-radar-setup/u);
  assert.match(sources, /\$content-radar-sources/u);
});
