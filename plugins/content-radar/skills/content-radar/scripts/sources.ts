#!/usr/bin/env -S npx tsx

import { SOURCES_PATH, readJson, writeJson } from "./storage.ts";

type Platform = "x" | "telegram" | "youtube" | "site";
type Source = { id: string; handle: string; link: string; active: boolean };
type PlatformSources = { skipped: boolean; sources: Source[] };
type SourceStore = { version: number; platforms: Record<Platform, PlatformSources> };

const PLATFORMS = new Set<Platform>(["x", "telegram", "youtube", "site"]);

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function platform(value: string | undefined): Platform {
  if (!value || !PLATFORMS.has(value as Platform)) fail("Platform must be x, telegram, youtube, or site.");
  return value as Platform;
}

function accountHandle(input: string, hostPattern: RegExp): string {
  let value = input.trim();
  try {
    const url = new URL(value);
    if (!hostPattern.test(url.hostname)) fail(`Unexpected source host: ${url.hostname}`);
    value = url.pathname.split("/").filter(Boolean)[0] ?? "";
  } catch (error) {
    if (error instanceof TypeError) value = value.replace(/^@/u, "");
    else throw error;
  }
  value = value.replace(/^@/u, "").toLowerCase();
  if (!/^[a-z0-9._-]+$/u.test(value)) fail(`Invalid account handle: ${input}`);
  return value;
}

function normalize(kind: Platform, input: string): Source {
  if (kind === "site") {
    let url: URL;
    try {
      url = new URL(input.trim());
    } catch {
      fail("Site sources must be absolute http or https URLs.");
    }
    if (!new Set(["http:", "https:"]).has(url.protocol)) fail("Site sources must use http or https.");
    url.hash = "";
    url.search = "";
    url.pathname = url.pathname.replace(/\/+$/u, "") || "/";
    const link = url.toString().replace(/\/$/u, "");
    const handle = `${url.hostname.toLowerCase()}${url.pathname === "/" ? "" : url.pathname.toLowerCase()}`;
    return { id: `site:${handle}`, handle, link, active: true };
  }
  const patterns = {
    x: /^(?:www\.)?(?:x\.com|twitter\.com)$/iu,
    telegram: /^(?:www\.)?t\.me$/iu,
    youtube: /^(?:www\.)?youtube\.com$/iu,
  } as const;
  const handle = accountHandle(input, patterns[kind]);
  const links = {
    x: `https://x.com/${handle}`,
    telegram: `https://t.me/${handle}`,
    youtube: `https://www.youtube.com/@${handle}`,
  } as const;
  return { id: `${kind}:${handle}`, handle, link: links[kind], active: true };
}

async function load(): Promise<SourceStore> {
  try {
    return await readJson<SourceStore>(SOURCES_PATH);
  } catch {
    fail("Run Content Radar setup before managing sources.");
  }
}

async function save(store: SourceStore): Promise<void> {
  await writeJson(SOURCES_PATH, store);
}

const [command, first, second] = process.argv.slice(2);
const store = await load();

if (command === "list") {
  if (first) process.stdout.write(`${JSON.stringify(store.platforms[platform(first)], null, 2)}\n`);
  else process.stdout.write(`${JSON.stringify(store, null, 2)}\n`);
} else if (command === "validate") {
  const activeSources = Object.fromEntries(
    Object.entries(store.platforms).map(([name, value]) => [
      name,
      value.sources.filter((source) => source.active).length,
    ]),
  );
  const skipped = (Object.entries(store.platforms) as [Platform, PlatformSources][])
    .filter(([, value]) => value.skipped)
    .map(([name]) => name);
  const unconfigured = (Object.entries(store.platforms) as [Platform, PlatformSources][])
    .filter(([, value]) => !value.skipped && value.sources.length === 0)
    .map(([name]) => name);
  process.stdout.write(`${JSON.stringify({
    ready: unconfigured.length === 0,
    active_sources: activeSources,
    skipped,
    unconfigured,
  }, null, 2)}\n`);
  if (unconfigured.length > 0) process.exitCode = 1;
} else if (command === "skip") {
  const selected = store.platforms[platform(first)];
  selected.skipped = true;
  await save(store);
  process.stdout.write(`${JSON.stringify({ skipped: true })}\n`);
} else if (command === "add") {
  const selectedPlatform = platform(first);
  if (!second) fail("add requires a source link or handle.");
  const source = normalize(selectedPlatform, second);
  const selected = store.platforms[selectedPlatform];
  if (selected.sources.some((item) => item.id === source.id)) fail(`Source ${source.id} already exists.`);
  selected.sources.push(source);
  selected.skipped = false;
  await save(store);
  process.stdout.write(`${JSON.stringify({ source })}\n`);
} else if (new Set(["enable", "disable", "remove"]).has(command)) {
  if (!first?.includes(":")) fail(`${command} requires a stable source id.`);
  const selectedPlatform = platform(first.split(":", 1)[0]);
  const selected = store.platforms[selectedPlatform];
  const index = selected.sources.findIndex((source) => source.id === first);
  if (index < 0) fail(`Source ${first} was not found.`);
  if (command === "remove") selected.sources.splice(index, 1);
  else selected.sources[index].active = command === "enable";
  await save(store);
  process.stdout.write(`${JSON.stringify({ id: first, action: command })}\n`);
} else {
  fail("Use list, validate, skip <platform>, add <platform> <source>, enable <id>, disable <id>, or remove <id>.");
}
