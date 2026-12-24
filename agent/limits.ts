// Spending and abuse limits for the public page. Tickets are write-once records, so every server sees the same count.
import { createHmac, randomBytes } from "node:crypto";
import { GiveUp } from "./model.ts";
import type { Store } from "./store.ts";

export const LIMITS = {
  /** Paid model calls in one day, all visitors together. At the measured price that is about $1. */
  callsPerDay: 360,
  sampleRunsPerVisitor: 3, itemsPerVisitor: 8, shopsPerVisitor: 3, shopsPerDay: 40,
  /** One shop is read at most this often, whoever asks. */
  shopRestMinutes: 30,
};

const day = () => new Date().toISOString().slice(0, 10);
const tag = () => randomBytes(5).toString("hex");
const sum = (names: string[]) => names.reduce((a, n) => a + (Number(n.split("-")[0]) || 0), 0);

export class Limits {
  private readonly store: Store; private readonly secret: string;
  constructor(store: Store, secret: string) { this.store = store; this.secret = secret; }
  /** Visitors and shop names are kept only as keyed hashes. */
  private hide(x: string) { return createHmac("sha256", this.secret).update(`${day()} ${x}`).digest("hex").slice(0, 20); }

  /** Books paid calls ahead of the run that will make them. False when the day's calls are used up. */
  async book(calls: number): Promise<boolean> {
    const folder = `limits/${day()}/calls`, before = sum(await this.store.list(folder));
    if (before + calls > LIMITS.callsPerDay) return false;
    await this.store.create(`${folder}/${calls}-${tag()}`, { at: Date.now() });
    return true;
  }
  /** Counts one use of `what` by this visitor. False when they have had their share today. */
  async visitor(ip: string, what: "sample" | "item" | "shop", most: number): Promise<boolean> {
    const folder = `limits/${day()}/${what}/${this.hide(ip)}`;
    if ((await this.store.list(folder)).length >= most) return false;
    await this.store.create(`${folder}/1-${tag()}`, {});
    return true;
  }
  /** One turn per shop per half hour, and a daily cap for all shops. */
  async shop(host: string): Promise<"ok" | "rest" | "full"> {
    const folder = `limits/${day()}/hosts`, slot = Math.floor(Date.now() / (LIMITS.shopRestMinutes * 60_000));
    if ((await this.store.list(folder)).length >= LIMITS.shopsPerDay) return "full";
    return (await this.store.create(`${folder}/1-${this.hide(host)}-${slot}`, {})) ? "ok" : "rest";
  }
}

/** Stops a run at the number of calls it booked. */
export function allowance(calls: number): (role: string) => void {
  let left = calls;
  return () => { if (left-- <= 0) throw new GiveUp("this run used all the model calls it was given"); };
}
