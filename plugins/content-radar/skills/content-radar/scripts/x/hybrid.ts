#!/usr/bin/env -S npx tsx

import { readFile } from "node:fs/promises";

type JsonRecord = Record<string, unknown>;

const FALLBACK_STATUSES = new Set(["not_found", "error", "capped"]);

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function stdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function parseManifest(source: string, provider: string): JsonRecord {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    fail(`Expected valid ${provider} JSON.`);
  }
  if (!isRecord(value) || value.provider !== provider || !Array.isArray(value.coverage) || !Array.isArray(value.tweets)) {
    fail(`Expected normalized ${provider} manifest with coverage and tweets.`);
  }
  return value;
}

function coverageRows(manifest: JsonRecord): JsonRecord[] {
  return (manifest.coverage as unknown[]).map((row, index) => {
    if (!isRecord(row) || typeof row.handle !== "string" || typeof row.status !== "string") {
      fail(`Coverage row ${index} is invalid.`);
    }
    return row;
  });
}

function tweets(manifest: JsonRecord): JsonRecord[] {
  return (manifest.tweets as unknown[]).map((tweet, index) => {
    if (!isRecord(tweet) || typeof tweet.id !== "string" || !tweet.id) fail(`Tweet ${index} is invalid.`);
    return tweet;
  });
}

function route(social: JsonRecord): void {
  const handles = coverageRows(social)
    .filter((row) => FALLBACK_STATUSES.has(row.status as string))
    .map((row) => row.handle as string);
  process.stdout.write(`${JSON.stringify({ handles, max_scrolls: 20, max_account_seconds: 60 })}\n`);
}

async function merge(social: JsonRecord, browserPath: string | undefined): Promise<void> {
  if (!browserPath) fail("merge requires a browser manifest path.");
  const browser = parseManifest(await readFile(browserPath, "utf8"), "ego-browser");
  const browserCoverage = new Map(coverageRows(browser).map((row) => [(row.handle as string).toLowerCase(), row]));
  const mergedCoverage = coverageRows(social).map((primary) => {
    const handle = primary.handle as string;
    if (primary.status === "complete") {
      return { ...primary, status: "complete_socialfetch", provider: "socialfetch", primary_status: "complete", fallback_status: null };
    }
    const fallback = browserCoverage.get(handle.toLowerCase());
    if (!fallback) {
      return { ...primary, status: "error_both", provider: "none", primary_status: primary.status, fallback_status: "not_run", fallback_reason: "missing_browser_result" };
    }
    return {
      ...primary,
      status: fallback.status,
      provider: "ego-browser",
      primary_status: primary.status,
      primary_reason: primary.reason ?? null,
      fallback_status: fallback.status,
      fallback_reason: fallback.reason ?? null,
      browser_scrolls: fallback.scrolls ?? null,
      browser_elapsed_ms: fallback.elapsed_ms ?? null,
      received: fallback.received ?? 0,
      accepted: fallback.accepted ?? 0,
    };
  });

  const byId = new Map<string, JsonRecord>();
  for (const tweet of tweets(social)) byId.set(tweet.id as string, tweet);
  for (const tweet of tweets(browser)) byId.set(tweet.id as string, tweet);
  const mergedTweets = [...byId.values()].sort((left, right) =>
    Date.parse(String(right.published_at ?? "")) - Date.parse(String(left.published_at ?? ""))
  );
  const socialTotals = isRecord(social.totals) ? social.totals : {};
  const completeStatuses = new Set(["complete_socialfetch", "complete_browser"]);

  process.stdout.write(`${JSON.stringify({
    provider: "hybrid",
    collection_mode: "socialfetch_then_browser",
    period: social.period,
    coverage_complete: mergedCoverage.every((row) => completeStatuses.has(String(row.status))),
    totals: {
      ...socialTotals,
      browser_accounts: browserCoverage.size,
      tweets_normalized: mergedTweets.length,
    },
    coverage: mergedCoverage,
    tweets: mergedTweets,
  })}\n`);
}

async function main(): Promise<void> {
  const [command, browserPath] = process.argv.slice(2);
  const social = parseManifest(await stdin(), "socialfetch");
  if (command === "route") return route(social);
  if (command === "merge") return merge(social, browserPath);
  fail("Use: hybrid.ts route, or hybrid.ts merge <browser-manifest.json>.");
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
