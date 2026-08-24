import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fetchScript = join(root, "plugins/content-radar/skills/content-radar/scripts/telegram/fetch.ts");
const normalizeScript = join(root, "plugins/content-radar/skills/content-radar/scripts/telegram/normalize.ts");

function runTsx(script, args = [], options = {}) {
  return spawnSync("npx", ["--yes", "tsx", script, ...args], {
    encoding: "utf8",
    ...options,
  });
}

async function configuredHome(token = "replace_me") {
  const home = await mkdtemp(join(tmpdir(), "content-radar-telegram-test-"));
  const configDir = join(home, ".config/content-radar");
  await mkdir(configDir, { recursive: true });
  await writeFile(
    join(configDir, "config.json"),
    JSON.stringify({
      data_dir: join(configDir, "data"),
      telegram_channel_posts_api_url:
        "https://api.socialfetch.dev/v1/telegram/channels/{handle}/posts",
      telegram_max_pages_per_channel: 4,
      telegram_max_credits_per_run: 12,
    }),
  );
  await writeFile(join(configDir, ".env"), `SOCIALFETCH_API_KEY=${token}\n`);
  return home;
}

test("Telegram dry-run describes the weekly budget without reading the API key", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--dry-run", "--now", "2026-08-13T10:00:00Z", "@durov", "another_channel"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    mode: "dry-run",
    provider: "socialfetch",
    platform: "telegram",
    endpoint: "https://api.socialfetch.dev/v1/telegram/channels/{handle}/posts",
    channels: 2,
    handles: ["durov", "another_channel"],
    period: { start: "2026-08-06T10:00:00.000Z", end: "2026-08-13T10:00:00.000Z" },
    page_size: "provider-controlled",
    max_pages_per_channel: 4,
    credit_cost_per_page: 1,
    run_credit_cap: 12,
    minimum_first_page_credits: 2,
    budget_sufficient_for_all_channels: true,
    theoretical_channel_page_credits: 8,
    groups: "unsupported",
    media_download: false,
  });
});

test("Telegram dry-run reports an insufficient cap before any network access", async () => {
  const home = await configuredHome();
  const handles = Array.from({ length: 13 }, (_, index) => `channel_${index}`);
  const result = runTsx(fetchScript, ["--dry-run", ...handles], {
    env: { ...process.env, HOME: home },
  });

  assert.equal(result.status, 0, result.stderr);
  const preview = JSON.parse(result.stdout);
  assert.equal(preview.minimum_first_page_credits, 13);
  assert.equal(preview.budget_sufficient_for_all_channels, false);
});

test("Telegram metered run requires explicit confirmation of its configured cap", async () => {
  const home = await configuredHome("sfk_test");
  const result = runTsx(fetchScript, ["--now", "2026-08-13T10:00:00Z", "durov"], {
    env: { ...process.env, HOME: home },
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /--confirm-credits 12/u);
  assert.equal(result.stdout, "");
});

test("Telegram confirmed run refuses a placeholder key before network access", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--confirm-credits", "12", "--now", "2026-08-13T10:00:00Z", "durov"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing SOCIALFETCH_API_KEY/u);
  assert.equal(result.stdout, "");
});

test("Telegram normalize preserves views, reactions, forwarding and reply context", () => {
  const post = {
    postId: "100",
    text: "A strong <b>product thesis</b><br>with a <a href=\"https://example.com\">source</a>",
    date: "2026-08-12T10:00:00+00:00",
    views: 1200,
    forwardedFrom: "Original Channel",
    replyTo: { postId: "98", authorName: "Founder", text: "Earlier context" },
    photoUrls: ["https://cdn.example.com/photo.jpg"],
    videoUrl: null,
    reactions: [
      { emoji: "🔥", count: 20 },
      { emoji: "👍", count: 10 },
    ],
  };
  const manifest = {
    provider: "socialfetch",
    platform: "telegram",
    period: { start: "2026-08-06T10:00:00.000Z", end: "2026-08-13T10:00:00.000Z" },
    coverage_complete: true,
    totals: { channels: 1, pages: 1, credits_charged: 1, posts_received: 2 },
    channels: [{
      handle: "founder_channel",
      status: "complete",
      pages: 1,
      credits_charged: 1,
      received: 2,
      reason: null,
      posts: [post, { ...post, postId: "old", date: "2026-08-01T10:00:00Z" }],
    }],
  };
  const result = runTsx(normalizeScript, [], { input: JSON.stringify(manifest) });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    provider: "socialfetch",
    platform: "telegram",
    period: manifest.period,
    coverage_complete: true,
    totals: { ...manifest.totals, posts_normalized: 1 },
    coverage: [{
      handle: "founder_channel",
      status: "complete",
      reason: null,
      pages: 1,
      credits_charged: 1,
      received: 2,
      accepted: 1,
    }],
    posts: [{
      id: "founder_channel:100",
      platform_id: "100",
      url: "https://t.me/founder_channel/100",
      author: "founder_channel",
      published_at: "2026-08-12T10:00:00.000Z",
      text: "A strong product thesis\nwith a source (https://example.com)",
      metrics: {
        views: 1200,
        reactions_total: 30,
        reaction_rate: 0.025,
        reactions: [
          { emoji: "🔥", custom_emoji_id: null, is_paid: false, count: 20 },
          { emoji: "👍", custom_emoji_id: null, is_paid: false, count: 10 },
        ],
      },
      thread_context: {
        forwarded_from: "Original Channel",
        reply_to_post_id: "98",
        reply_to_author: "Founder",
        reply_to_text: "Earlier context",
      },
      media: {
        has_photos: true,
        has_video: false,
      },
    }],
  });
});
