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

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function metric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function normalize(video: JsonRecord, handle: string, label: string): JsonRecord {
  const publishedAt = requiredString(video, "publishedAt", label);
  if (Number.isNaN(Date.parse(publishedAt))) fail(`${label}: "publishedAt" must be an ISO timestamp.`);
  const views = metric(video.viewCount);
  const likes = metric(video.likeCount);
  const comments = metric(video.commentCount);

  return {
    id: requiredString(video, "id", label),
    url: requiredString(video, "url", label),
    author: handle,
    channel_title: optionalString(video.channelTitle),
    published_at: new Date(publishedAt).toISOString(),
    title: requiredString(video, "title", label),
    description: optionalString(video.description) ?? "",
    metrics: {
      views,
      likes,
      comments,
      like_rate: views !== null && views > 0 && likes !== null ? likes / views : null,
      comment_rate: views !== null && views > 0 && comments !== null ? comments / views : null,
    },
    media: {
      duration_seconds: metric(video.durationSeconds),
      genre: optionalString(video.genre),
    },
    discovery_context: {
      transcript_used: false,
      shorts_included: false,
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
  if (!source.trim()) fail("Expected SocialFetch YouTube manifest JSON on stdin or as the first file argument.");
  let payload: unknown;
  try {
    payload = JSON.parse(source);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`Input is not valid JSON. ${detail}`);
  }
  if (!isRecord(payload) || payload.provider !== "socialfetch" || payload.platform !== "youtube" || !isRecord(payload.period) || !Array.isArray(payload.channels)) {
    fail("Expected a SocialFetch YouTube manifest with period and channels.");
  }
  const start = Date.parse(requiredString(payload.period, "start", "period"));
  const end = Date.parse(requiredString(payload.period, "end", "period"));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) fail("Manifest period is invalid.");

  const normalized: JsonRecord[] = [];
  const seen = new Set<string>();
  const coverage = payload.channels.map((value, channelIndex) => {
    if (!isRecord(value) || typeof value.handle !== "string" || !Array.isArray(value.videos)) {
      fail(`Channel ${channelIndex}: invalid coverage entry.`);
    }
    const handle = value.handle.replace(/^@/u, "");
    let accepted = 0;
    for (const [videoIndex, video] of value.videos.entries()) {
      if (!isRecord(video)) fail(`Channel ${channelIndex}, video ${videoIndex}: expected an object.`);
      const timestamp = typeof video.publishedAt === "string" ? Date.parse(video.publishedAt) : Number.NaN;
      if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end) continue;
      const id = requiredString(video, "id", `Channel ${channelIndex}, video ${videoIndex}`);
      if (seen.has(id)) continue;
      seen.add(id);
      normalized.push(normalize(video, handle, `Channel ${channelIndex}, video ${videoIndex}`));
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
    platform: "youtube",
    period: payload.period,
    coverage_complete: payload.coverage_complete === true,
    totals: {
      ...(isRecord(payload.totals) ? payload.totals : {}),
      videos_normalized: normalized.length,
    },
    coverage,
    videos: normalized,
  })}\n`);
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`Unexpected normalization failure: ${detail}`);
});
