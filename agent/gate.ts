// Gate: plain code decides. The models only point at words, and a quote that is not in the text counts for nothing.
import type { Difference, Doubted, Examined, Fact, Listing, Recall, Verdict } from "./types.ts";
import { code, plain, quoted, words, type Rarity } from "./words.ts";

/** A word counts as part of a product's own name when at most this many recalls use it. */
export const OWN_NAME = 8;
/** A brand can have many recalls, but a word more recalls than this use is not a brand. */
const BRAND = 80;

const listingText = (l: Listing) => [l.title, l.brand, l.text, ...l.codes].join(" \n ");
const recallText = (r: Recall) => [r.name, r.title, r.text, ...r.upcs].join(" \n ");

/** Keep only the facts that code can prove from the two texts. At most one of each kind. */
export function provenFacts(l: Listing, r: Recall, facts: Fact[], rarity: Rarity): Fact[] {
  const mine = listingText(l), theirs = recallText(r), kept: Fact[] = [], spent = new Set<string>();
  const order = { code: 0, brand: 1, name: 2, look: 3 };
  for (const f of [...facts].sort((a, b) => order[a.kind] - order[b.kind])) {
    if (kept.some((k) => k.kind === f.kind) || !quoted(f.listing_words, mine) || !quoted(f.recall_words, theirs)) continue;
    // A word used for one fact cannot be used again for another, so one lucky word is never two facts.
    const other = new Set(words(f.recall_words)); let both = [...new Set(words(f.listing_words))].filter((w) => other.has(w) && !spent.has(w));
    // "Wild Country Superlight Rocks" quoted as the brand: only the words the shop itself gives as the brand count for it.
    if (f.kind === "brand" && l.brand) { const b = new Set(words(l.brand)); both = both.filter((w) => b.has(w)); }
    const ok =
      f.kind === "code" ? sharedCode(f, l, r)
      : f.kind === "brand" ? both.length > 0 && both.join("").length >= 2 && both.some((w) => rarity.recallsWith(w) <= BRAND)
      : f.kind === "name" ? both.some((w) => w.length >= 3 && rarity.recallsWith(w) <= OWN_NAME) || ownPhrase(f, spent, rarity)
      : both.length > 0;
    if (!ok) continue;
    if (f.kind !== "look") for (const w of both) spent.add(w);
    kept.push(f);
  }
  // The shop's own brand field needs no model: code can look for it in the notice by itself. It only ever backs up another fact.
  if (l.brand && kept.some((k) => k.kind === "code" || k.kind === "name") && !kept.some((k) => k.kind === "brand") && quoted(l.brand, theirs) && words(l.brand).some((w) => rarity.recallsWith(w) <= BRAND) && !words(l.brand).every((w) => spent.has(w))) kept.push({ kind: "brand", listing_words: l.brand, recall_words: l.brand });
  return kept;
}

/** Two or more words in a row, none of them already used, that are on both sides and that few recalls say: "Rock 'n Play". */
function ownPhrase(f: Fact, spent: Set<string>, rarity: Rarity): boolean {
  const mine = plain(f.listing_words).match(/[a-z0-9]+/g) ?? [];
  for (let n = Math.min(5, mine.length); n >= 2; n--) for (let i = 0; i + n <= mine.length; i++) {
    const run = mine.slice(i, i + n), said = run.join(" ");
    if (run.some((w) => spent.has(w)) || said.length < 6 || !quoted(said, f.recall_words)) continue;
    const count = rarity.recallsSaying(said); if (count > 0 && count <= OWN_NAME) return true;
  }
  return false;
}

/** The same code must stand in both quotes. A year or a bare size is not a code. */
function sharedCode(f: Fact, l: Listing, r: Recall): boolean {
  const known = new Set([...r.codes, ...r.upcs, ...l.codes].map(code)), theirs = new Set(codesIn(f.recall_words));
  return codesIn(f.listing_words).some((c) => theirs.has(c) && (known.has(c) || /[a-z]/.test(c)));
}
const codesIn = (s: string) => [s, ...s.split(/[\s,;:()"\u201c\u201d]+/)].map(code).filter((c) => c.length >= 4 && c.length <= 30 && /\d/.test(c) && !/^(19|20)\d\d$/.test(c) && !/^\d+(inch|in|mm|cm|ml|oz|lb|mg|volt|watt|w|v|piece|pc|ft)s?$/.test(c));

/** Keep only the differences whose two quotes are both real and really differ. */
export function provenDifferences(l: Listing, r: Recall, differences: Difference[]): Difference[] {
  const mine = listingText(l), theirs = recallText(r);
  return differences.filter((d) => quoted(d.listing_words, mine) && quoted(d.recall_words, theirs) && code(d.listing_words) !== code(d.recall_words)
    // "Black" against "black, white and red" is not a conflict: the notice already covers it.
    && !covered(d.listing_words, d.recall_words));
}
const covered = (part: string, whole: string) => { const w = new Set(words(whole)); return words(part).every((x) => w.has(x)); };

/** The words to look for on the label: a quote from the notice if it is real, else a code the reader found, else the dates it was sold. */
export function labelWords(r: Recall, ...said: string[]): string {
  for (const s of said) if (s && /[a-z0-9]{3}/i.test(s) && s.length <= 160 && quoted(s, recallText(r))) return s.trim();
  if (r.codes.length) return r.codes.slice(0, 3).join(", ");
  return r.sold ? `sold ${r.sold}` : r.name;
}

const HARD = new Set(["brand", "product", "model", "version", "part"]);

export function decide(l: Listing, r: Recall | undefined, seen: Examined | undefined, doubted: Doubted | undefined, rarity: Rarity): Verdict {
  if (!r || !seen || seen.candidate === 0) return { answer: "none", facts: [], differences: [], rule: "Nothing in the recalls is about this product." };
  const facts = provenFacts(l, r, seen.facts, rarity), strong = facts.filter((f) => f.kind !== "look");
  const differences = provenDifferences(l, r, doubted?.differences ?? []), hard = differences.filter((d) => HARD.has(d.kind));
  const base = { recallId: r.id, facts, differences };
  if (strong.length === 0) return { ...base, answer: "none", rule: "No matching fact could be found word for word on both sides." };
  if (doubted?.same_product === "no" && hard.length > 0) return { ...base, answer: "none", rule: `The doubter found a different ${hard[0].kind}.` };
  const lookFor = labelWords(r, seen.look_for, doubted?.look_for ?? "");
  const check = (rule: string): Verdict => ({ ...base, answer: "check", lookFor, rule });
  if (!doubted) return check("The second look did not finish.");
  if (strong.length < 2) return check("Only one matching fact, and pulling an item takes two.");
  if (doubted.same_product !== "yes") return check(differences.length ? `The doubter found a different ${differences[0].kind}.` : "The doubter could not rule out another version.");
  // The notice's own words outrank the examiner. "Only some models" is settled when the model number matches. "Only some batches" never is.
  const settled = r.saysAll || facts.some((f) => f.kind === "code");
  if (r.someUnitsOnly || (seen.covers === "some_units" && !settled)) return check("The recall covers only some units.");
  return { ...base, answer: "pull", lookFor, rule: `Two separate facts match: ${strong.map((f) => f.kind).join(" and ")}.` };
}
