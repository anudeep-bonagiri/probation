// The two ways a shop could do this without an agent: match names, or match barcodes.
import { findCodes } from "../agent/recalls.ts";
import type { Listing, Recall } from "../agent/types.ts";
import { keyWords, Rarity } from "../agent/words.ts";

/** One Canadian notice, cleaned by bench/notices.ts. `us` are the US recalls whose own page links to it. */
export interface Notice { key: string; url: string; us: string[]; product: string; brand: string; text: string }
export const asListing = (n: Notice): Listing => ({ id: n.key, title: n.product, brand: n.brand, text: n.text, codes: findCodes(n.text) });

/** Name matching: cosine similarity over product name and brand against recall name and title, rarer words counting more. */
export class Names {
  private readonly rarity: Rarity;
  private readonly recalls: { id: string; v: Map<string, number>; norm: number }[];
  constructor(recalls: Recall[]) {
    this.rarity = new Rarity(recalls);
    this.recalls = recalls.map((r) => ({ id: r.id, ...this.vector(`${r.name} ${r.title.split(/\bdue to\b/i)[0]}`) }));
  }
  private vector(s: string) {
    const v = new Map<string, number>();
    for (const w of new Set(keyWords(s))) v.set(w, this.rarity.weight(w));
    return { v, norm: Math.sqrt([...v.values()].reduce((a, x) => a + x * x, 0)) || 1 };
  }
  best(l: Listing, hide: ReadonlySet<string>): { id: string; score: number } {
    const q = this.vector(`${l.title} ${l.brand}`); let id = "", score = 0;
    for (const r of this.recalls) {
      if (hide.has(r.id)) continue;
      let dot = 0; for (const [w, x] of q.v) if (r.v.has(w)) dot += x * x;
      const s = dot / (q.norm * r.norm); if (s > score) { score = s; id = r.id; }
    }
    return { id, score };
  }
}

/** Barcode matching: a barcode in the feed that is also in the listing. */
export const barcode = (l: Listing, recalls: Recall[], hide: ReadonlySet<string>): string => {
  const digits = new Set((`${l.title} ${l.text} ${l.codes.join(" ")}`.replace(/(\d)[ -](?=\d)/g, "$1").match(/\d{11,14}/g) ?? []));
  return recalls.find((r) => !hide.has(r.id) && r.upcs.some((u) => digits.has(u)))?.id ?? "";
};
