#!/usr/bin/env -S npx tsx

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

type JsonRecord = Record<string, unknown>;

type Config = {
  vault_path?: unknown;
  x_profile_tweets_api_url?: unknown;
  x_page_limit?: unknown;
  x_max_pages_per_account?: unknown;
  x_max_credits_per_run?: unknown;
};

type AccountStatus = "complete" | "not_found" | "capped" | "error";

type AccountResult = {
  handle: string;
  status: AccountStatus;
  pages: number;
  credits_charged: number;
  received: number;
  reason: string | null;
  tweets: JsonRecord[];
};

const CONFIG_DIR = join(homedir(), ".config", "content-radar");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const ENV_PATH = join(CONFIG_DIR, ".env");
const EXPECTED_ENDPOINT =
  "https://api.socialfetch.dev/v1/twitter/profiles/{handle}/tweets";
const CREDIT_COST_PER_PAGE = 2;
const REQUEST_TIMEOUT_MS = 30_000;
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEnv(source: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const rawLine of source.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) fail(`Invalid .env line in ${ENV_PATH}; expected KEY=value.`);
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values.set(key, value);
  }
  return values;
}

async function readRequired(path: string, label: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`${label} is missing or unreadable: ${path}. ${detail}`);
  }
}

function positiveInteger(value: unknown, field: string, maximum?: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    fail(`"${field}" must be a positive integer in ${CONFIG_PATH}.`);
  }
  if (maximum !== undefined && value > maximum) {
    fail(`"${field}" must be at most ${maximum} in ${CONFIG_PATH}.`);
  }
  return value;
}

function parseArgs(args: string[]): {
  handles: string[];
  dryRun: boolean;
  now: Date;
  confirmedCredits: number | null;
} {
  const handles: string[] = [];
  let dryRun = false;
  let now = new Date();
  let confirmedCredits: number | null = null;
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (value === "--now") {
      const parsed = new Date(args[index + 1] ?? "");
      if (Number.isNaN(parsed.getTime())) fail("--now requires an ISO timestamp.");
      now = parsed;
      index += 1;
      continue;
    }
    if (value === "--confirm-credits") {
      const parsed = Number(args[index + 1] ?? "");
      if (!Number.isInteger(parsed) || parsed <= 0) {
        fail("--confirm-credits requires a positive integer.");
      }
      confirmedCredits = parsed;
      index += 1;
      continue;
    }
    if (value.startsWith("--")) fail(`Unknown option: ${value}`);
    const handle = value.trim().replace(/^@/u, "");
    if (handle) handles.push(handle);
  }
  return { handles: [...new Set(handles)], dryRun, now, confirmedCredits };
}

function safeReason(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError") return "request_timeout";
  if (error instanceof Error && error.name === "TimeoutError") return "request_timeout";
  return "network_error";
}

function tweetTimestamp(tweet: JsonRecord): number | null {
  const value = tweet.createdAt;
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function pageIsDescending(tweets: JsonRecord[], priorOldest: number | null): boolean {
  const timestamps = tweets.map(tweetTimestamp);
  if (timestamps.some((value) => value === null)) return false;
  const dates = timestamps as number[];
  if (priorOldest !== null && dates.length > 0 && dates[0] > priorOldest) return false;
  return dates.every((value, index) => index === 0 || dates[index - 1] >= value);
}

function requestUrl(handle: string, limit: number, cursor: string | null): URL {
  const endpoint = EXPECTED_ENDPOINT.replace("{handle}", encodeURIComponent(handle));
  const url = new URL(endpoint);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("includeReplies", "false");
  url.searchParams.set("includePinned", "false");
  if (cursor) url.searchParams.set("cursor", cursor);
  return url;
}

async function fetchAccount(options: {
  handle: string;
  key: string;
  limit: number;
  maxPages: number;
  cutoff: number;
  remainingCredits: () => number;
}): Promise<AccountResult> {
  const { handle, key, limit, maxPages, cutoff, remainingCredits } = options;
  const tweets: JsonRecord[] = [];
  const seen = new Set<string>();
  let pages = 0;
  let credits = 0;
  let cursor: string | null = null;
  let priorOldest: number | null = null;

  while (pages < maxPages) {
    if (remainingCredits() - credits < CREDIT_COST_PER_PAGE) {
      return { handle, status: "capped", pages, credits_charged: credits, received: tweets.length, reason: "run_credit_cap", tweets };
    }

    let response: Response;
    try {
      response = await fetch(requestUrl(handle, limit, cursor), {
        headers: { "x-api-key": key },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: safeReason(error), tweets };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: `http_${response.status}_invalid_json`, tweets };
    }

    if (!response.ok) {
      const code = isRecord(payload) && isRecord(payload.error) && typeof payload.error.code === "string"
        ? payload.error.code
        : `http_${response.status}`;
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: code, tweets };
    }
    if (!isRecord(payload) || !isRecord(payload.data) || !isRecord(payload.meta)) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "invalid_success_envelope", tweets };
    }

    const charged = payload.meta.creditsCharged;
    if (!Number.isInteger(charged) || (charged as number) < 0 || (charged as number) > CREDIT_COST_PER_PAGE) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "invalid_credit_charge", tweets };
    }
    credits += charged as number;
    pages += 1;

    const lookupStatus = payload.data.lookupStatus;
    if (lookupStatus === "not_found") {
      return { handle, status: "not_found", pages, credits_charged: credits, received: tweets.length, reason: null, tweets };
    }
    if (lookupStatus !== "found" || !Array.isArray(payload.data.tweets) || !isRecord(payload.data.page)) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "invalid_timeline_payload", tweets };
    }

    const pageTweets = payload.data.tweets.filter(isRecord);
    if (pageTweets.length !== payload.data.tweets.length || !pageIsDescending(pageTweets, priorOldest)) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "ambiguous_timeline_order", tweets };
    }
    for (const tweet of pageTweets) {
      if (typeof tweet.id !== "string" || !tweet.id) {
        return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "tweet_without_id", tweets };
      }
      if (!seen.has(tweet.id)) {
        seen.add(tweet.id);
        tweets.push(tweet);
      }
    }

    const timestamps = pageTweets.map(tweetTimestamp) as number[];
    const oldest = timestamps.length > 0 ? Math.min(...timestamps) : null;
    if (oldest !== null) priorOldest = oldest;
    const hasMore = payload.data.page.hasMore === true;
    const nextCursor = typeof payload.data.page.nextCursor === "string" && payload.data.page.nextCursor
      ? payload.data.page.nextCursor
      : null;

    if (oldest !== null && oldest < cutoff) {
      return { handle, status: "complete", pages, credits_charged: credits, received: tweets.length, reason: null, tweets };
    }
    if (!hasMore) {
      return { handle, status: "complete", pages, credits_charged: credits, received: tweets.length, reason: null, tweets };
    }
    if (pageTweets.length === 0 || !nextCursor) {
      return { handle, status: "error", pages, credits_charged: credits, received: tweets.length, reason: "ambiguous_empty_page", tweets };
    }
    cursor = nextCursor;
  }

  return { handle, status: "capped", pages, credits_charged: credits, received: tweets.length, reason: "account_page_cap", tweets };
}

async function main(): Promise<void> {
  const { handles, dryRun, now, confirmedCredits } = parseArgs(process.argv.slice(2));
  if (handles.length === 0) fail("Pass one or more X handles.");

  let config: Config;
  try {
    config = JSON.parse(await readRequired(CONFIG_PATH, "Local config")) as Config;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Invalid JSON in ${CONFIG_PATH}. ${detail}`);
  }
  if (typeof config.vault_path !== "string" || !config.vault_path.trim()) {
    fail(`Missing non-empty "vault_path" in ${CONFIG_PATH}.`);
  }
  if (config.x_profile_tweets_api_url !== EXPECTED_ENDPOINT) {
    fail(`"x_profile_tweets_api_url" must be exactly ${EXPECTED_ENDPOINT}.`);
  }
  const pageLimit = positiveInteger(config.x_page_limit, "x_page_limit", 100);
  const maxPages = positiveInteger(config.x_max_pages_per_account, "x_max_pages_per_account", 25);
  const maxCredits = positiveInteger(config.x_max_credits_per_run, "x_max_credits_per_run");
  const minimumFirstPageCredits = handles.length * CREDIT_COST_PER_PAGE;

  const cutoff = new Date(now.getTime() - WINDOW_MS);
  const period = { start: cutoff.toISOString(), end: now.toISOString() };
  if (dryRun) {
    process.stdout.write(`${JSON.stringify({
      mode: "dry-run",
      provider: "socialfetch",
      endpoint: EXPECTED_ENDPOINT,
      accounts: handles.length,
      handles,
      period,
      page_limit: pageLimit,
      max_pages_per_account: maxPages,
      credit_cost_per_page: CREDIT_COST_PER_PAGE,
      run_credit_cap: maxCredits,
      minimum_first_page_credits: minimumFirstPageCredits,
      budget_sufficient_for_all_accounts: maxCredits >= minimumFirstPageCredits,
      theoretical_account_page_credits: handles.length * maxPages * CREDIT_COST_PER_PAGE,
      replies: "excluded_by_request_and_filtered_locally",
      pinned: false,
    })}\n`);
    return;
  }

  if (maxCredits < minimumFirstPageCredits) {
    fail(`"x_max_credits_per_run" must allow at least one ${CREDIT_COST_PER_PAGE}-credit page per account; dry-run requires ${minimumFirstPageCredits}.`);
  }

  if (confirmedCredits !== maxCredits) {
    fail(`Refusing a metered run. Repeat the configured cap explicitly with --confirm-credits ${maxCredits}.`);
  }
  const env = parseEnv(await readRequired(ENV_PATH, "Local environment file"));
  const key = env.get("SOCIALFETCH_API_KEY");
  if (!key || key === "replace_me") fail(`Missing SOCIALFETCH_API_KEY in ${ENV_PATH}.`);

  const accounts: AccountResult[] = [];
  let totalCredits = 0;
  for (const handle of handles) {
    const result = await fetchAccount({
      handle,
      key,
      limit: pageLimit,
      maxPages,
      cutoff: cutoff.getTime(),
      remainingCredits: () => maxCredits - totalCredits,
    });
    totalCredits += result.credits_charged;
    accounts.push(result);
  }

  const coverageComplete = accounts.every((account) => account.status === "complete" || account.status === "not_found");
  process.stdout.write(`${JSON.stringify({
    provider: "socialfetch",
    period,
    coverage_complete: coverageComplete,
    totals: {
      accounts: accounts.length,
      pages: accounts.reduce((sum, account) => sum + account.pages, 0),
      credits_charged: totalCredits,
      tweets_received: accounts.reduce((sum, account) => sum + account.received, 0),
    },
    accounts,
  })}\n`);
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`Unexpected fetch failure: ${detail}`);
});
