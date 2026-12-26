// Saved work that travels in the visitor's own browser. The server keeps nothing: it signs each finished step, the browser
// brings it back, and a record that was changed, renamed or taken from another run is thrown away.
import { createHmac, timingSafeEqual } from "node:crypto";
import { MemoryStore } from "./store.ts";

export interface Sealed { name: string; value: unknown; sig: string }
const MOST = 40;

const sign = (run: string, name: string, value: unknown, secret: string) => createHmac("sha256", secret).update(JSON.stringify([run, name, value])).digest("base64url");
export const seal = (run: string, name: string, value: unknown, secret: string): Sealed => ({ name, value, sig: sign(run, name, value, secret) });

export function open(run: string, carried: unknown, secret: string): Sealed[] {
  if (!Array.isArray(carried)) return [];
  return carried.slice(0, MOST).filter((r): r is Sealed => {
    if (!r || typeof r !== "object" || typeof r.name !== "string" || typeof r.sig !== "string") return false;
    const a = Buffer.from(r.sig), b = Buffer.from(sign(run, r.name, r.value, secret)); return a.length === b.length && timingSafeEqual(a, b);
  });
}

/** A store for one request: it starts with what the browser brought and remembers which finished steps are new. */
export class CarriedStore extends MemoryStore {
  private readonly run: string; private readonly secret: string; private readonly made: Sealed[] = [];
  constructor(run: string, carried: unknown, secret: string) {
    super(); this.run = run; this.secret = secret;
    for (const r of open(run, carried, secret)) this.keep(r.name, r.value);
  }
  async create(name: string, value: unknown) {
    const won = await super.create(name, value);
    // Turns and failures belong to this request. Only finished steps travel.
    if (won && /\/(?:planned|examined|doubted|down)-[^./]+$/.test(name)) this.made.push(seal(this.run, name, value, this.secret));
    return won;
  }
  fresh(): Sealed[] { return this.made; }
}
