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

/** For one answer that should leave nothing behind. */
export class MemoryStore implements Store {
  private readonly kept = new Map<string, string>();
  async create(name: string, value: unknown) { if (this.kept.has(safe(name))) return false; this.kept.set(name, JSON.stringify(value)); return true; }
  async read<T>(name: string) { const v = this.kept.get(name); return v === undefined ? undefined : (JSON.parse(v) as T); }
  async list(folder: string) { return [...this.kept.keys()].filter((k) => k.startsWith(`${folder}/`) && !k.slice(folder.length + 1).includes("/")).map((k) => k.slice(folder.length + 1)); }
}

/** A private Supabase storage bucket, for the public page, where the server has no disk of its own. */
export class BucketStore implements Store {
  private readonly base: string; private readonly headers: Record<string, string>; private readonly bucket: string;
  constructor(url: string, key: string, bucket = "still-for-sale") {
    this.base = `${url.replace(/\/$/, "")}/storage/v1`; this.bucket = bucket;
    this.headers = { apikey: key, authorization: `Bearer ${key}` };
  }
  /** Storage has slow moments too. A timeout, a dropped line or a busy server gets three tries. */
  private async call(path: string, init: RequestInit = {}): Promise<{ r: Response; tries: number }> {
    for (let tries = 1; ; tries++) {
      try {
        const r = await fetch(`${this.base}${path}`, { ...init, headers: { ...this.headers, ...(init.headers as Record<string, string>) }, signal: AbortSignal.timeout(6000), cache: "no-store" });
        if (tries === 3 || (r.status < 500 && r.status !== 429)) return { r, tries };
        await r.body?.cancel();
      } catch (e) { if (tries === 3) throw new Error(`store: ${(e as Error).name}`); }
      await new Promise((ok) => setTimeout(ok, 250 * 2 ** tries));
    }
  }
  /** Makes the private bucket if it is not there yet. */
  async open() {
    const { r } = await this.call("/bucket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: this.bucket, name: this.bucket, public: false, file_size_limit: 262_144, allowed_mime_types: ["application/json"] }) });
    if (!r.ok && !/already exists|duplicate/i.test(await r.text())) throw new Error(`bucket: ${r.status}`);
    return this;
  }
  async create(name: string, value: unknown) {
    const { r, tries } = await this.call(`/object/${this.bucket}/${safe(name)}.json`, { method: "POST", headers: { "content-type": "application/json", "x-upsert": "false", "cache-control": "no-store" }, body: JSON.stringify(value) });
    if (r.ok) return true;
    const why = await r.text();
    // After a second try the record that is "already there" may be our own first one, whose answer got lost.
    if (r.status === 409 || /duplicate|already exists/i.test(why)) return tries > 1 && JSON.stringify(await this.read(name)) === JSON.stringify(value);
    throw new Error(`store: ${r.status}`);
  }
  async read<T>(name: string) {
    const { r } = await this.call(`/object/authenticated/${this.bucket}/${safe(name)}.json`);
    if (r.ok) return (await r.json()) as T;
    const why = await r.text();
    if (r.status === 404 || /not.?found/i.test(why)) return undefined;
    throw new Error(`store: ${r.status}`);
  }
  async list(folder: string) {
    const { r } = await this.call(`/object/list/${this.bucket}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefix: `${safe(folder)}/`, limit: 1000 }) });
    if (!r.ok) throw new Error(`store: ${r.status}`);
    return ((await r.json()) as { name: string; id: string | null }[]).filter((f) => f.id && f.name.endsWith(".json")).map((f) => f.name.slice(0, -5));
  }
}
