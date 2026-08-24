#!/usr/bin/env -S npx tsx

import { readFile } from "node:fs/promises";

type JsonRecord = Record<string, unknown>;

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

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?\s*>/giu, "\n")
    .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/giu, (_, href: string, label: string) => `${label.replace(/<[^>]+>/gu, "")} (${href})`)
    .replace(/<[^>]+>/gu, "")
    .replace(/\r\n?/gu, "\n")
    .replace(/[ \t]+\n/gu, "\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function normalizeReactions(value: unknown, label: string): Array<JsonRecord> {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`${label}: "reactions" must be an array.`);
  return value.map((reaction, index) => {
    if (!isRecord(reaction) || !Number.isInteger(reaction.count) || (reaction.count as number) < 0) {
      fail(`${label}, reaction ${index}: invalid reaction.`);
    }
    return {
      emoji: nullableString(reaction.emoji),
      custom_emoji_id: nullableString(reaction.customEmojiId),
      is_paid: reaction.isPaid === true,
      count: reaction.count as number,
    };
  });
}

function normalize(post: JsonRecord, handle: string, label: string): JsonRecord {
  const platformId = requiredString(post, "postId", label);
  const publishedAt = requiredString(post, "date", label);
  if (Number.isNaN(Date.parse(publishedAt))) fail(`${label}: "date" must be an ISO timestamp.`);
  const text = plainText(requiredString(post, "text", label));
  if (!text) fail(`${label}: post text is empty after HTML normalization.`);
  const views = typeof post.views === "number" && Number.isFinite(post.views) ? post.views : null;
  const reactions = normalizeReactions(post.reactions, label);
  const reactionsTotal = reactions.reduce((sum, reaction) => sum + (reaction.count as number), 0);
  const replyTo = isRecord(post.replyTo) ? post.replyTo : null;

  return {
    id: `${handle.toLowerCase()}:${platformId}`,
    platform_id: platformId,
    url: `https://t.me/${handle}/${platformId}`,
    author: handle,
    published_at: new Date(publishedAt).toISOString(),
    text,
    metrics: {
      views,
      reactions_total: reactionsTotal,
      reaction_rate: views !== null && views > 0 ? reactionsTotal / views : null,
      reactions,
    },
    thread_context: {
      forwarded_from: nullableString(post.forwardedFrom),
      reply_to_post_id: replyTo ? nullableString(replyTo.postId) : null,
      reply_to_author: replyTo ? nullableString(replyTo.authorName) : null,
      reply_to_text: replyTo ? nullableString(replyTo.text) : null,
    },
    media: {
      has_photos: Array.isArray(post.photoUrls) && post.photoUrls.length > 0,
      has_video: nullableString(post.videoUrl) !== null,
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
  if (!source.trim()) fail("Expected SocialFetch Telegram manifest JSON on stdin or as the first file argument.");
  let payload: unknown;
  try {
    payload = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Input is not valid JSON. ${detail}`);
  }
  if (!isRecord(payload) || payload.provider !== "socialfetch" || payload.platform !== "telegram" || !isRecord(payload.period) || !Array.isArray(payload.channels)) {
    fail("Expected a SocialFetch Telegram manifest with period and channels.");
  }
  const start = Date.parse(requiredString(payload.period, "start", "period"));
  const end = Date.parse(requiredString(payload.period, "end", "period"));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) fail("Manifest period is invalid.");

  const normalized: JsonRecord[] = [];
  const seen = new Set<string>();
  const coverage = payload.channels.map((value, channelIndex) => {
    if (!isRecord(value) || typeof value.handle !== "string" || !Array.isArray(value.posts)) {
      fail(`Channel ${channelIndex}: invalid coverage entry.`);
    }
    const handle = value.handle.replace(/^@/u, "");
    let accepted = 0;
    for (const [postIndex, post] of value.posts.entries()) {
      if (!isRecord(post)) fail(`Channel ${channelIndex}, post ${postIndex}: expected an object.`);
      const timestamp = typeof post.date === "string" ? Date.parse(post.date) : Number.NaN;
      if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end) continue;
      if (typeof post.text !== "string" || !post.text.trim()) continue;
      const platformId = requiredString(post, "postId", `Channel ${channelIndex}, post ${postIndex}`);
      const id = `${handle.toLowerCase()}:${platformId}`;
      if (seen.has(id)) continue;
      seen.add(id);
      normalized.push(normalize(post, handle, `Channel ${channelIndex}, post ${postIndex}`));
      accepted += 1;
    }
    return {
      handle,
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
    platform: "telegram",
    period: payload.period,
    coverage_complete: payload.coverage_complete === true,
    totals: {
      ...(isRecord(payload.totals) ? payload.totals : {}),
      posts_normalized: normalized.length,
    },
    coverage,
    posts: normalized,
  })}\n`);
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`Unexpected normalization failure: ${detail}`);
});
