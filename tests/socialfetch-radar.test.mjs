import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fetchScript = join(root, "plugins/content-radar/skills/content-radar/scripts/x/fetch.ts");
const normalizeScript = join(root, "plugins/content-radar/skills/content-radar/scripts/x/normalize.ts");

function runTsx(script, args = [], options = {}) {
  return spawnSync("npx", ["--yes", "tsx", script, ...args], {
    encoding: "utf8",
    ...options,
  });
}

async function configuredHome(token = "replace_me") {
  const home = await mkdtemp(join(tmpdir(), "content-radar-test-"));
  const configDir = join(home, ".config/content-radar");
  await mkdir(configDir, { recursive: true });
  await writeFile(
    join(configDir, "config.json"),
    JSON.stringify({
      data_dir: join(configDir, "data"),
      x_profile_tweets_api_url:
        "https://api.socialfetch.dev/v1/twitter/profiles/{handle}/tweets",
      x_page_limit: 100,
      x_max_pages_per_account: 5,
      x_max_credits_per_run: 20,
    }),
  );
  await writeFile(join(configDir, ".env"), `SOCIALFETCH_API_KEY=${token}\n`);
  return home;
}

test("dry-run describes the exact weekly SocialFetch budget without reading the API key", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--dry-run", "--now", "2026-08-12T15:30:00Z", "@levelsio", "another_founder"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    mode: "dry-run",
    provider: "socialfetch",
    endpoint: "https://api.socialfetch.dev/v1/twitter/profiles/{handle}/tweets",
    accounts: 2,
    handles: ["levelsio", "another_founder"],
    period: { start: "2026-08-05T15:30:00.000Z", end: "2026-08-12T15:30:00.000Z" },
    page_limit: 100,
    max_pages_per_account: 5,
    credit_cost_per_page: 2,
    run_credit_cap: 20,
    minimum_first_page_credits: 4,
    budget_sufficient_for_all_accounts: true,
    theoretical_account_page_credits: 20,
    replies: "excluded_by_request_and_filtered_locally",
    pinned: false,
  });
});

test("X dry-run uses a requested rolling date window", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--dry-run", "--now", "2026-08-24T12:00:00Z", "--days", "14", "openai"],
    { env: { ...process.env, HOME: home } },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).period, {
    start: "2026-08-10T12:00:00.000Z",
    end: "2026-08-24T12:00:00.000Z",
  });
});

test("X dry-run reports an insufficient cap before any network access", async () => {
  const home = await configuredHome();
  const handles = Array.from({ length: 11 }, (_, index) => `founder_${index}`);
  const result = runTsx(fetchScript, ["--dry-run", ...handles], {
    env: { ...process.env, HOME: home },
  });

  assert.equal(result.status, 0, result.stderr);
  const preview = JSON.parse(result.stdout);
  assert.equal(preview.minimum_first_page_credits, 22);
  assert.equal(preview.budget_sufficient_for_all_accounts, false);
});

test("metered run requires explicit confirmation of the configured credit cap", async () => {
  const home = await configuredHome("sfk_test");
  const result = runTsx(fetchScript, ["--now", "2026-08-12T15:30:00Z", "levelsio"], {
    env: { ...process.env, HOME: home },
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /--confirm-credits 20/u);
  assert.equal(result.stdout, "");
});

test("confirmed run refuses a placeholder key before network access", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--confirm-credits", "20", "--now", "2026-08-12T15:30:00Z", "levelsio"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing SOCIALFETCH_API_KEY/u);
  assert.equal(result.stdout, "");
});

test("normalize filters replies, retweets and out-of-window rows while preserving coverage", () => {
  const baseTweet = {
    id: "2087493947656434079",
    url: "https://x.com/founder/status/2087493947656434079",
    text: "We changed onboarding and activation increased.",
    createdAt: "2026-08-12T10:58:35.000Z",
    conversationId: "2087493947656434079",
    inReplyToStatusId: null,
    quotedStatusId: "2087000000000000000",
    retweetTweetId: null,
    author: { handle: "founder" },
    metrics: { likes: 197, retweets: 28, replies: 421, quotes: 3, views: 23073, bookmarkCount: 181 },
    isReply: false,
    isRetweet: false,
    isQuote: true,
  };
  const manifest = {
    provider: "socialfetch",
    period: { start: "2026-08-05T15:30:00.000Z", end: "2026-08-12T15:30:00.000Z" },
    coverage_complete: true,
    totals: { accounts: 1, pages: 2, credits_charged: 4, tweets_received: 4 },
    accounts: [{
      handle: "founder",
      status: "complete",
      pages: 2,
      credits_charged: 4,
      received: 4,
      reason: null,
      tweets: [
        baseTweet,
        { ...baseTweet, id: "reply", isReply: true, inReplyToStatusId: "parent" },
        { ...baseTweet, id: "retweet", isRetweet: true },
        { ...baseTweet, id: "old", createdAt: "2026-08-04T10:00:00.000Z" },
      ],
    }],
  };
  const result = runTsx(normalizeScript, [], { input: JSON.stringify(manifest) });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    provider: "socialfetch",
    period: manifest.period,
    coverage_complete: true,
    totals: { ...manifest.totals, tweets_normalized: 1 },
    coverage: [{
      handle: "founder",
      status: "complete",
      reason: null,
      pages: 2,
      credits_charged: 4,
      received: 4,
      accepted: 1,
    }],
    tweets: [{
      id: baseTweet.id,
      url: baseTweet.url,
      author: "founder",
      published_at: baseTweet.createdAt,
      text: baseTweet.text,
      metrics: {
        views: 23073,
        likes: 197,
        reposts: 28,
        replies: 421,
        quotes: 3,
        bookmarks: 181,
        author_followers: null,
      },
      thread_context: {
        conversation_id: baseTweet.conversationId,
        is_reply: false,
        in_reply_to_status_id: null,
        is_quote: true,
        quote_id: baseTweet.quotedStatusId,
      },
    }],
  });
});
