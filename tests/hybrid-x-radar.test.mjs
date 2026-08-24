import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const script = join(root, "plugins/content-radar/skills/content-radar/scripts/x/hybrid.ts");

function run(args, input) {
  return spawnSync("npx", ["--yes", "tsx", script, ...args], { encoding: "utf8", input });
}

const social = {
  provider: "socialfetch",
  period: { start: "2026-08-14T00:00:00.000Z", end: "2026-08-21T00:00:00.000Z" },
  coverage_complete: false,
  totals: { pages: 4, credits_charged: 8, tweets_normalized: 2 },
  coverage: [
    { handle: "good", status: "complete", reason: null, pages: 1, credits_charged: 2, received: 2, accepted: 2 },
    { handle: "missing", status: "not_found", reason: null, pages: 1, credits_charged: 2, received: 0, accepted: 0 },
    { handle: "broken", status: "error", reason: "ambiguous_empty_page", pages: 1, credits_charged: 2, received: 0, accepted: 0 },
    { handle: "short", status: "capped", reason: "account_page_cap", pages: 1, credits_charged: 2, received: 0, accepted: 0 },
  ],
  tweets: [
    { id: "1", author: "good", url: "https://x.com/good/status/1", published_at: "2026-08-20T00:00:00.000Z", text: "one", metrics: { likes: 1 }, thread_context: {} },
    { id: "2", author: "good", url: "https://x.com/good/status/2", published_at: "2026-08-19T00:00:00.000Z", text: "two", metrics: { likes: 2 }, thread_context: {} },
  ],
};

test("route sends not_found, error and capped accounts to browser but skips complete", () => {
  const result = run(["route"], JSON.stringify(social));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    handles: ["missing", "broken", "short"],
    max_scrolls: 20,
    max_account_seconds: 60,
  });
});

test("merge scores partial browser posts and deduplicates by tweet id", async () => {
  const directory = await mkdtemp(join(tmpdir(), "content-radar-hybrid-"));
  const browserPath = join(directory, "browser.json");
  const browser = {
    provider: "ego-browser",
    period: social.period,
    coverage: [
      { handle: "missing", status: "partial_browser", reason: "scroll_limit", scrolls: 20, elapsed_ms: 30000, received: 2, accepted: 2 },
      { handle: "broken", status: "empty_browser", reason: "no_usable_posts", scrolls: 3, elapsed_ms: 5000, received: 0, accepted: 0 },
      { handle: "short", status: "complete_browser", reason: "past_cutoff", scrolls: 4, elapsed_ms: 6000, received: 1, accepted: 1 },
    ],
    tweets: [
      { id: "1", author: "missing", url: "https://x.com/missing/status/1", published_at: "2026-08-20T01:00:00.000Z", text: "browser wins duplicate", metrics: { likes: 5 }, thread_context: {} },
      { id: "3", author: "missing", url: "https://x.com/missing/status/3", published_at: "2026-08-20T00:00:00.000Z", text: "partial but useful", metrics: { likes: 3 }, thread_context: {} },
      { id: "4", author: "short", url: "https://x.com/short/status/4", published_at: "2026-08-18T00:00:00.000Z", text: "recovered", metrics: { likes: 4 }, thread_context: {} },
    ],
  };
  await writeFile(browserPath, JSON.stringify(browser));

  const result = run(["merge", browserPath], JSON.stringify(social));
  assert.equal(result.status, 0, result.stderr);
  const merged = JSON.parse(result.stdout);
  assert.equal(merged.provider, "hybrid");
  assert.equal(merged.collection_mode, "socialfetch_then_browser");
  assert.equal(merged.coverage_complete, false);
  assert.deepEqual(merged.tweets.map((tweet) => tweet.id).sort(), ["1", "2", "3", "4"]);
  assert.equal(merged.tweets.find((tweet) => tweet.id === "1").text, "browser wins duplicate");
  assert.equal(merged.coverage.find((row) => row.handle === "good").status, "complete_socialfetch");
  assert.equal(merged.coverage.find((row) => row.handle === "missing").status, "partial_browser");
  assert.equal(merged.coverage.find((row) => row.handle === "broken").status, "empty_browser");
  assert.equal(merged.coverage.find((row) => row.handle === "short").status, "complete_browser");
  assert.equal(merged.totals.browser_accounts, 3);
  assert.equal(merged.totals.tweets_normalized, 4);
});
