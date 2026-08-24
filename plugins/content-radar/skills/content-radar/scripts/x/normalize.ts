#!/usr/bin/env -S npx tsx

import { readFile } from "node:fs/promises";

type JsonRecord = Record<string, unknown>;

type NormalizedTweet = {
  id: string;
  url: string;
  author: string;
  published_at: string;
  text: string;
  metrics: JsonRecord;
  thread_context: JsonRecord;
};

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: JsonRecord, field: string, label: string): string {
  const value = record[field];
  if (typeof value !== "string" || !value.trim()) fail(`${label}: "${field}" must be a non-empty string.`);
  return value.trim();
}

function metric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalize(tweet: JsonRecord, label: string): NormalizedTweet {
  if (!isRecord(tweet.author)) fail(`${label}: "author" must be an object.`);
  if (!isRecord(tweet.metrics)) fail(`${label}: "metrics" must be an object.`);
  const publishedAt = requiredString(tweet, "createdAt", label);
  if (Number.isNaN(Date.parse(publishedAt))) fail(`${label}: "createdAt" must be an ISO timestamp.`);
  const url = requiredString(tweet, "url", label);
  try {
    new URL(url);
  } catch {
    fail(`${label}: "url" must be an absolute URL.`);
  }

  return {
    id: requiredString(tweet, "id", label),
    url,
    author: requiredString(tweet.author, "handle", label).replace(/^@/u, ""),
    published_at: new Date(publishedAt).toISOString(),
    text: requiredString(tweet, "text", label),
    metrics: {
      views: metric(tweet.metrics.views),
      likes: metric(tweet.metrics.likes),
      reposts: metric(tweet.metrics.retweets),
      replies: metric(tweet.metrics.replies),
      quotes: metric(tweet.metrics.quotes),
      bookmarks: metric(tweet.metrics.bookmarkCount),
      author_followers: null,
    },
    thread_context: {
      conversation_id: typeof tweet.conversationId === "string" ? tweet.conversationId : null,
      is_reply: tweet.isReply === true || typeof tweet.inReplyToStatusId === "string",
      in_reply_to_status_id: typeof tweet.inReplyToStatusId === "string" ? tweet.inReplyToStatusId : null,
      is_quote: tweet.isQuote === true || typeof tweet.quotedStatusId === "string",
      quote_id: typeof tweet.quotedStatusId === "string" ? tweet.quotedStatusId : null,
    },
  };
}

async function readInput(path: string | undefined): Promise<string> {
  if (path) return readFile(path, "utf8");
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function main(): Promise<void> {
  const source = await readInput(process.argv[2]);
  if (!source.trim()) fail("Expected SocialFetch manifest JSON on stdin or as the first file argument.");
  let payload: unknown;
  try {
    payload = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Input is not valid JSON. ${detail}`);
  }
  if (!isRecord(payload) || payload.provider !== "socialfetch" || !isRecord(payload.period) || !Array.isArray(payload.accounts)) {
    fail("Expected a SocialFetch manifest with period and accounts.");
  }
  const start = Date.parse(requiredString(payload.period, "start", "period"));
  const end = Date.parse(requiredString(payload.period, "end", "period"));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) fail("Manifest period is invalid.");

  const normalized: NormalizedTweet[] = [];
  const seen = new Set<string>();
  const coverage = payload.accounts.map((value, accountIndex) => {
    if (!isRecord(value) || typeof value.handle !== "string" || !Array.isArray(value.tweets)) {
      fail(`Account ${accountIndex}: invalid coverage entry.`);
    }
    let accepted = 0;
    for (const [tweetIndex, tweet] of value.tweets.entries()) {
      if (!isRecord(tweet)) fail(`Account ${accountIndex}, tweet ${tweetIndex}: expected an object.`);
      const timestamp = typeof tweet.createdAt === "string" ? Date.parse(tweet.createdAt) : Number.NaN;
      const isReply = tweet.isReply === true || typeof tweet.inReplyToStatusId === "string";
      if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end || isReply || tweet.isRetweet === true) continue;
      const id = requiredString(tweet, "id", `Account ${accountIndex}, tweet ${tweetIndex}`);
      if (seen.has(id)) continue;
      seen.add(id);
      normalized.push(normalize(tweet, `Account ${accountIndex}, tweet ${tweetIndex}`));
      accepted += 1;
    }
    return {
      handle: value.handle,
      status: value.status,
      reason: value.reason ?? null,
      pages: value.pages,
      credits_charged: value.credits_charged,
      received: value.received,
      accepted,
    };
  });

  process.stdout.write(`${JSON.stringify({
    provider: "socialfetch",
    period: payload.period,
    coverage_complete: payload.coverage_complete === true,
    totals: {
      ...(isRecord(payload.totals) ? payload.totals : {}),
      tweets_normalized: normalized.length,
    },
    coverage,
    tweets: normalized,
  })}\n`);
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`Unexpected normalization failure: ${detail}`);
});
