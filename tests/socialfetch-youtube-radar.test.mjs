import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const fetchScript = join(root, "plugins/content-radar/skills/content-radar/scripts/youtube/fetch.ts");
const normalizeScript = join(root, "plugins/content-radar/skills/content-radar/scripts/youtube/normalize.ts");

function runTsx(script, args = [], options = {}) {
  return spawnSync("npx", ["--yes", "tsx", script, ...args], {
    encoding: "utf8",
    ...options,
  });
}

async function configuredHome(token = "replace_me") {
  const home = await mkdtemp(join(tmpdir(), "content-radar-youtube-test-"));
  const configDir = join(home, ".config/content-radar");
  await mkdir(configDir, { recursive: true });
  await writeFile(
    join(configDir, "config.json"),
    JSON.stringify({
      data_dir: join(configDir, "data"),
      youtube_channel_videos_api_url:
        "https://api.socialfetch.dev/v1/youtube/channels/videos",
      youtube_max_pages_per_channel: 4,
      youtube_max_credits_per_run: 12,
    }),
  );
  await writeFile(join(configDir, ".env"), `SOCIALFETCH_API_KEY=${token}\n`);
  return home;
}

test("YouTube dry-run pins latest videos, extras and the weekly budget", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--dry-run", "--now", "2026-08-13T10:00:00Z", "@founder", "another_channel"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    mode: "dry-run",
    provider: "socialfetch",
    platform: "youtube",
    endpoint: "https://api.socialfetch.dev/v1/youtube/channels/videos",
    channels: 2,
    handles: ["founder", "another_channel"],
    period: { start: "2026-08-06T10:00:00.000Z", end: "2026-08-13T10:00:00.000Z" },
    sort_by: "latest",
    include_extras: true,
    shorts: "excluded_by_endpoint",
    transcripts: false,
    page_size: "provider-controlled",
    max_pages_per_channel: 4,
    credit_cost_per_page: 1,
    run_credit_cap: 12,
    minimum_first_page_credits: 2,
    budget_sufficient_for_all_channels: true,
    theoretical_channel_page_credits: 8,
  });
});

test("YouTube dry-run reports an insufficient cap before network access", async () => {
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

test("YouTube metered run requires explicit confirmation of its configured cap", async () => {
  const home = await configuredHome("sfk_test");
  const result = runTsx(fetchScript, ["--now", "2026-08-13T10:00:00Z", "founder"], {
    env: { ...process.env, HOME: home },
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /--confirm-credits 12/u);
  assert.equal(result.stdout, "");
});

test("YouTube confirmed run refuses a placeholder key before network access", async () => {
  const home = await configuredHome();
  const result = runTsx(
    fetchScript,
    ["--confirm-credits", "12", "--now", "2026-08-13T10:00:00Z", "founder"],
    { env: { ...process.env, HOME: home } },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing SOCIALFETCH_API_KEY/u);
  assert.equal(result.stdout, "");
});

test("YouTube normalize preserves title, description, engagement and duration", () => {
  const video = {
    id: "video123",
    url: "https://www.youtube.com/watch?v=video123",
    title: "Why SaaS should sell outcomes",
    description: "A practical positioning framework for founders.",
    thumbnailUrl: "https://i.ytimg.com/vi/video123/hqdefault.jpg",
    viewCount: 12500,
    publishedAt: "2026-08-12T10:00:00.000Z",
    durationSeconds: 900,
    channelTitle: "Founder Channel",
    likeCount: 625,
    commentCount: 75,
    genre: "Education",
  };
  const manifest = {
    provider: "socialfetch",
    platform: "youtube",
    period: { start: "2026-08-06T10:00:00.000Z", end: "2026-08-13T10:00:00.000Z" },
    coverage_complete: true,
    totals: { channels: 1, pages: 1, credits_charged: 1, videos_received: 2 },
    channels: [{
      handle: "founder",
      status: "complete",
      pages: 1,
      credits_charged: 1,
      received: 2,
      reason: null,
      videos: [video, { ...video, id: "old", publishedAt: "2026-08-01T10:00:00Z" }],
    }],
  };
  const result = runTsx(normalizeScript, [], { input: JSON.stringify(manifest) });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    provider: "socialfetch",
    platform: "youtube",
    period: manifest.period,
    coverage_complete: true,
    totals: { ...manifest.totals, videos_normalized: 1 },
    coverage: [{
      handle: "founder",
      status: "complete",
      reason: null,
      pages: 1,
      credits_charged: 1,
      received: 2,
      accepted: 1,
    }],
    videos: [{
      id: "video123",
      url: video.url,
      author: "founder",
      channel_title: "Founder Channel",
      published_at: video.publishedAt,
      title: video.title,
      description: video.description,
      metrics: {
        views: 12500,
        likes: 625,
        comments: 75,
        like_rate: 0.05,
        comment_rate: 0.006,
      },
      media: {
        duration_seconds: 900,
        genre: "Education",
      },
      discovery_context: {
        transcript_used: false,
        shorts_included: false,
      },
    }],
  });
});
