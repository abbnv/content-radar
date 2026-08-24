#!/usr/bin/env -S npx tsx

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 7;
const LONG_PERIOD_DAYS = 30;

export type Period = { start: string; end: string; days: number };

type RawOptions = {
  now: Date;
  days: number | null;
  start: Date | null;
  end: Date | null;
  confirmLongPeriod: number | null;
};

function positiveInteger(value: string | undefined, option: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${option} requires a positive integer.`);
  return parsed;
}

function date(value: string | undefined, option: string): Date {
  const parsed = new Date(value ?? "");
  if (Number.isNaN(parsed.getTime())) throw new Error(`${option} requires an ISO date or timestamp.`);
  return parsed;
}

export function parsePeriodArgs(args: string[]): { period: Period; remaining: string[] } {
  const options: RawOptions = {
    now: new Date(),
    days: null,
    start: null,
    end: null,
    confirmLongPeriod: null,
  };
  const remaining: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === "--now") options.now = date(args[++index], option);
    else if (option === "--days") options.days = positiveInteger(args[++index], option);
    else if (option === "--start") options.start = date(args[++index], option);
    else if (option === "--end") options.end = date(args[++index], option);
    else if (option === "--confirm-long-period") {
      options.confirmLongPeriod = positiveInteger(args[++index], option);
    } else remaining.push(option);
  }
  return { period: resolvePeriod(options), remaining };
}

function resolvePeriod(options: RawOptions): Period {
  const hasExplicit = options.start !== null || options.end !== null;
  if (options.days !== null && hasExplicit) throw new Error("Use --days or --start/--end, not both.");
  if ((options.start === null) !== (options.end === null)) throw new Error("Use --start and --end together.");

  const end = options.end ?? options.now;
  const start = options.start ?? new Date(end.getTime() - (options.days ?? DEFAULT_DAYS) * DAY_MS);
  if (start.getTime() >= end.getTime()) throw new Error("Period start must be before period end.");
  if (end.getTime() > options.now.getTime()) throw new Error("Period end cannot be in the future.");

  const days = Math.ceil((end.getTime() - start.getTime()) / DAY_MS);
  if (days > LONG_PERIOD_DAYS && options.confirmLongPeriod !== days) {
    throw new Error(`A ${days}-day period may use more credits. Repeat with --confirm-long-period ${days}.`);
  }
  return { start: start.toISOString(), end: end.toISOString(), days };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { period, remaining } = parsePeriodArgs(process.argv.slice(2));
    if (remaining.length > 0) throw new Error(`Unknown arguments: ${remaining.join(" ")}`);
    process.stdout.write(`${JSON.stringify(period)}\n`);
  } catch (error) {
    console.error(`[content-radar] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
