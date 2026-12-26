// Finder: plain search over every recall. No model. Most listings stop here and cost nothing.
import type { Candidate, Listing, Recall } from "./types.ts";
import { code, keyWords, Rarity } from "./words.ts";

const K1 = 1.2, B = 0.6;
/** A listing needs at least one word that this few recalls use, or a shared code, to be worth a look. */
const RARE_ENOUGH = 60;

interface Doc { recall: Recall; tf: Map<string, number>; length: number; codes: Set<string>; upcs: Set<string> }

export class Finder {
  readonly rarity: Rarity;
  private readonly docs: Doc[];
  private readonly mean: number;
  private readonly index = new Map<string, number[]>();
  private readonly byCode = new Map<string, number[]>();
  private readonly byBarcode = new Map<string, number[]>();

  private readonly ids: Map<string, Recall>;
  constructor(recalls: Recall[]) {
    this.ids = new Map(recalls.map((r) => [r.id, r]));
    this.rarity = new Rarity(recalls);
    this.docs = recalls.map((recall) => {
      const tf = new Map<string, number>();
      const count = (s: string, by: number) => { for (const w of keyWords(s)) tf.set(w, (tf.get(w) ?? 0) + by); };
      count(recall.name, 3);
      count(recall.title.split(/\bdue to\b/i)[0], 2);
      count(recall.text, 1);
      return { recall, tf, length: [...tf.values()].reduce((a, b) => a + b, 0), codes: new Set(recall.codes.map(code)), upcs: new Set(recall.upcs) };
    });
    this.mean = this.docs.reduce((a, d) => a + d.length, 0) / Math.max(1, this.docs.length);
    const put = (m: Map<string, number[]>, k: string, i: number) => { (m.get(k) ?? m.set(k, []).get(k)!).push(i); };
    this.docs.forEach((d, i) => { for (const w of d.tf.keys()) put(this.index, w, i); for (const c of d.codes) put(this.byCode, c, i); for (const u of d.upcs) put(this.byBarcode, u, i); });
  }

  byId(id: string): Recall | undefined { return this.ids.get(id); }
  /** The recalls most like this listing, best first. An empty list means nothing in it resembles any recall. */
  find(l: Listing, limit = 5, hide: ReadonlySet<string> = new Set()): Candidate[] {
    const ask = new Map<string, number>();
    const add = (s: string, by: number) => { for (const w of new Set(keyWords(s))) ask.set(w, (ask.get(w) ?? 0) + by); };
    add(l.title, 2); add(l.brand, 1.5); add(l.text.slice(0, 1500), 0.5);
    const score = new Map<number, number>();
    for (const [w, by] of ask) for (const i of this.index.get(w) ?? []) {
      const d = this.docs[i], tf = d.tf.get(w)!;
      score.set(i, (score.get(i) ?? 0) + by * this.rarity.weight(w) * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * d.length / this.mean)));
    }
    const mine = new Set([...l.codes, ...(`${l.title} ${l.text}`.match(/\b[A-Za-z0-9][A-Za-z0-9./-]{3,}\b/g) ?? [])].map(code).filter((c) => c.length >= 4 && /\d/.test(c)));
    const digits = new Set([...mine].filter((c) => /^\d{11,14}$/.test(c)));
    for (const c of mine) for (const i of this.byCode.get(c) ?? []) score.set(i, (score.get(i) ?? 0) + 15);
    for (const u of digits) for (const i of this.byBarcode.get(u) ?? []) score.set(i, (score.get(i) ?? 0) + 100);
    // One event can hold a hundred flavors of one product. Two of them are enough to choose from.
    const events = new Map<string, number>(), room = (r: Recall) => { if (!r.event) return true; const n = (events.get(r.event) ?? 0) + 1; events.set(r.event, n); return n <= 2; };
    return [...score].filter(([i]) => !hide.has(this.docs[i].recall.id)).sort((a, b) => b[1] - a[1] || a[0] - b[0]).filter(([i]) => room(this.docs[i].recall)).slice(0, limit)
      .map(([i, s]) => {
        const d = this.docs[i];
        const shared = [...new Set([...[...ask.keys()].filter((w) => d.tf.has(w)), ...[...d.codes].filter((c) => mine.has(c)), ...[...d.upcs].filter((u) => digits.has(u))])]
          .sort((a, b) => this.rarity.recallsWith(a) - this.rarity.recallsWith(b));
        return { recall: d.recall, score: Math.round(s * 10) / 10, shared: shared.slice(0, 8) };
      })
      .filter((c) => c.shared.some((w) => this.rarity.recallsWith(w) <= RARE_ENOUGH));
  }
}
