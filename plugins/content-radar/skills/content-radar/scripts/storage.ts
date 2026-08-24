import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const CONFIG_DIR = join(homedir(), ".config", "content-radar");
export const CONFIG_PATH = join(CONFIG_DIR, "config.json");
export const PROFILE_PATH = join(CONFIG_DIR, "profile.json");
export const SOURCES_PATH = join(CONFIG_DIR, "sources.json");
export const ENV_PATH = join(CONFIG_DIR, ".env");

export async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await rename(temporary, path);
  await chmod(path, 0o600);
}

export async function createDataDirectories(dataDir: string): Promise<void> {
  for (const relative of ["current", "archive", "runs", "decisions", "reviews", "state"]) {
    await mkdir(join(dataDir, relative), { recursive: true, mode: 0o700 });
  }
}
