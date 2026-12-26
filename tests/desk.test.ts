import assert from "node:assert/strict";
import { test } from "node:test";
import type { Desk } from "../agent/book.ts";
import { Finder } from "../agent/finder.ts";
import { parseEnforcement } from "../agent/fda.ts";
import { TryAgain, type Ask, type Model } from "../agent/model.ts";
import { touched } from "../agent/news.ts";
import { parseCampaign, readRow } from "../agent/nhtsa.ts";
import { readPlanned } from "../agent/planner.ts";
import { Runner } from "../agent/runner.ts";
import { MemoryStore } from "../agent/store.ts";
import type { Listing, Source } from "../agent/types.ts";
import { fakeModel, items, recalls } from "./fake.ts";

const seat = (id: string, name: string, years: string) => parseCampaign([readRow(["1", id, "PELLWICK", name, "9999", "", "CHILD SEAT", "Pellwick Inc.", "", "", "C", "100", "", "MFR", "", "20260102", "", "", "", `Pellwick Inc. is recalling certain ${name} child seats manufactured ${years}.`, "A child may fall.", "Pellwick will replace it.", "", "", "", "", "", "No", "No"].join("\t"))!]);
const seats = [seat("99C001000", "Skyperch", "between July 1, 2016 and October 31, 2016"), seat("99C002000", "Skyperch", "between March 1, 2019 and April 30, 2019"), ...["Emberline", "Tumblewick", "Glowmere", "Rockabye", "Hollowell", "Brindlecap", "Quillmoor", "Fernhatch"].map((n, i) => seat(`98C00${i}000`, n, "between May 1, 2012 and May 31, 2012"))];
const foods = ["Larkspire", "Otterby", "Plumridge"].map((n, i) => parseEnforcement({ recall_number: `H-000${i}-2027`, event_id: `${i}`, recalling_firm: `${n} Foods`, product_description: `${n} oat bars, Net Wt 3 oz`, code_info: `Lot ${n[0]}100${i}`, reason_for_recall: "Undeclared milk", report_date: "20261216" }, "food"));
const books: Record<Source, Finder> = { cpsc: new Finder(recalls), nhtsa: new Finder(seats), fda: new Finder(foods) }, desk: Desk = (s) => books[s];
const car: Listing = { id: "car", title: "Pellwick Skyperch car seat", brand: "Pellwick", text: "Gray, clean.", codes: [] };

/** Plans car seats to NHTSA and bars to the FDA. Names the first notice of the right agency that has the item's name. */
const thinking = (log: string[] = [], o: { noPlan?: boolean } = {}): Model => (async (a: Ask) => {
  log.push(a.role); const input = a.input as any, title = input.listing.title as string; let data: any;
  if (a.role === "planner") { if (o.noPlan) throw new TryAgain("down"); data = { what: "thing", label: {}, also: /car seat/.test(title) ? ["nhtsa"] : /bar/.test(title) ? ["fda"] : [] }; }
  else if (a.role === "examiner") { const n = input.notices.find((x: any) => x.agency !== "CPSC" && new RegExp(title.split(" ").find((w) => /^[A-Z]/.test(w) && w !== "Pellwick") ?? "none", "i").test(x.product)); data = { recall: n?.id ?? "", why: "Same name.", facts: [], covers: "some_units", look_for: "" }; }
  else data = { same_product: "yes", why: "I found no difference.", differences: [], look_for: "" };
  return { data, model: "stand-in", ms: 0, tokensIn: 0, tokensOut: 0, usd: 0 };
}) as Model;
const runner = (model: Model, o = {}) => new Runner({ store: new MemoryStore(), finder: books.cpsc, desk, model, space: "shop", backoffMs: 1, ...o });

test("the planner sends a car seat to the road safety agency too, and the agent asks for the date it was made", async () => {
  const c = await runner(thinking()).check(car);
  assert.match(c.steps[0].note, /CPSC and NHTSA/); assert.equal(c.verdict.answer, "check"); assert.equal(c.verdict.ask?.fact, "made");
});
test("the answer is read by code: inside is pulled, and no paid step runs twice", async () => {
  const log: string[] = [], r = runner(thinking(log)); await r.check(car); const paid = log.length, first = (await r.check(car)).verdict.recallId!;
  const c = await r.check(car, { made: first === "99C001000" ? "August 2016" : "March 15, 2019" });
  assert.equal(c.verdict.answer, "pull"); assert.ok(c.verdict.facts.some((f) => f.kind === "made")); assert.equal(log.length, paid);
});
test("outside one recall, it looks for another recall of the same seat before it says no match", async () => {
  for (const made of ["August 2016", "April 2, 2019"]) assert.equal((await runner(thinking()).check(car, { made })).verdict.answer, "pull", made);
  const none = await runner(thinking()).check(car, { made: "June 2023" });
  assert.equal(none.verdict.answer, "none"); assert.match(none.verdict.rule, /outside the recalled dates/); assert.ok(none.steps.filter((s) => s.step === "found").length > 1);
});
test("an answer that cannot be read is asked for again", async () => {
  const c = await runner(thinking()).check(car, { made: "it is worn off" }); assert.equal(c.verdict.answer, "check"); assert.equal(c.verdict.ask?.misread, true);
});
test("what the planner points at must really be in the listing", () => {
  const l = { ...car, text: "Gray. Date inside is 04/2018." }, label = { made: "04/2018", lot: "B77", best: "", model: "", size: "" };
  assert.deepEqual(readPlanned({ what: "car seat", label, also: ["nhtsa"] }, l).label, { made: "04/2018" });
});
test("a planner that cannot be reached means looking everywhere", async () => {
  const c = await runner(thinking([], { noPlan: true }), { turns: 2 }).check(car); assert.match(c.steps[0].note, /all three/); assert.equal(c.verdict.recallId?.slice(0, 3), "99C");
});
test("a lot that is not listed clears food, a listed one pulls it", async () => {
  const bar = (text: string): Listing => ({ id: text, title: "Otterby oat bars", brand: "Otterby", text, codes: [] });
  assert.equal((await runner(thinking()).check(bar("Lot O1001, sealed"))).verdict.answer, "pull"); assert.equal((await runner(thinking()).check(bar("Lot K7777, sealed"))).verdict.answer, "none"); assert.equal((await runner(thinking()).check(bar("Sealed."))).verdict.ask?.fact, "lot");
});
test("without the other agencies nothing about the first one changes: no planner, the same questions to the models", async () => {
  const asked: Ask[] = [], base = fakeModel(), spy = (async (a: Ask) => { asked.push(a); return base(a); }) as Model;
  await new Runner({ store: new MemoryStore(), finder: books.cpsc, model: spy, space: "shop" }).check(items[0]); const alone = JSON.stringify(asked.splice(0));
  const planned = (async (a: Ask) => (a.role === "planner" ? { data: { what: "chair", label: {}, also: [] }, model: "stand-in", ms: 0, tokensIn: 0, tokensOut: 0, usd: 0 } : spy(a))) as Model;
  await new Runner({ store: new MemoryStore(), finder: books.cpsc, desk, model: planned, space: "shop" }).check(items[0]); assert.equal(JSON.stringify(asked), alone);
});
test("a new recall touches only the listing that carries its names", () => {
  const shop = [car, { ...items[1], id: "chair" }, { id: "pan", title: "Cast iron skillet", brand: "", text: "", codes: [] }];
  assert.deepEqual(touched(shop, [seats[0]], desk).map((t) => t.listing), ["car"]); assert.deepEqual(touched(shop, [foods[0]], desk), []);
});
