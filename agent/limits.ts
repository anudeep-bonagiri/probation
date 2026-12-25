// The day's money. Everything here happens in one step with no waiting in between, so 200 calls at once cannot slip past together.
// It counts what this one server spends. When the host runs several, each has its own purse: the ceiling over all of them is the
// spend limit on the API key itself.
import { createHmac, randomBytes } from "node:crypto";
import { GiveUp, type Ask, type Model, type Said } from "./model.ts";

export interface PurseLimits { day: number; address: number; hold: number; tries?: number }
/** Dollars. One check of the sample shop costs about nine cents and is 25 requests. Visitors who come through the same proxy share an address. */
export const MONEY: PurseLimits = { day: 1.5, address: 0.75, hold: 0.01, tries: 2000 };

export class Purse {
  private readonly max: PurseLimits; private readonly salt = randomBytes(16);
  private today = ""; private all = 0; private per = new Map<string, number>(); private tried = new Map<string, number>();
  constructor(max: PurseLimits = MONEY) { this.max = max; }

  private fresh() { const d = new Date().toISOString().slice(0, 10); if (d !== this.today) { this.today = d; this.all = 0; this.per.clear(); this.tried.clear(); } }
  /** Addresses are kept only in memory, as a keyed hash. */
  private who(address: string) { return createHmac("sha256", this.salt).update(address).digest("base64url").slice(0, 16); }
  private add(who: string, usd: number) { this.all += usd; this.per.set(who, (this.per.get(who) ?? 0) + usd); }

  spent(): number { this.fresh(); return this.all; }
  room(address: string, usd: number): boolean { this.fresh(); return this.all + usd <= this.max.day + 1e-9 && (this.per.get(this.who(address)) ?? 0) + usd <= this.max.address + 1e-9; }
  /** Counts a request before anything in it is read. */
  tryOnce(address: string): boolean { this.fresh(); const w = this.who(address), n = (this.tried.get(w) ?? 0) + 1; this.tried.set(w, n); return n <= (this.max.tries ?? Infinity); }

  /** A model whose every call first sets money aside, then pays what it really cost. */
  pay(address: string, model: Model): Model {
    return async <T>(ask: Ask): Promise<Said<T>> => {
      if (!this.room(address, this.max.hold)) throw new GiveUp("today's money for live checks is used up");
      const who = this.who(address), day = this.today; this.add(who, this.max.hold);
      let cost = 0;
      try { const said = await model<T>(ask); cost = said.usd; return said; }
      finally { this.fresh(); if (day === this.today) this.add(who, cost - this.max.hold); }
    };
  }
}
