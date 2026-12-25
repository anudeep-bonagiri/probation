// Saved state. One rule for every store: a record is written once and never changed.
// That single rule gives crash recovery (a finished step is found, not redone), locking (only one writer can win)
// and the nightly re-check (nothing changed means the record is already there).
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export interface Store {
  /** Writes the record if the name is free. False when somebody already wrote it. */
  create(name: string, value: unknown): Promise<boolean>;
  read<T>(name: string): Promise<T | undefined>;
  /** Names directly under a folder. */
  list(folder: string): Promise<string[]>;
}

export const hash = (x: unknown): string => createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 16);

const SAFE = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const safe = (name: string) => { if (!SAFE.test(name) || name.split("/").some((p) => /^\.+$/.test(p))) throw new Error(`bad record name: ${name}`); return name; };

/** Files on this machine. A hard link either appears whole or not at all, so a kill can never leave half a record. */
export class FileStore implements Store {
  private readonly root: string;
  constructor(root: string) { this.root = root; }
  private path(name: string) { return join(this.root, `${safe(name)}.json`); }
  async create(name: string, value: unknown) {
    const to = this.path(name), temp = `${to}.${randomUUID()}.tmp`;
    await mkdir(dirname(to), { recursive: true });
    await writeFile(temp, JSON.stringify(value));
    try { await link(temp, to); return true; }
    catch (e: any) { if (e.code === "EEXIST") return false; throw e; }
    finally { await unlink(temp); }
  }
  async read<T>(name: string) {
    try { return JSON.parse(await readFile(this.path(name), "utf8")) as T; }
    catch (e: any) { if (e.code === "ENOENT") return undefined; throw e; }
  }
  async list(folder: string) {
    try { return (await readdir(join(this.root, safe(folder)))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)); }
    catch (e: any) { if (e.code === "ENOENT") return []; throw e; }
  }
}

/** Lives as long as one request. */
export class MemoryStore implements Store {
  private readonly kept = new Map<string, string>();
  protected keep(name: string, value: unknown) { this.kept.set(safe(name), JSON.stringify(value)); }
  async create(name: string, value: unknown) { if (this.kept.has(safe(name))) return false; this.keep(name, value); return true; }
  async read<T>(name: string) { const v = this.kept.get(name); return v === undefined ? undefined : (JSON.parse(v) as T); }
  async list(folder: string) { return [...this.kept.keys()].filter((k) => k.startsWith(`${folder}/`) && !k.slice(folder.length + 1).includes("/")).map((k) => k.slice(folder.length + 1)); }
}
