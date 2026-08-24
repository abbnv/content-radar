import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (path) => readFile(join(root, path), "utf8");

test("main skill routes all platforms, skipped sources, and requested periods", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar/SKILL.md");
  assert.match(skill, /X.*Telegram.*YouTube.*Site/isu);
  assert.match(skill, /sources\.json.*skipped/isu);
  assert.match(skill, /За какой период.*7 дней/isu);
  assert.match(skill, /--days N/u);
  assert.match(skill, /--confirm-long-period N/u);
  assert.match(skill, /X → Telegram → YouTube → Сайты/u);
});

test("Site uses the external browser, configurable cutoff, and independent artifacts", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar/SKILL.md");
  const rules = await read("plugins/content-radar/skills/content-radar/references/site-rules.md");
  const scoring = await read("plugins/content-radar/skills/content-radar/references/site-scoring.md");
  assert.match(skill, /внешн.*ego-browser|ego-browser.*внешн/isu);
  assert.match(rules, /sources\.json/iu);
  assert.match(rules, /start\/end.*cutoff/isu);
  assert.match(rules, /30.*(?:ссыл|links).*15.*стат.*90.*секунд/isu);
  assert.match(rules, /complete_browser.*partial_browser.*empty_browser.*error_browser/isu);
  assert.match(scoring, /Attention/iu);
  for (const kind of ["current", "archive"]) {
    const artifact = await read(`plugins/content-radar/skills/content-radar/assets/templates/radar-${kind}-site.md`);
    assert.match(artifact, /source_urls/u);
  }
});

test("metered platforms keep separate discovery and scoring rules", async () => {
  const youtubeRules = await read("plugins/content-radar/skills/content-radar/references/youtube-rules.md");
  const youtubeScoring = await read("plugins/content-radar/skills/content-radar/references/youtube-scoring.md");
  const telegramRules = await read("plugins/content-radar/skills/content-radar/references/telegram-rules.md");
  const telegramScoring = await read("plugins/content-radar/skills/content-radar/references/telegram-scoring.md");
  assert.match(youtubeRules, /title.*description/isu);
  assert.match(youtubeRules, /Shorts.*не/isu);
  assert.match(youtubeScoring, /view_velocity.*like_rate.*comment_rate/isu);
  assert.match(telegramRules, /публичн/iu);
  assert.match(telegramScoring, /views.*reactions/isu);
});

test("metered results are checkpointed before filtering and resumed without another API call", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar/SKILL.md");
  const format = await read("plugins/content-radar/skills/content-radar/references/output-format.md");
  assert.match(skill, /fetch\.ts \| normalize\.ts \| checkpoint\.ts save/isu);
  assert.match(skill, /checkpoint\.ts read.*без повторного/isu);
  assert.match(format, /24 часов/iu);
});

test("personal scoring uses profile topics while popularity stays in Attention", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar/SKILL.md");
  const scoring = await read("plugins/content-radar/skills/content-radar/references/editorial-scoring.md");
  assert.match(skill, /topics.*positive_signals.*exclusions.*custom_rules/isu);
  assert.match(scoring, /profile\.json/iu);
  for (const criterion of ["interestingness", "discussion_energy", "audience_match", "content_fuel", "payoff"]) {
    assert.ok(scoring.includes(`| \`${criterion}\` |`), `missing ${criterion}`);
  }
  assert.match(scoring, /популярность.*Attention|Attention.*популяр/isu);
});

test("platform templates preserve detailed cards and source URLs", async () => {
  for (const platform of ["x", "telegram", "youtube", "site"]) {
    for (const kind of ["current", "archive"]) {
      const artifact = await read(`plugins/content-radar/skills/content-radar/assets/templates/radar-${kind}-${platform}.md`);
      assert.match(artifact, /editorial-potential-v2/u);
      assert.match(artifact, /\| Editorial \| Attention \| Confidence \|/u);
      assert.match(artifact, /\[!idea\]/u);
      assert.match(artifact, /source_urls/u);
    }
  }
});

test("chat output stays compact and operational data stays in local artifacts", async () => {
  const skill = await read("plugins/content-radar/skills/content-radar/SKILL.md");
  const format = await read("plugins/content-radar/skills/content-radar/references/output-format.md");
  assert.match(skill, /`№ \| Score \| Тема \| Суть \| Почему цепляет`/u);
  assert.match(format, /~\/\.config\/content-radar\/data/iu);
  assert.match(format, /\| № \| Score \| Тема \| Суть \| Почему цепляет \|/u);
  assert.match(format, /period.*coverage.*credits/isu);
});

test("decisions and monthly review include every platform", async () => {
  const feedback = await read("plugins/content-radar/skills/content-radar/references/editorial-feedback.md");
  const monthly = await read("plugins/content-radar/skills/content-radar/references/monthly-review.md");
  const template = await read("plugins/content-radar/skills/content-radar/assets/templates/monthly-review.md");
  assert.match(feedback, /source_urls/u);
  assert.match(monthly, /X.*Telegram.*YouTube.*Site/isu);
  assert.match(template, /platforms: \[x, telegram, youtube, site\]/u);
});
