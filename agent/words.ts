// Plain text helpers shared by the finder and the gate. No model here.
import type { Recall } from "./types.ts";

const STOP = new Set(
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

/** How many recalls use each word. A word few recalls use is worth more than "chair". */
export class Rarity {
  private readonly count = new Map<string, number>();
  private readonly texts: string[];
  readonly size: number;
  constructor(recalls: Recall[]) {
    this.size = recalls.length;
    this.texts = recalls.map((r) => ` ${squash(`${r.name} . ${r.title} . ${r.text}`)} `);
    for (const r of recalls) for (const w of new Set(words(`${r.name} ${r.title} ${r.text}`))) this.count.set(w, (this.count.get(w) ?? 0) + 1);
  }
  recallsWith(w: string): number { return this.count.get(w) ?? 0; }
  /** The same for a whole phrase, such as "rock n play", whose words alone are common. */
  recallsSaying(phrase: string): number { const p = ` ${squash(phrase)} `; return p.length < 5 ? this.size : this.texts.reduce((n, t) => n + (t.includes(p) ? 1 : 0), 0); }
  weight(w: string): number { const n = this.recallsWith(w); return Math.log(1 + (this.size - n + 0.5) / (n + 0.5)); }
}
