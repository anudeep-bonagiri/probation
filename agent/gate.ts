// Gate: plain code decides. A quote that is not in the text counts for nothing, and a recall somebody named is only
// cleared by a difference that is proven the same way.
import { provenDifferences, provenFacts, recallText } from "./facts.ts";
import type { Doubted, Examined, Listing, Recall, Verdict } from "./types.ts";
import { quoted, type Rarity } from "./words.ts";

/** The words to look for on the label: a quote from the notice if it is real, else a code the reader found, else the dates it was sold. */
export function labelWords(r: Recall, ...said: string[]): string {
  for (const s of said) if (s && /[a-z0-9]{3}/i.test(s) && s.length <= 160 && quoted(s, recallText(r))) return s.trim();
  if (r.codes.length) return r.codes.slice(0, 3).join(", ");
  return r.sold ? `sold ${r.sold}` : r.name;
}

const HARD = new Set(["brand", "product", "model", "version", "part"]);

export function decide(l: Listing, r: Recall | undefined, seen: Examined | undefined, doubted: Doubted | undefined, rarity: Rarity): Verdict {
  if (!r || !seen) return { answer: "none", facts: [], differences: [], rule: "No recall was named for this item.", ...(seen?.why ? { said: seen.why } : {}) };
  const named = seen.recall === r.id;
  const facts = provenFacts(l, r, seen.facts, rarity), strong = facts.filter((f) => f.kind !== "look");
  const differences = provenDifferences(l, r, doubted?.differences ?? [], rarity), hard = differences.filter((d) => HARD.has(d.kind));
  // Argued over: the examiner named it and the doubter says no, or the examiner passed it over and code would not let it go.
  const between = !doubted || doubted.same_product === (named ? "yes" : "no") || (named && doubted.same_product === "cannot_tell") ? (named || !doubted ? undefined : "code" as const) : "models" as const;
  const base: Omit<Verdict, "answer" | "rule"> = { recallId: r.id, facts, differences, ...(r.limits.length ? { limit: r.limits[0] } : {}), ...(between ? { dispute: { between, examiner: seen.why, doubter: doubted!.why } } : {}) };
  // The only way out once a recall is named. No quote, no clearing.
  if (doubted?.same_product === "no" && hard.length) return { ...base, answer: "none", rule: `The doubter proved a different ${hard[0].kind}.` };
  const lookFor = labelWords(r, seen.look_for, doubted?.look_for ?? "");
  const check = (rule: string): Verdict => ({ ...base, answer: "check", lookFor, rule });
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
