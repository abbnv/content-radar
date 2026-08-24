#!/usr/bin/env -S npx tsx

import { chmod, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

const TTL_MS = 24 * 60 * 60 * 1000;
const PLATFORMS = new Set(["x", "telegram", "youtube", "site"]);
const ROOT = join(homedir(), ".config", "content-radar", "checkpoints");

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function parseNow(args: string[]): Date {
  const index = args.indexOf("--now");
  if (index === -1) return new Date();
  const value = args[index + 1] ?? "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) fail("--now requires an ISO timestamp.");
  return parsed;
}

function platformArg(value: string | undefined): string {
  if (!value || !PLATFORMS.has(value)) fail("Platform must be x, telegram, youtube, or site.");
  return value;
}

function platformDir(platform: string): string {
  return join(ROOT, platform);
}

async function stdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function normalizedJson(source: string): unknown {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    fail("Expected valid normalized JSON on stdin.");
  }
  if (
    typeof value !== "object" || value === null || Array.isArray(value) ||
    !new Set(["socialfetch", "hybrid", "ego-browser"]).has(String((value as Record<string, unknown>).provider)) ||
    !Array.isArray((value as Record<string, unknown>).coverage)
  ) {
    fail("Expected valid normalized JSON on stdin.");
  }
  return value;
}

async function checkpointFiles(platform?: string): Promise<Array<{ path: string; created: number }>> {
  const platforms = platform ? [platform] : [...PLATFORMS];
  const files: Array<{ path: string; created: number }> = [];
  for (const current of platforms) {
    const directory = platformDir(current);
    let names: string[];
    try {
      names = await readdir(directory);
    } catch {
      continue;
    }
    for (const name of names) {
      const match = /^(\d+)\.json$/u.exec(name);
      if (match) files.push({ path: join(directory, name), created: Number(match[1]) });
    }
  }
  return files.sort((left, right) => right.created - left.created);
}

async function save(platform: string, now: Date): Promise<void> {
  const source = await stdin();
  normalizedJson(source);
  const directory = platformDir(platform);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  const destination = join(directory, `${now.getTime()}.json`);
  const temporary = join(directory, `.${now.getTime()}.${process.pid}.tmp`);
  await writeFile(temporary, `${source.trim()}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, destination);
  await chmod(destination, 0o600);
  process.stdout.write(`${JSON.stringify({
    platform,
    checkpoint_path: destination,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + TTL_MS).toISOString(),
  })}\n`);
}

async function read(platform: string, now: Date): Promise<void> {
  const [latest] = await checkpointFiles(platform);
  if (!latest) fail(`No checkpoint found for ${platform}.`);
  if (now.getTime() - latest.created > TTL_MS) fail(`Latest checkpoint for ${platform} is expired.`);
  process.stdout.write(await readFile(latest.path, "utf8"));
}

async function removeLatest(platform: string): Promise<void> {
  const [latest] = await checkpointFiles(platform);
  if (!latest) fail(`No checkpoint found for ${platform}.`);
  await rm(latest.path);
  process.stdout.write(`${JSON.stringify({ platform, removed: 1 })}\n`);
}

async function replace(platform: string, now: Date): Promise<void> {
  const source = await stdin();
  normalizedJson(source);
  const older = await checkpointFiles(platform);
  const directory = platformDir(platform);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  const destination = join(directory, `${now.getTime()}.json`);
  const temporary = join(directory, `.${now.getTime()}.${process.pid}.tmp`);
  await writeFile(temporary, `${source.trim()}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, destination);
  await chmod(destination, 0o600);
  await Promise.all(older.filter((file) => file.path !== destination).map((file) => rm(file.path)));
  process.stdout.write(`${JSON.stringify({ platform, replaced: 1, removed_older: older.length })}\n`);
}

async function prune(now: Date): Promise<void> {
  const files = await checkpointFiles();
  const expired = files.filter((file) => now.getTime() - file.created > TTL_MS);
  await Promise.all(expired.map((file) => rm(file.path)));
  process.stdout.write(`${JSON.stringify({ removed: expired.length })}\n`);
}

async function main(): Promise<void> {
  const [command, platformValue] = process.argv.slice(2);
  const now = parseNow(process.argv.slice(2));
  if (command === "save") return save(platformArg(platformValue), now);
  if (command === "replace") return replace(platformArg(platformValue), now);
  if (command === "read") return read(platformArg(platformValue), now);
  if (command === "delete") return removeLatest(platformArg(platformValue));
  if (command === "prune") return prune(now);
  fail("Use: checkpoint.ts save|replace|read|delete <platform> [--now ISO], or checkpoint.ts prune [--now ISO].");
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : String(error);
  fail(`Checkpoint failure: ${detail}`);
});
