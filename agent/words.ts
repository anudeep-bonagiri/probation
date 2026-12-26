// Plain text helpers shared by the finder and the gate. No model here.
import type { Recall } from "./types.ts";

export const STOP = new Set(
  "a an and any are as at be but by for from has have in into is it its of on or other our out over per that the their them these they this to was were which will with you your set sets sold new pack piece pieces size sizes about inch inches also each one two three all used use uses recall recalls recalled due risk units product products involves includes included model number numbers printed label located color colors colour colours black white blue red green gray grey pink yellow brown"
    .split(" "),
);

export const plain = (s: string): string =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2010-\u2015]/g, "-").replace(/[\u00ae\u2122\u00a9]/g, "").toLowerCase();

const one = (w: string) => (w.length > 3 && /[a-z]s$/.test(w) && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w);

/** Every word, lower case, plural "s" dropped, joined codes kept whole and also in parts. */
export function words(s: string): string[] {
  const out: string[] = [];
  for (const raw of plain(s).replace(/'s\b/g, "").match(/[a-z0-9]+(?:[-./][a-z0-9]+)*/g) ?? []) {
    const parts = raw.split(/[-./]/);
    if (parts.length > 1) out.push(raw.replace(/[-./]/g, ""));
    for (const p of parts) out.push(one(p));
  }
  return out;
}

export const keyWords = (s: string): string[] => words(s).filter((w) => w.length > 1 && !STOP.has(w));

/** A code with its punctuation gone, so "BHC-001" and "bhc 001" are the same code. */
export const code = (s: string): string => plain(s).replace(/[^a-z0-9]/g, "");

const squash = (s: string) => plain(s).replace(/[^a-z0-9]+/g, " ").trim();

/** Is this quote really in that text, word for word? Case, spacing and punctuation are ignored. */
export function quoted(quote: string, text: string): boolean {
  const q = squash(quote);
  return q.length > 1 && (` ${squash(text)} `).includes(` ${q} `);
}

/** Words in order, as one string to search in: plural "s" dropped, and "and", "&" and "'n" all the same, so "rock and play" is "Rock 'n Play". */
export const inOrder = (s: string): string[] => (plain(s).replace(/&/g, " n ").match(/[a-z0-9]+/g) ?? []).map((w) => (w === "and" ? "n" : one(w)));

/** How many recalls use each word, or say a whole phrase. A word few recalls use is worth more than "chair".
 *  One FDA event with a hundred flavors counts once. The CPSC gives every recall its own number, so nothing changes there. */
export class Rarity {
  private readonly count = new Map<string, number>();
  private readonly posts = new Map<string, number[]>();
  private readonly starts = new Map<string, number>();
  private readonly texts: string[];
  private readonly recalls: Recall[];
  readonly size: number;
  constructor(recalls: Recall[]) {
    const groups = new Map<string, Set<string>>(); this.size = new Set(recalls.map((r) => r.event ?? r.id)).size; this.recalls = recalls;
    const fresh = (r: Recall) => { if (!r.event) return () => true; const seen = groups.get(r.event) ?? groups.set(r.event, new Set()).get(r.event)!; return (w: string) => !seen.has(w) && !!seen.add(w); };
    this.texts = recalls.map((r, i) => {
      const all = `${r.name} . ${r.title} . ${r.text}`, order = inOrder(all), first = fresh(r);
      for (const w of new Set(words(all))) if (first(w)) this.count.set(w, (this.count.get(w) ?? 0) + 1);
      for (const w of new Set(order)) (this.posts.get(w) ?? this.posts.set(w, []).get(w)!).push(i);
      for (const w of new Set([inOrder(r.title)[0], inOrder(r.name)[0]])) if (w && first(`^${w}`)) this.starts.set(w, (this.starts.get(w) ?? 0) + 1);
      return ` ${order.join(" ")} `;
    });
  }
  recallsWith(w: string): number { return this.count.get(w) ?? 0; }
  /** The same for a phrase such as "rock n play", whose words alone are common. Only the texts holding its rarest word are read. */
  recallsSaying(phrase: string[]): number { const at = this.saying(phrase); return new Set(at.map((i) => this.recalls[i].event ?? i)).size; }
  private saying(phrase: string[]): number[] {
    const lists = phrase.map((w) => this.posts.get(w)); if (!phrase.length || lists.some((l) => !l)) return [];
    const p = ` ${phrase.join(" ")} `; return lists.sort((a, b) => a!.length - b!.length)[0]!.filter((i) => this.texts[i].includes(p));
  }
  /** A product's own name is written with capitals in the middle of a sentence ("the Rock 'n Play Sleeper") every time a notice uses it. "Rain boots" is not. */
  isProperName(phrase: string[]): boolean {
    let big = 0;
    for (const i of this.saying(phrase)) for (const s of this.recalls[i].text.split(/(?<=[.!?])\s+/)) {
      const raw = s.match(/[\p{L}\p{N}]+/gu) ?? [], low = raw.map((w) => inOrder(w)[0] ?? "");
      for (let k = 1; k + phrase.length <= low.length; k++) if (phrase.every((w, j) => low[k + j] === w)) { if (phrase.every((w, j) => w.length < 2 || /^[\p{Lu}\p{N}]/u.test(raw[k + j]))) big++; else return false; }
    }
    return big > 0;
  }
  /** Makers' names open a notice ("Cipton Bike Helmets Recalled"). Everyday words mostly turn up in the middle of one. */
  opens(w: string): number { const at = this.posts.get(w) ?? []; return (this.starts.get(w) ?? 0) / Math.max(1, at.length && this.recalls[at[0]].event ? this.recallsWith(w) : at.length); }
  weight(w: string): number { const n = this.recallsWith(w); return Math.log(1 + (this.size - n + 0.5) / (n + 0.5)); }
}
