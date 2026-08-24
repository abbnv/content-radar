import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

async function read(path) {
  return readFile(join(root, path), "utf8");
}

test("skill supports combined and platform-specific radar commands", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  assert.match(skill, /собери радар/u);
  assert.match(skill, /собери X-радар/u);
  assert.match(skill, /собери Telegram-радар/u);
  assert.match(skill, /собери YouTube-радар/u);
  assert.match(skill, /собери Сайт-радар/u);
  assert.ok(skill.indexOf("таблицу X") < skill.indexOf("таблицу Telegram"));
  assert.ok(skill.indexOf("таблицу Telegram") < skill.indexOf("таблицу YouTube"));
  assert.ok(skill.indexOf("таблицу YouTube") < skill.indexOf("таблицу Сайты"));
});

test("Site has a free ego-browser workflow and independent operational artifacts", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  const rules = await read("skills/content-radar/references/site-rules.md");
  const scoring = await read("skills/content-radar/references/site-scoring.md");
  const sources = await read("skills/content-radar/assets/templates/accounts-site.md");
  const current = await read("skills/content-radar/assets/templates/radar-current-site.md");
  const archive = await read("skills/content-radar/assets/templates/radar-archive-site.md");
  const run = await read("skills/content-radar/assets/templates/run-log-site.md");
  const state = JSON.parse(await read("skills/content-radar/assets/templates/state-site.json"));

  assert.match(rules, /ego-browser/u);
  assert.match(skill, /vault_path.*radar\/sources\/site\.md/isu);
  assert.match(rules, /vault_path.*radar\/sources\/site\.md/isu);
  assert.match(rules, /assets\/templates\/accounts-site\.md.*только.*отсутств/isu);
  assert.match(rules, /единственн.*рабоч.*источник.*Vault/isu);
  assert.match(rules, /сем(?:ь|и).*сут|seven.day/iu);
  assert.match(rules, /30.*ссыл/isu);
  assert.match(rules, /15.*стат/isu);
  assert.match(rules, /90.*секунд/isu);
  assert.match(rules, /complete_browser/u);
  assert.match(rules, /partial_browser.*скор/isu);
  assert.match(rules, /empty_browser/u);
  assert.match(rules, /error_browser/u);
  assert.match(rules, /canonical/iu);
  assert.match(rules, /дат.*неоднознач|неоднознач.*дат/isu);
  assert.match(rules, /не.*raw HTML|raw HTML.*не/isu);
  assert.doesNotMatch(rules, /confirm-credits/u);
  assert.match(scoring, /Attention/iu);
  assert.match(scoring, /метрик.*отсутств.*не.*сниж|отсутств.*метрик.*не.*сниж/isu);
  assert.match(sources, /https:\/\/example\.com\/news/u);
  for (const artifact of [current, archive]) {
    assert.match(artifact, /editorial-potential-v2\+site-attention-v1/u);
    assert.match(artifact, /source_urls/u);
  }
  assert.match(run, /ego-browser/u);
  assert.match(run, /partial_browser/u);
  assert.deepEqual(state, { version: 1, seen: {} });
});

test("YouTube has separate title-description discovery rules and operational templates", async () => {
  const rules = await read("skills/content-radar/references/youtube-rules.md");
  const scoring = await read("skills/content-radar/references/youtube-scoring.md");
  const sources = await read("skills/content-radar/assets/templates/accounts-youtube.md");
  const current = await read("skills/content-radar/assets/templates/radar-current-youtube.md");
  assert.match(rules, /title.*description/isu);
  assert.match(rules, /транскрипт.*research/isu);
  assert.match(rules, /Shorts.*не/isu);
  assert.match(scoring, /view_velocity/u);
  assert.match(scoring, /like_rate/u);
  assert.match(scoring, /comment_rate/u);
  assert.match(sources, /https:\/\/www\.youtube\.com\/@/u);
  assert.match(current, /source_urls/u);
});

test("unified decisions preserve platform and source URLs", async () => {
  const feedback = await read("skills/content-radar/references/editorial-feedback.md");
  const decisions = await read("skills/content-radar/assets/templates/decisions.md");
  assert.match(feedback, /source_urls/u);
  assert.match(decisions, /\| platform \|/u);
  assert.match(decisions, /\| source_urls \|/u);
});

test("Telegram has separate rules, scoring and operational templates", async () => {
  const rules = await read("skills/content-radar/references/telegram-rules.md");
  const scoring = await read("skills/content-radar/references/telegram-scoring.md");
  const sources = await read("skills/content-radar/assets/templates/accounts-telegram.md");
  const current = await read("skills/content-radar/assets/templates/radar-current-telegram.md");
  assert.match(rules, /публичн/u);
  assert.match(scoring, /views/u);
  assert.match(scoring, /reactions/u);
  assert.match(sources, /https:\/\/t\.me\//u);
  assert.match(current, /source_urls/u);
});

test("metered results are checkpointed before filtering and resumed without another API call", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  const format = await read("skills/content-radar/references/output-format.md");
  assert.match(skill, /fetch.*normalize.*checkpoint/isu);
  assert.match(skill, /checkpoint.*до.*фильтр/isu);
  assert.match(skill, /resume|read/iu);
  assert.match(skill, /не повторять.*API/isu);
  assert.match(format, /24 час/iu);
  assert.match(format, /права.*600/isu);
});

test("X uses browser fallback for every incomplete primary status and scores partial recovery", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  const browser = await read("skills/content-radar/references/x-browser-fallback.md");
  const format = await read("skills/content-radar/references/output-format.md");
  assert.match(skill, /not_found.*error.*capped/isu);
  assert.match(skill, /partial_browser.*скор/isu);
  assert.match(skill, /hybrid\.ts merge.*checkpoint\.ts replace x/isu);
  assert.match(browser, /20.*scroll/isu);
  assert.match(browser, /60.*секунд/isu);
  assert.match(browser, /pinned.*не.*cutoff/isu);
  assert.match(browser, /user takeover.*error_both/isu);
  assert.match(format, /complete_socialfetch/iu);
  assert.match(format, /complete_browser/iu);
  assert.match(format, /partial_browser/iu);
  assert.match(format, /empty_browser/iu);
  assert.match(format, /error_both/iu);
});

test("shared editorial scoring v2 rewards interesting source material across every platform", async () => {
  const scoring = await read("skills/content-radar/references/editorial-scoring.md");
  const xRules = await read("skills/content-radar/references/x-rules.md");
  const telegramRules = await read("skills/content-radar/references/telegram-rules.md");
  const youtubeRules = await read("skills/content-radar/references/youtube-rules.md");
  for (const criterion of ["interestingness", "discussion_energy", "audience_match", "content_fuel", "payoff"]) {
    assert.ok(scoring.includes(`| \`${criterion}\` |`), `missing ${criterion}`);
  }
  assert.match(scoring, /предпринимател.*маркетолог.*руководител/isu);
  assert.match(scoring, /смешн|юмор/iu);
  assert.match(scoring, /практическ.*не.*обязатель/isu);
  assert.match(scoring, /20.?30.*не.*квот/isu);
  assert.doesNotMatch(scoring, /\| `usefulness` \|/u);
  const siteRules = await read("skills/content-radar/references/site-rules.md");
  for (const rules of [xRules, telegramRules, youtubeRules, siteRules]) {
    assert.match(rules, /Editorial Potential|editorial-scoring/iu);
  }
});

test("radar output uses a compact comparison table followed by self-contained topic cards", async () => {
  const format = await read("skills/content-radar/references/output-format.md");
  assert.match(format, /\| Editorial \| Attention \| Confidence \| Тема материала \| Почему цепляет \| Форматы \| Статус \|/u);
  assert.match(format, /\[!idea\]/u);
  assert.match(format, /\*\*Суть:\*\*/u);
  assert.match(format, /2.?3.*предложен/isu);
  assert.match(format, /\*\*Research:\*\*/u);
  assert.match(format, /\*\*Источники:\*\*/u);
  assert.match(format, /telegram-post.*carousel.*thread.*reel/isu);

  for (const platform of ["x", "telegram", "youtube", "site"]) {
    for (const kind of ["current", "archive"]) {
      const template = await read(`skills/content-radar/assets/templates/radar-${kind}-${platform}.md`);
      assert.match(template, /editorial-potential-v2/u);
      assert.match(template, /\| Editorial \| Attention \| Confidence \| Тема материала \| Почему цепляет \| Форматы \| Статус \|/u);
      assert.match(template, /\[!idea\]/u);
      assert.match(template, /\*\*Суть:\*\*/u);
      assert.match(template, /\*\*Research:\*\*/u);
      assert.match(template, /\*\*Источники:\*\*/u);
    }
  }
});

test("YouTube cards disclose discovery basis while Telegram cards preserve native metrics", async () => {
  const format = await read("skills/content-radar/references/output-format.md");
  const youtubeRules = await read("skills/content-radar/references/youtube-rules.md");
  const telegramRules = await read("skills/content-radar/references/telegram-rules.md");
  assert.match(youtubeRules, /Суть.*title.*description/isu);
  assert.match(youtubeRules, /транскрипт.*research/isu);
  assert.match(telegramRules, /Суть.*длинн.*пост|длинн.*пост.*Суть/isu);
  assert.match(format, /Telegram.*views.*reactions/isu);
  assert.match(format, /YouTube.*views.*likes.*comments.*duration/isu);
});

test("chat response is a numbered editorial shortlist without operational columns", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  const format = await read("skills/content-radar/references/output-format.md");
  const response = format.split("## Ответ агента")[1]?.split("## Monthly review")[0] ?? "";

  assert.match(skill, /`№ \| Score \| Тема \| Суть \| Почему цепляет`/u);
  assert.match(response, /В X нашёл.*материал/isu);
  assert.match(response, /В Telegram нашёл.*материал/isu);
  assert.match(response, /В YouTube нашёл.*материал/isu);
  assert.match(response, /На сайтах нашёл.*материал/isu);
  assert.match(response, /\| № \| Score \| Тема \| Суть \| Почему цепляет \|/u);
  assert.match(response, /X: 1, 4.*Telegram: 2.*YouTube: 3.*Сайты: 2/isu);
  assert.doesNotMatch(response, /\|[^\n]*(Attention|Confidence|Статус|Форматы)[^\n]*\|/u);
  assert.doesNotMatch(response, /^> \[!idea\]/mu);
});

test("shared routing and review include the free Site platform", async () => {
  const skill = await read("skills/content-radar/SKILL.md");
  const format = await read("skills/content-radar/references/output-format.md");
  const feedback = await read("skills/content-radar/references/editorial-feedback.md");
  const monthly = await read("skills/content-radar/references/monthly-review.md");
  const monthlyTemplate = await read("skills/content-radar/assets/templates/monthly-review.md");
  const ui = await read("skills/content-radar/agents/openai.yaml");

  assert.match(skill, /Site|Сайт/u);
  assert.match(skill, /site-rules\.md/u);
  assert.match(skill, /checkpoint\.ts save site/u);
  assert.match(skill, /без.*confirm-credits|confirm-credits.*не/isu);
  assert.match(format, /radar\/sources\/site\.md/u);
  assert.match(format, /complete_browser.*partial_browser.*empty_browser.*error_browser/isu);
  assert.match(feedback, /Сайт|site/iu);
  assert.match(monthly, /Сайт|site/iu);
  assert.match(monthlyTemplate, /platforms: \[x, telegram, youtube, site\]/u);
  assert.match(ui, /X, Telegram, YouTube.*сайт/isu);
});
