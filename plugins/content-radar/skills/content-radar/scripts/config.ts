#!/usr/bin/env -S npx tsx

import { constants } from "node:fs";
import { access, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  CONFIG_DIR,
  CONFIG_PATH,
  ENV_PATH,
  PROFILE_PATH,
  SOURCES_PATH,
  createDataDirectories,
  readJson,
  writeJson,
} from "./storage.ts";

type Arguments = { command: string; topics: string | null; apiKey: string | null };

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function parseArgs(values: string[]): Arguments {
  const command = values.shift() ?? "";
  let topics: string | null = null;
  let apiKey: string | null = null;
  while (values.length > 0) {
    const option = values.shift();
    const value = values.shift()?.trim() ?? "";
    if (!value) fail(`${option} requires a non-empty value.`);
    if (option === "--topics") topics = value;
    else if (option === "--api-key") apiKey = value;
    else fail(`Unknown option: ${option}`);
  }
  return { command, topics, apiKey };
}

async function init(topics: string | null, apiKey: string | null): Promise<void> {
  if (!topics) fail("init requires --topics.");
  if (!apiKey) fail("init requires --api-key.");
  try {
    await readFile(CONFIG_PATH);
    fail(`Content Radar is already configured at ${CONFIG_DIR}.`);
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
  }
  const dataDir = join(CONFIG_DIR, "data");
  await mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  await chmod(CONFIG_DIR, 0o700);
  await createDataDirectories(dataDir);
  await writeJson(CONFIG_PATH, {
    version: 1,
    data_dir: dataDir,
    default_period_days: 7,
    long_period_confirmation_days: 30,
    x_profile_tweets_api_url: "https://api.socialfetch.dev/v1/twitter/profiles/{handle}/tweets",
    x_page_limit: 100,
    x_max_pages_per_account: 5,
    x_max_credits_per_run: 20,
    telegram_channel_posts_api_url: "https://api.socialfetch.dev/v1/telegram/channels/{handle}/posts",
    telegram_max_pages_per_channel: 5,
    telegram_max_credits_per_run: 20,
    youtube_channel_videos_api_url: "https://api.socialfetch.dev/v1/youtube/channels/videos",
    youtube_max_pages_per_channel: 5,
    youtube_max_credits_per_run: 20,
  });
  await writeJson(PROFILE_PATH, {
    version: 1,
    topics,
    scoring: { positive_signals: [], exclusions: [], custom_rules: [] },
  });
  await writeJson(SOURCES_PATH, {
    version: 1,
    platforms: Object.fromEntries(
      ["x", "telegram", "youtube", "site"].map((platform) => [platform, { skipped: false, sources: [] }]),
    ),
  });
  await writeFile(ENV_PATH, `SOCIALFETCH_API_KEY=${apiKey}\n`, { mode: 0o600 });
  await chmod(ENV_PATH, 0o600);
  process.stdout.write(`${JSON.stringify({ configured: true, config_dir: CONFIG_DIR })}\n`);
}

async function show(): Promise<void> {
  const [config, profile, env] = await Promise.all([
    readJson(CONFIG_PATH),
    readJson(PROFILE_PATH),
    readFile(ENV_PATH, "utf8"),
  ]);
  const configured = /^SOCIALFETCH_API_KEY=.+$/mu.test(env) && !/^SOCIALFETCH_API_KEY=replace_me$/mu.test(env);
  process.stdout.write(`${JSON.stringify({ config, profile, secrets: { socialfetch_api_key_configured: configured } }, null, 2)}\n`);
}

async function check(): Promise<void> {
  let browserInstalled = false;
  for (const directory of (process.env.PATH ?? "").split(":")) {
    if (!directory) continue;
    try {
      await access(join(directory, "ego-browser"), constants.X_OK);
      browserInstalled = true;
      break;
    } catch {
      // Continue through PATH without launching the browser.
    }
  }
  let filesReady = true;
  let env = "";
  try {
    await Promise.all([readFile(CONFIG_PATH), readFile(PROFILE_PATH), readFile(SOURCES_PATH)]);
    env = await readFile(ENV_PATH, "utf8");
  } catch {
    filesReady = false;
  }
  const keyConfigured = /^SOCIALFETCH_API_KEY=.+$/mu.test(env) && !/^SOCIALFETCH_API_KEY=replace_me$/mu.test(env);
  process.stdout.write(`${JSON.stringify({
    ego_browser: { installed: browserInstalled },
    socialfetch_api_key: { configured: keyConfigured },
    configuration: { ready: filesReady && keyConfigured },
    ready: browserInstalled && filesReady && keyConfigured,
  }, null, 2)}\n`);
  if (!browserInstalled || !filesReady || !keyConfigured) process.exitCode = 1;
}

const args = parseArgs(process.argv.slice(2));
if (args.command === "init") await init(args.topics, args.apiKey);
else if (args.command === "show") await show();
else if (args.command === "check") await check();
else fail("Use config.ts init --topics <text> --api-key <key>, config.ts show, or config.ts check.");
