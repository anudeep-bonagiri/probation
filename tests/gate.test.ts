import assert from "node:assert/strict";
import { test } from "node:test";
import { codeFacts, codeNames, provenFacts } from "../agent/facts.ts";
import { decide, labelWords } from "../agent/gate.ts";
import { parseRecall } from "../agent/recalls.ts";
import type { Difference, Doubted, Examined, Fact, Listing } from "../agent/types.ts";
import { Rarity } from "../agent/words.ts";

const chair = parseRecall({ RecallNumber: "99001", RecallDate: "2026-12-03T00:00:00", URL: "https://example.org", Title: "Pellwick Recalls Skyperch High Chairs Due to Fall Hazard", Products: [{ Name: "Pellwick Skyperch High Chairs" }],
  Description: "This recall involves the Pellwick Skyperch high chair, model PW-4410. The chairs were sold in gray and pink. The model number is printed on a label under the seat.", Retailers: [{ Name: "Stores nationwide from May 2025 through October 2026 for about $90." }] });
const heater = parseRecall({ RecallNumber: "99002", RecallDate: "2025-01-10T00:00:00", Title: "Drumlin Recalls Emberline Heaters", Products: [{ Name: "Drumlin Emberline Heaters" }],
  Description: "This recall involves Drumlin Emberline heaters, model DE200, with certain date codes from 2301 through 2318. The date code is stamped on the plug." });
// Enough other recalls that everyday words are common, as in the real feed.
const others = Array.from({ length: 30 }, (_, i) => parseRecall({ RecallNumber: `88${100 + i}`, RecallDate: "2020-01-01", Title: "Someone Recalls Chairs", Products: [{ Name: "Gray high chairs, sleepers and heaters" }], Description: "This recall involves a gray high chair, a sleeper and a heater. The model number is on a label. The frame is cast iron." }));
const rarity = new Rarity([chair, heater, ...others]);
const listing = (o: Partial<Listing> = {}): Listing => ({ id: "1", title: "Pellwick Skyperch high chair", brand: "Pellwick", text: "Gray. Model PW-4410. Lightly used.", codes: [], ...o });
const f = (kind: Fact["kind"], a: string, b = a): Fact => ({ kind, listing_words: a, recall_words: b });
const seen = (facts: Fact[], o: Partial<Examined> = {}): Examined => ({ recall: "99001", why: "Same brand and chair.", facts, covers: "every_unit", look_for: "label under the seat", ...o });
const said = (same_product: Doubted["same_product"], ...differences: Difference[]): Doubted => ({ same_product, why: "It may be another model.", differences, look_for: "" });
const all = [f("brand", "Pellwick"), f("name", "Skyperch"), f("code", "PW-4410")];

test("two separate facts and a doubter who gives up: pull it", () => {
  const v = decide(listing(), chair, seen(all), said("yes"), rarity);
  assert.equal(v.answer, "pull"); assert.equal(v.facts.length, 3);
});
test("one fact is never enough, however sure the models are", () => {
  const v = decide(listing({ title: "Pellwick chair", text: "Gray." }), chair, seen([f("brand", "Pellwick")]), said("yes"), rarity);
  assert.equal(v.answer, "check"); assert.equal(v.lookFor, "label under the seat");
});
test("the same word cannot be counted as two facts", () => {
  assert.deepEqual(provenFacts(listing({ title: "Pellwick chair", text: "Gray." }), chair, [f("brand", "Pellwick"), f("name", "Pellwick")], rarity).map((x) => x.kind), ["brand"]);
});
test("a quote that is not in the listing or not in the recall counts for nothing", () => {
  assert.equal(provenFacts(listing({ title: "Chair", brand: "", text: "" }), chair, [f("code", "PW-9999"), f("name", "Skyperch Deluxe Ultra", "Skyperch")], rarity).length, 0);
  assert.equal(decide(listing({ title: "Chair", brand: "", text: "PW-4410X" }), chair, seen([f("code", "PW-4410X", "PW-4411")]), said("yes"), rarity).answer, "check");
});
test("a recall the examiner named is never cleared because a quote was wrong", () => {
  // What happened to the first thing on the page: both models matched it, the brand was misquoted, and it came back "No match".
  const play = parseRecall({ RecallNumber: "7", RecallDate: "2023-01-09", Title: "Pellwick Recalls Rock 'n Doze Sleepers", Products: [{ Name: "All models of Rock 'n Doze Sleepers" }], Description: "All Rock 'n Doze Sleepers are included in this recall." });
  const l = listing({ title: "Pellwick Rock 'n Doze sleeper", text: "Gray fabric, folds flat." }), r = new Rarity([play, chair, heater, ...others]);
  assert.equal(decide(l, play, { ...seen([f("brand", "Pellwick Inc", "Pellwick Incorporated")]), recall: play.id }, said("yes"), r).answer, "pull", "code can see the brand and the name by itself");
  assert.notEqual(decide(listing({ title: "Sleeper", brand: "", text: "Gray." }), play, { ...seen([f("name", "nothing like it")]), recall: play.id }, said("yes"), r).answer, "none");
});
test("no match needs a difference proven with a quote", () => {
  const weak = seen([f("look", "Gray", "gray")]), plainOne = listing({ title: "Gray chair", brand: "", text: "Gray." });
  for (const d of [undefined, said("yes"), said("cannot_tell"), said("no"), said("no", { kind: "model", listing_words: "not in the listing", recall_words: "model PW-4410", why: "" })]) assert.equal(decide(plainOne, chair, weak, d, rarity).answer, "check");
  assert.equal(decide(listing({ title: "Gray chair", brand: "", text: "Model ZZ-900." }), chair, weak, said("no", { kind: "model", listing_words: "Model ZZ-900", recall_words: "model PW-4410", why: "Another model." }), rarity).answer, "none");
});
test("a difference cannot contradict a match that code can see", () => {
  const same = said("no", { kind: "model", listing_words: "Model PW-4410", recall_words: "The model number is printed on a label", why: "Different model." }, { kind: "brand", listing_words: "Lightly used", recall_words: "Pellwick", why: "Other brand." });
  assert.equal(decide(listing(), chair, seen(all), same, rarity).answer, "check");
});
test("a common word is not a product's own name", () => {
  assert.equal(provenFacts(listing({ title: "Gray high chair", brand: "", text: "" }), chair, [f("name", "high chair", "high chair")], rarity).length, 0);
});
test("a name made of common words counts when few recalls say the whole phrase", () => {
  const play = parseRecall({ RecallNumber: "9", RecallDate: "2023-01-09", Title: "Pellwick Recalls Rock 'n Doze Sleepers", Products: [{ Name: "All models of Rock 'n Doze Sleepers" }], Description: "All Rock 'n Doze Sleepers are included in this recall." });
  const plenty = new Rarity([play, ...Array.from({ length: 30 }, () => parseRecall({ RecallNumber: "8", RecallDate: "2023-01-09", Title: "", Products: [{ Name: "Rock tumbler" }], Description: "Children n adults doze near the rock." }))]);
  const l = listing({ title: "Pellwick Rock 'n Doze sleeper", text: "Gray." });
  assert.equal(decide(l, play, { ...seen([f("brand", "Pellwick"), f("name", "Rock 'n Doze")]), recall: play.id }, said("yes"), plenty).answer, "pull");
  assert.equal(provenFacts(l, play, [f("name", "sleeper", "Sleepers")], new Rarity(Array.from({ length: 30 }, () => play))).some((x) => x.kind === "name"), false);
  assert.deepEqual(codeFacts({ ...l, title: "rock and doze", brand: "" }, play, plenty).map((x) => x.kind), ["name"], "and is the same as 'n");
});
test("only some models: settled when the model number matches, not otherwise", () => {
  assert.equal(decide(listing(), chair, seen(all, { covers: "some_units" }), said("yes"), rarity).answer, "pull");
  assert.equal(decide(listing({ text: "Gray." }), chair, seen([f("brand", "Pellwick"), f("name", "Skyperch")], { covers: "some_units" }), said("yes"), rarity).answer, "check");
});
test("wrong color: ask, do not pull", () => {
  const v = decide(listing({ text: "Green. Model PW-4410." }), chair, seen(all), said("no", { kind: "color", listing_words: "Green", recall_words: "gray and pink", why: "The recall covers gray and pink only." }), rarity);
  assert.equal(v.answer, "check"); assert.match(v.rule, /different color/);
});
test("a fixed later version is not accused", () => {
  const v = decide(listing({ text: "Gray. Model PW-4410B, the redesigned 2027 version." }), chair, seen([f("brand", "Pellwick"), f("name", "Skyperch")]), said("no", { kind: "version", listing_words: "redesigned 2027 version", recall_words: "model PW-4410", why: "Later version." }), rarity);
  assert.equal(v.answer, "none"); assert.match(v.rule, /different version/);
});
test("a recall that covers only some batches always asks for the label", () => {
  assert.equal(heater.someUnitsOnly, true);
  const l = listing({ title: "Drumlin Emberline heater", brand: "Drumlin", text: "Model DE200, works well." });
  const v = decide(l, heater, seen([f("brand", "Drumlin"), f("name", "Emberline"), f("code", "DE200")], { recall: "99002", look_for: "date codes from 2301 through 2318" }), said("yes"), rarity);
  assert.equal(v.answer, "check"); assert.equal(v.lookFor, "date codes from 2301 through 2318");
});
test("a doubter who invents a difference cannot clear an item, only slow it down", () => {
  const v = decide(listing(), chair, seen(all), said("no", { kind: "model", listing_words: "model ZZ-1", recall_words: "model PW-4410", why: "" }), rarity);
  assert.equal(v.answer, "check"); assert.equal(v.differences.length, 0);
});
test("no second opinion means no pull", () => assert.equal(decide(listing(), chair, seen(all), undefined, rarity).answer, "check"));
test("the label words are always copied from the recall", () => {
  assert.equal(labelWords(chair, "serial number under the left arm"), "PW-4410");
});
test("when the examiner passes over a recall that code can see, a person is asked", () => {
  const v = decide(listing(), chair, seen([], { recall: "" }), said("yes"), rarity);
  assert.equal(v.answer, "check"); assert.deepEqual(v.dispute, { between: "models", examiner: "Same brand and chair.", doubter: "It may be another model." });
  assert.equal(decide(listing(), chair, seen([], { recall: "" }), said("no"), rarity).dispute!.between, "code");
  assert.equal(codeNames(listing(), chair, rarity), true); assert.equal(codeNames(listing({ title: "Oak chair", brand: "", text: "Gray." }), chair, rarity), false);
  assert.equal(codeNames(listing({ title: "Pellwick Cloudrest chair", text: "Oak." }), chair, rarity), true, "same maker, same kind of thing"); assert.equal(codeNames(listing({ title: "Pellwick lamp", text: "Oak." }), chair, rarity), false);
  assert.equal(codeNames(listing({ title: "Cover for a Skyperch", brand: "", text: "Cotton." }), chair, rarity), true, "its proper name is enough");
  const pan = parseRecall({ RecallNumber: "6", RecallDate: "2020-01-01", Title: "Someone Recalls Skillets", Products: [{ Name: "Cast Iron Skillets" }], Description: "This recall involves cast iron skillets in black." });
  assert.equal(codeNames(listing({ title: "Cast iron skillet, 10 inch", brand: "", text: "" }), pan, new Rarity([pan, ...others])), false, "everyday words are not");
});
test("a disagreement keeps both sentences, and an agreement keeps none", () => {
  assert.equal(decide(listing(), chair, seen(all), said("no"), rarity).dispute!.between, "models"); assert.equal(decide(listing(), chair, seen(all), said("cannot_tell"), rarity).dispute, undefined); assert.equal(decide(listing(), chair, seen(all), said("yes"), rarity).dispute, undefined);
});
test("a limited recall hands over the limit itself", () => assert.match(decide(listing({ title: "Drumlin Emberline heater", brand: "Drumlin", text: "DE200" }), heater, { ...seen([]), recall: "99002" }, said("yes"), rarity).limit!, /2301 through 2318/));
test("a title that is exactly the product's name, with no brand field, still gives two facts", () => {
  assert.deepEqual(codeFacts(listing({ title: "Pellwick Skyperch high chair", brand: "", text: "" }), chair, rarity).map((x) => `${x.kind}:${x.listing_words}`), ["brand:pellwick", "name:skyperch high chair"]);
});

test("a recall from another agency: the unit decides, and the two models only settle the product", () => {
  const seat = { ...chair, id: "99C001000", source: "nhtsa" as const, kind: "seat" as const, date: "2026-12-03", name: "PELLWICK SKYPERCH", numbers: [], sizes: [], made: [{ model: "SKYPERCH", from: "2016-07-01", to: "2016-10-31" }], partial: false, text: "Pellwick Inc. (Pellwick) is recalling certain Skyperch child seats.", limits: ["Pellwick is recalling certain Skyperch child seats."] };
  const l = listing({ title: "Pellwick Skyperch car seat", text: "Gray." }), s = { ...seen([f("brand", "Pellwick"), f("name", "Skyperch")]), recall: seat.id };
  const v = (told = {}, d = said("yes")) => decide(l, seat, s, d, rarity, told);
  assert.equal(v().answer, "check"); assert.equal(v().ask?.fact, "made"); assert.equal(v({ made: "Aug 2016" }).answer, "pull"); assert.equal(v({ made: "Aug 2018" }).answer, "none");
  assert.equal(v({ made: "Aug 2016" }, said("no")).answer, "check", "a doubter who disagrees keeps it from being pulled"); assert.equal(decide(l, seat, s, undefined, rarity, { made: "Aug 2016" }).answer, "check");
});
test("a consumer product notice that names dates gets a question, and only a person's answer settles it", () => {
  const dated = parseRecall({ RecallNumber: "99003", RecallDate: "2026-01-10", Title: "Drumlin Recalls Emberline Heaters", Products: [{ Name: "Drumlin Emberline Heaters" }], Description: "This recall involves Drumlin Emberline heaters. Only units manufactured from April 2025 through January 2026 are included in this recall." });
  const l = listing({ title: "Drumlin Emberline heater", brand: "Drumlin", text: "Made June 2025." }), s = { ...seen([f("brand", "Drumlin"), f("name", "Emberline")]), recall: dated.id }, r = new Rarity([dated, chair, ...others]);
  assert.equal(decide(l, dated, s, said("yes"), r).answer, "check"); assert.equal(decide(l, dated, s, said("yes"), r).ask?.fact, "made");
  assert.equal(decide(l, dated, s, said("yes"), r, { made: "June 2025" }).answer, "pull"); assert.equal(decide(l, dated, s, said("yes"), r, { made: "2023" }).answer, "none"); assert.equal(decide(l, dated, s, said("yes"), r, { made: "no idea" }).ask?.misread, true);
});
