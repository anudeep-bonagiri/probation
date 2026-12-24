import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, labelWords, provenFacts } from "../agent/gate.ts";
import { parseRecall } from "../agent/recalls.ts";
import type { Difference, Doubted, Examined, Fact, Listing } from "../agent/types.ts";
import { Rarity } from "../agent/words.ts";

const chair = parseRecall({ RecallNumber: "99001", RecallDate: "2026-12-03T00:00:00", URL: "https://example.org", Title: "Pellwick Recalls Skyperch High Chairs Due to Fall Hazard", Products: [{ Name: "Pellwick Skyperch High Chairs" }],
  Description: "This recall involves the Pellwick Skyperch high chair, model PW-4410. The chairs were sold in gray and pink. The model number is printed on a label under the seat.", Retailers: [{ Name: "Stores nationwide from May 2025 through October 2026 for about $90." }] });
const heater = parseRecall({ RecallNumber: "99002", RecallDate: "2025-01-10T00:00:00", Title: "Drumlin Recalls Emberline Heaters", Products: [{ Name: "Drumlin Emberline Heaters" }],
  Description: "This recall involves Drumlin Emberline heaters, model DE200, with certain date codes from 2301 through 2318. The date code is stamped on the plug." });
const rarity = new Rarity([chair, heater]);
const listing = (o: Partial<Listing> = {}): Listing => ({ id: "1", title: "Pellwick Skyperch high chair", brand: "Pellwick", text: "Gray. Model PW-4410. Lightly used.", codes: [], ...o });
const f = (kind: Fact["kind"], a: string, b = a): Fact => ({ kind, listing_words: a, recall_words: b });
const seen = (facts: Fact[], o: Partial<Examined> = {}): Examined => ({ candidate: 1, facts, covers: "every_unit", look_for: "label under the seat", ...o });
const said = (same_product: Doubted["same_product"], ...differences: Difference[]): Doubted => ({ same_product, differences, look_for: "" });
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
  assert.deepEqual(provenFacts(listing(), chair, [f("brand", "Pellwick"), f("name", "Pellwick")], rarity).map((x) => x.kind), ["brand"]);
});
test("a quote that is not in the listing or not in the recall counts for nothing", () => {
  assert.equal(provenFacts(listing(), chair, [f("code", "PW-9999"), f("name", "Skyperch Deluxe Ultra", "Skyperch")], rarity).length, 0);
  assert.equal(decide(listing(), chair, seen([f("code", "PW-4410", "PW-4411")]), said("yes"), rarity).answer, "none");
});
test("looks alone never accuse", () => {
  assert.equal(decide(listing(), chair, seen([f("look", "Gray", "gray")]), said("yes"), rarity).answer, "none");
});
test("a common word is not a product's own name", () => {
  const many = new Rarity(Array.from({ length: 40 }, () => chair));
  assert.equal(provenFacts(listing(), chair, [f("name", "high chair", "high chair")], many).length, 0);
});
test("a name made of common words counts when few recalls say the whole phrase", () => {
  const play = parseRecall({ RecallNumber: "9", RecallDate: "2023-01-09", Title: "Pellwick Recalls Rock 'n Doze Sleepers", Products: [{ Name: "All models of Rock 'n Doze Sleepers" }], Description: "All Rock 'n Doze Sleepers are included in this recall." });
  const plenty = new Rarity([play, ...Array.from({ length: 30 }, () => parseRecall({ RecallNumber: "8", RecallDate: "2023-01-09", Title: "", Products: [{ Name: "Rock tumbler" }], Description: "Children n adults doze near the rock." }))]);
  const l = listing({ title: "Pellwick Rock 'n Doze sleeper", text: "Gray." });
  assert.equal(decide(l, play, seen([f("brand", "Pellwick"), f("name", "Rock 'n Doze")]), said("yes"), plenty).answer, "pull");
  assert.equal(provenFacts(l, play, [f("name", "sleeper", "Sleepers")], new Rarity(Array.from({ length: 30 }, () => play))).length, 0);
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
  const v = decide(l, heater, seen([f("brand", "Drumlin"), f("name", "Emberline"), f("code", "DE200")], { look_for: "date codes from 2301 through 2318" }), said("yes"), rarity);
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
