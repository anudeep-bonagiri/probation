// What code can prove by itself. The models only point at words; everything here is looked up in the two texts.
import type { Difference, Fact, Listing, Recall } from "./types.ts";
import { code, inOrder, quoted, STOP, words, type Rarity } from "./words.ts";

/** A word, code or phrase counts as a product's own when at most this many recalls use it. */
export const OWN_NAME = 8;
/** A brand can have many recalls, but a word more recalls than this use is not a brand. */
const BRAND = 150;

export const listingText = (l: Listing) => [l.title, l.brand, l.text, ...l.codes].join(" \n ");
export const recallText = (r: Recall) => [r.name, r.title, r.text, ...r.upcs].join(" \n ");
const isBrand = (ws: string[], rarity: Rarity) => ws.some((w) => w.length > 1 && !STOP.has(w) && rarity.recallsWith(w) <= BRAND);

/** Facts found without any model: a shared code, the brand, the product's own name. */
export function codeFacts(l: Listing, r: Recall, rarity: Rarity): Fact[] {
  const out: Fact[] = [], theirs = recallText(r), known = new Map([...r.codes, ...r.upcs].map((c) => [code(c), c]));
  const shared = [...l.codes, ...`${l.title} ${l.text}`.split(/[\s,;:()"\u201c\u201d]+/)].find((c) => known.has(code(c)) && ownCode(code(c), rarity));
  if (shared) out.push({ kind: "code", listing_words: shared.replace(/[.]+$/, ""), recall_words: known.get(code(shared))! });
  const spent = new Set<string>(), title = inOrder(l.title), makers = [r.title, r.name].map((s) => ` ${inOrder(s).join(" ")} `);
  // The shop's brand field when it has one, else the first words of the title when the notice opens with them too.
  if (l.brand && quoted(l.brand, theirs) && isBrand(words(l.brand), rarity)) { out.push({ kind: "brand", listing_words: l.brand, recall_words: l.brand }); inOrder(l.brand).forEach((w) => spent.add(w)); }
  else {
    // As many first words as open the notice and are makers' words: "fisher price", then stop before "rock".
    let n = 0; while (n < 3 && n < title.length && makers.some((m) => m.startsWith(` ${title.slice(0, n + 1).join(" ")} `)) && (n === 0 ? isBrand([title[0]], rarity) && rarity.opens(title[0]) >= 0.2 : rarity.opens(title[n]) >= 0.2 && !STOP.has(title[n]))) n++;
    if (n) { const lead = title.slice(0, n); out.push({ kind: "brand", listing_words: lead.join(" "), recall_words: lead.join(" ") }); lead.forEach((w) => spent.add(w)); }
  }
  const own = ownPhrase(title.filter((w) => !spent.has(w)), inOrder(r.name).filter((w) => !spent.has(w)), rarity);
  if (own) out.push({ kind: "name", listing_words: own, recall_words: own });
  return out;
}

/** Words that say who it is for or how it runs, not what it is. */
const VAGUE = new Set("baby infant toddler kid child children adult youth men women girl boy toy electric portable wireless cordless digital mini multi home indoor outdoor classic original brand combination system accessory replacement style series model".split(" "));
/** What a thing is, not what it is called. */
const PLAIN = new Set("car seat booster base tire helmet hitch jack light bulb wheel trailer motorcycle bike kit system travel convertible combination".split(" "));
/** Enough for code to object when the examiner passes a recall over: the same number, two facts, the product's proper name, or the same maker and the same kind of thing. */
export function codeNames(l: Listing, r: Recall, rarity: Rarity): boolean {
  const facts = codeFacts(l, r, rarity), kinds = facts.map((f) => f.kind); if (kinds.length >= 2 || kinds.includes("code")) return true;
  const own = facts.find((f) => f.kind === "name"); if (own && rarity.isProperName(own.listing_words.split(" "))) return true;
  const brand = facts.find((f) => f.kind === "brand"); if (!brand) return false;
  const maker = new Set(inOrder(brand.listing_words)), theirs = new Set(inOrder(r.name));
  return inOrder(l.title).some((w) => w.length > 2 && !/\d/.test(w) && !maker.has(w) && !STOP.has(w) && !VAGUE.has(w) && theirs.has(w));
}

const ownCode = (c: string, rarity: Rarity) => c.length >= 4 && c.length <= 30 && /\d/.test(c) && (/[a-z]/.test(c) || c.length >= 6) && !SIZE.test(c) && rarity.recallsWith(c) <= OWN_NAME;
const SIZE = /^(?:(?:19|20)\d\d|\d+(?:inch|in|mm|cm|ml|oz|lb|mg|volt|watt|mah|w|v|piece|pc|ft|qt|quart|cup|pack))s?$/;

/** The longest run of words on both sides that few recalls say: "lettan", "rock n play". */
function ownPhrase(mine: string[], theirs: string[], rarity: Rarity): string | undefined {
  const text = ` ${theirs.join(" ")} `;
  for (let n = Math.min(5, mine.length); n >= 1; n--) for (let i = 0; i + n <= mine.length; i++) {
    const run = mine.slice(i, i + n), said = run.join(" "); if (!text.includes(` ${said} `) || said.length < 5) continue;
    if (n === 1 ? !/^\d+$/.test(said) && !STOP.has(said) && rarity.recallsWith(said) <= OWN_NAME : run.some((w) => !STOP.has(w)) && between(rarity.recallsSaying(run))) return said;
  }
  return undefined;
}
const between = (n: number) => n > 0 && n <= OWN_NAME;

/** The facts a model pointed at that are really there, plus the ones code finds by itself. At most one of each kind. */
export function provenFacts(l: Listing, r: Recall, said: Fact[], rarity: Rarity): Fact[] {
  const mine = listingText(l), theirs = recallText(r), kept: Fact[] = [], spent = new Set<string>();
  const order = { code: 0, brand: 1, name: 2, look: 3 };
  for (const f of [...said].sort((a, b) => order[a.kind] - order[b.kind])) {
    if (kept.some((k) => k.kind === f.kind) || !quoted(f.listing_words, mine) || !quoted(f.recall_words, theirs)) continue;
    // A word used for one fact cannot be used again for another, so one lucky word is never two facts.
    const other = new Set(inOrder(f.recall_words)); let both = inOrder(f.listing_words).filter((w) => other.has(w) && !spent.has(w));
    // "Wild Country Superlight Rocks" quoted as the brand: only the words the shop itself gives as the brand count for it.
    if (f.kind === "brand" && l.brand) { const b = new Set(inOrder(l.brand)); both = both.filter((w) => b.has(w)); }
    const ok = f.kind === "code" ? sharedCode(f, l, r, rarity)
      : f.kind === "brand" ? isBrand(both, rarity)
      : f.kind === "name" ? !!ownPhrase(both, inOrder(f.recall_words).filter((w) => !spent.has(w)), rarity)
      : both.length > 0;
    if (!ok) continue;
    if (f.kind !== "look") both.forEach((w) => spent.add(w));
    kept.push(f);
  }
  for (const f of codeFacts(l, r, rarity)) if (!kept.some((k) => k.kind === f.kind) && !inOrder(f.listing_words).every((w) => spent.has(w))) { kept.push(f); inOrder(f.listing_words).forEach((w) => spent.add(w)); }
  return kept.sort((a, b) => order[a.kind] - order[b.kind]);
}

/** The two other agencies name a product more plainly than the CPSC, so two more ways to see it.
 *  NHTSA keeps the make and the model in fields of their own: "NATIONAL" and "COMMANDO A/T". Both must be in the listing.
 *  And for food named only by what it is, every word of the listing's title after the maker stands in the notice's name of the product. */
export function namedPlainly(l: Listing, r: Recall, facts: Fact[]): Fact[] {
  const has = (k: Fact["kind"]) => facts.find((f) => f.kind === k), title = inOrder(l.title), mine = new Set(inOrder(`${l.brand} ${l.title}`)), out = new Map(facts.map((f) => [f.kind, f]));
  if (r.source === "nhtsa") for (const n of r.name.split(", ")) {
    const all = inOrder(n), lead = inOrder(l.brand), make = lead.length && lead.every((w, i) => all[i] === w) ? lead : all[0] === title[0] ? [all[0]] : has("brand") ? inOrder(has("brand")!.listing_words) : [];
    const own = all.filter((w) => !make.includes(w) && !STOP.has(w) && !VAGUE.has(w) && !PLAIN.has(w)); if (!make.length || !own.some((w) => w.length > 2) || !own.every((w) => mine.has(w))) continue;
    if (!has("brand")) out.set("brand", { kind: "brand", listing_words: l.brand || make.join(" "), recall_words: make.join(" ") });
    if (!has("name") || !has("brand")) out.set("name", { kind: "name", listing_words: own.join(" "), recall_words: own.join(" ") }); return [...out.values()];
  }
  const brand = has("brand"); if (!brand || has("name")) return facts;
  const maker = new Set(inOrder(brand.listing_words)), theirs = new Set(inOrder(r.name)), rest = title.filter((w) => !maker.has(w) && w.length > 2 && !/\d/.test(w) && !STOP.has(w));
  return rest.length >= 2 && rest.every((w) => theirs.has(w)) ? [...facts, { kind: "name", listing_words: rest.join(" "), recall_words: rest.join(" ") }] : facts;
}

/** The same code must stand in both quotes. A year or a bare size is not a code. */
function sharedCode(f: Fact, l: Listing, r: Recall, rarity: Rarity): boolean {
  const split = (s: string) => [s, ...s.split(/[\s,;:()"\u201c\u201d]+/)].map(code), theirs = new Set(split(f.recall_words)), known = new Set([...r.codes, ...r.upcs, ...l.codes].map(code));
  return split(f.listing_words).some((c) => theirs.has(c) && ownCode(c, rarity) && (known.has(c) || /[a-z]/.test(c)));
}

/** The differences that are really there: both quotes are word for word, and each holds something the other text never says. */
export function provenDifferences(l: Listing, r: Recall, said: Difference[], rarity: Rarity): Difference[] {
  const mine = listingText(l), theirs = recallText(r), inMine = new Set(words(mine)), inTheirs = new Set(words(theirs)), seen = new Set(codeFacts(l, r, rarity).map((f) => f.kind));
  return said.filter((d) => quoted(d.listing_words, mine) && quoted(d.recall_words, theirs)
    && words(d.listing_words).some((w) => !inTheirs.has(w)) && words(d.recall_words).some((w) => !inMine.has(w))
    // A model cannot argue away what code can see: the same brand, or the same model number.
    && !(d.kind === "brand" && seen.has("brand")) && !(d.kind === "model" && seen.has("code")));
}
