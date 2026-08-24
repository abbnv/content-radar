#!/usr/bin/env -S npx tsx

import { PROFILE_PATH, readJson, writeJson } from "./storage.ts";

type Profile = {
  version: number;
  topics: string;
  scoring: {
    positive_signals: string[];
    exclusions: string[];
    custom_rules: string[];
  };
};

function fail(message: string): never {
  console.error(`[content-radar] ${message}`);
  process.exit(1);
}

function stringArray(value: string | undefined, option: string): string[] {
  if (value === undefined) fail(`${option} requires a JSON array of strings.`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    fail(`${option} must be valid JSON.`);
  }
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string" || !item.trim())) {
    fail(`${option} must be a JSON array of non-empty strings.`);
  }
  return [...new Set(parsed.map((item) => (item as string).trim()))];
}

async function load(): Promise<Profile> {
  try {
    return await readJson<Profile>(PROFILE_PATH);
  } catch {
    fail("Run Content Radar setup before editing the profile.");
  }
}

async function setProfile(args: string[]): Promise<void> {
  const current = await load();
  let topics: string | null = null;
  let positiveSignals = current.scoring.positive_signals;
  let exclusions = current.scoring.exclusions;
  let customRules = current.scoring.custom_rules;
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];
    if (option === "--topics") topics = value?.trim() ?? "";
    else if (option === "--positive-signals-json") positiveSignals = stringArray(value, option);
    else if (option === "--exclusions-json") exclusions = stringArray(value, option);
    else if (option === "--custom-rules-json") customRules = stringArray(value, option);
    else fail(`Unknown option: ${option}`);
  }
  if (!topics) fail("set requires --topics with a non-empty value.");
  const profile: Profile = {
    version: 1,
    topics,
    scoring: {
      positive_signals: positiveSignals,
      exclusions,
      custom_rules: customRules,
    },
  };
  await writeJson(PROFILE_PATH, profile);
  process.stdout.write(`${JSON.stringify(profile, null, 2)}\n`);
}

const [command, ...args] = process.argv.slice(2);
if (command === "show") process.stdout.write(`${JSON.stringify(await load(), null, 2)}\n`);
else if (command === "set") await setProfile(args);
else fail("Use profile.ts show or profile.ts set --topics <text> with optional JSON scoring arrays.");
