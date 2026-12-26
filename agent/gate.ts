// Gate: plain code decides. A quote that is not in the text counts for nothing, and a recall somebody named is only
// cleared by a difference that is proven the same way.
import { provenDifferences, provenFacts, recallText, codeFacts, namedPlainly } from "./facts.ts";
import type { Doubted, Examined, Fact, Listing, Question, Recall, Told, Verdict } from "./types.ts";
import { judge, madeSpans, ownUnits, place } from "./units.ts";
import { quoted, type Rarity } from "./words.ts";

/** The words to look for on the label: a quote from the notice if it is real, else a code the reader found, else the dates it was sold. */
export function labelWords(r: Recall, ...said: string[]): string {
  for (const s of said) if (s && /[a-z0-9]{3}/i.test(s) && s.length <= 160 && quoted(s, recallText(r))) return s.trim();
  if (r.codes.length) return r.codes.slice(0, 3).join(", ");
  return r.sold ? `sold ${r.sold}` : r.name;
}

const HARD = new Set(["brand", "product", "model", "version", "part"]);

export function decide(l: Listing, r: Recall | undefined, seen: Examined | undefined, doubted: Doubted | undefined, rarity: Rarity, told: Told = {}, label: Told = {}): Verdict {
  if (!r || !seen) return { answer: "none", facts: [], differences: [], rule: "No recall was named for this item.", ...(seen?.why ? { said: seen.why } : {}) };
  const named = seen.recall === r.id;
  const facts = provenFacts(l, r, seen.facts, rarity), strong = facts.filter((f) => f.kind !== "look");
  const differences = provenDifferences(l, r, doubted?.differences ?? [], rarity), hard = differences.filter((d) => HARD.has(d.kind));
  // Argued over: the examiner named it and the doubter says no, or the examiner passed it over and code would not let it go.
  const between = !doubted || doubted.same_product === (named ? "yes" : "no") || (named && doubted.same_product === "cannot_tell") ? (named || !doubted ? undefined : "code" as const) : "models" as const;
  const base: Omit<Verdict, "answer" | "rule"> = { recallId: r.id, facts, differences, ...(r.limits.length ? { limit: r.limits[0] } : {}), ...(between ? { dispute: { between, examiner: seen.why, doubter: doubted!.why } } : {}) };
  // For food and gear, another pack size is another product when neither model names the recall.
  if (r.source && !named && doubted?.same_product === "no" && differences.length) return { ...base, answer: "none", rule: `The doubter proved a different ${differences[0].kind}.` };
  // The only way out once a recall is named. No quote, no clearing.
  if (doubted?.same_product === "no" && hard.length) return { ...base, answer: "none", rule: `The doubter proved a different ${hard[0].kind}.` };
  if (r.source) return byUnit(l, r, seen, doubted, base, named, told, label, rarity);
  const lookFor = labelWords(r, seen.look_for, doubted?.look_for ?? "");
  // A CPSC notice that names dates gets a question too. Only what a person reads off the item can answer it, never the listing.
  const q = madeQuestion(r), check = (rule: string): Verdict => ({ ...base, answer: "check", lookFor, rule, ...(q && doubted?.same_product !== "no" ? { ask: q } : {}) });
  if (q && told.made && doubted && doubted.same_product !== "no" && strong.length) {
    const own = ownUnits(l, undefined, { made: told.made }, /\bYYWW\b/.test(r.text)), spans = madeSpans(r), where = own.misread ? "unsure" : place(own.made!, spans, spans.length === 1), said = { listing_words: told.made, recall_words: spans.map((s) => s.words).join(", ") };
    if (where === "out") return { ...base, answer: "none", differences: [{ kind: "made", ...said, why: "" }], rule: OUT.made };
    if (where === "in" && (named || strong.length > 1)) return { ...base, answer: "pull", lookFor, facts: [...facts, { kind: "made", ...said }], rule: "What you read off the item is inside the recall." };
    return { ...check(own.misread ? "The date could not be read." : "The recall covers only some units."), ask: { ...q, ...(own.misread ? { misread: true } : {}) } };
  }
  if (!doubted) return check("The second look did not finish.");
  if (doubted.same_product === "no") return check(differences.length ? `The doubter found a different ${differences[0].kind}.` : "The doubter called it a different product but could not prove it.");
  if (doubted.same_product !== "yes" || hard.length) return check("The doubter could not rule out another version.");
  if (!named) return check("The examiner passed it over, but code sees the same names on both sides.");
  if (strong.length < 2) return check(strong.length ? "Only one matching fact, and pulling an item takes two." : "No matching fact could be proven word for word, so a person should look.");
  // The notice's own words outrank the examiner. "Only some models" is settled when the model number matches. "Only some batches" never is.
  const settled = r.saysAll || facts.some((f) => f.kind === "code");
  if (r.someUnitsOnly || (seen.covers === "some_units" && !settled)) return check("The recall covers only some units.");
  return { ...base, answer: "pull", lookFor, rule: `Two separate facts match: ${strong.map((f) => f.kind).join(" and ")}.` };
}

const OUT = { made: "It was made outside the recalled dates.", lot: "Its lot is not one the notice lists.", best: "Its date is not one the notice lists.", model: "Its model number is not one the notice lists.", size: "Its size is not one the notice lists." };
/** The question a CPSC notice can be asked, when its limit is a date of manufacture that code can read. */
function madeQuestion(r: Recall): Question | undefined {
  if (!r.limits.length || !madeSpans({ text: r.text }).length) return undefined;
  return { fact: "made", words: /\bdate stamps?\b/i.test(r.limits[0]) ? "What is the date stamp?" : "What date was it made? It is on the label." };
}

/** Car seats, tires, equipment, food and medicine. The two models settle the product. Which unit it is, code settles: by date of manufacture and model number for a car seat,
 *  by size and DOT week for a tire, by lot and best-by date for food and medicine. What is missing becomes a question. */
function byUnit(l: Listing, r: Recall, seen: Examined, doubted: Doubted | undefined, base: Omit<Verdict, "answer" | "rule">, named: boolean, told: Told, label: Told, rarity: Rarity): Verdict {
  const unit = judge(l, r, told, label), proof = unit.proof.map((p) => ({ ...p, kind: p.kind === "model" ? "code" as const : p.kind }));
  if (unit.state === "out") return { ...base, dispute: undefined, answer: "none", differences: unit.proof.map((p) => ({ ...p, why: "" })), rule: OUT[unit.proof[0].kind] };
  // A model can quote "National Commando" as one name. Code alone may still see a maker and a name in it.
  const strong = (f: Fact[]) => f.filter((x) => x.kind !== "look").length, alone = codeFacts(l, r, rarity);
  base = { ...base, facts: namedPlainly(l, r, strong(base.facts) < 2 && strong(alone) > 1 ? [...alone, ...base.facts.filter((f) => f.kind === "look")] : base.facts) };
  const facts = [...base.facts.filter((f) => !proof.some((p) => p.kind === f.kind)), ...proof], lookFor = r.limits.length ? undefined : labelWords(r, seen.look_for, doubted?.look_for ?? "");
  const check = (rule: string, ask = unit.ask): Verdict => ({ ...base, facts, answer: "check", lookFor, rule, ...(ask ? { ask } : {}) });
  if (!doubted) return check("The second look did not finish.");
  if (doubted.same_product === "no") return check(base.differences.length ? `The doubter found a different ${base.differences[0].kind}.` : "The doubter called it a different product but could not prove it.", undefined);
  if (unit.state === "ask") return check(unit.ask!.misread ? "The answer could not be read." : "One fact is missing.");
  if (!named) return check("The examiner passed it over, but code sees the same names on both sides.", undefined);
  if (doubted.same_product !== "yes") return check("The doubter could not rule out another version.", undefined);
  const model = proof.some((p) => p.kind === "code"), enough = facts.filter((f) => ["brand", "name", "code"].includes(f.kind)).length;
  if (enough < 2) return check(enough ? "Only one matching fact, and pulling an item takes two." : "No matching fact could be proven word for word, so a person should look.", undefined);
  if (unit.state === "unsure") return check("The recall covers only some units.", undefined);
  return { ...base, facts, answer: "pull", lookFor, rule: unit.state === "all" ? "Two separate facts match, and the notice names no lot." : `The product matches, and this very one is inside the recall${model ? ", by its model number" : ""}.` };
}
