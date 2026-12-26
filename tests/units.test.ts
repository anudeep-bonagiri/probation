import assert from "node:assert/strict";
import { test } from "node:test";
import { forSale, parseEnforcement } from "../agent/fda.ts";
import { fromApi, parseCampaign, parseFlatFile, readRow } from "../agent/nhtsa.ts";
import type { Listing } from "../agent/types.ts";
import { days, judge, lotsIn, place, spans, tireSizes, week } from "../agent/units.ts";

const item = (title: string, text = "", brand = ""): Listing => ({ id: "1", title, brand, text, codes: [] });
/** One made-up line in the shape of the agency's flat file. */
const line = (o: { type?: string; make?: string; model?: string; from?: string; to?: string; text?: string; size?: string; part?: string; year?: string }) =>
  ["1", "99C001000", o.make ?? "PELLWICK", o.model ?? "SKYPERCH", o.year ?? "9999", "", "CHILD SEAT", "Pellwick Inc.", o.from ?? "", o.to ?? "", o.type ?? "C", "100", "20260101", "MFR", "Pellwick Inc.", "20260102", "20260102", "", "", o.text ?? "Pellwick Inc. is recalling certain Skyperch child seats.", "A child may fall.", "Pellwick will replace the seat.", "", "", "", o.size ?? "", o.part ?? "", "No", "No"].join("\t");
const campaign = (...lines: string[]) => parseCampaign(lines.map((l) => readRow(l)!));
const seat = campaign(line({ from: "20160701", to: "20161031", text: "Pellwick Inc. is recalling certain Skyperch child seats, model numbers 1910130 and 1923980, manufactured July 1, 2016, to October 31, 2016." }));
const tire = campaign(line({ type: "T", model: "ROADBIRD", text: "Pellwick Inc. is recalling certain Roadbird tires, size LT285/75R16 LR E with date codes 3617 through 2218." }));
const food = (code_info: string, product_description = "Pellwick Dark Chocolate Bar, Net Wt 3 oz, UPC 0 70852 54400 7") => parseEnforcement({ recall_number: "H-0001-2027", event_id: "1", recalling_firm: "Pellwick Foods", product_description, code_info, reason_for_recall: "Undeclared milk", report_date: "20261216" }, "food");
const state = (l: Listing, r: any, told = {}) => judge(l, r, told).state;

test("dates are read in every style a label or a notice uses", () => {
  for (const [s, from] of [["March 28, 2027", "2027-03-28"], ["MAR-31-26", "2026-03-31"], ["20JAN24", "2024-01-20"], ["Oct/05/2027", "2027-10-05"], ["8/21/2023", "2023-08-21"], ["2016-07-18", "2016-07-18"], ["May 2016", "2016-05-01"], ["09/2027", "2027-09-01"], ["30/01/2028", "2028-01-30"], ["exp 07/28", "2028-07-01"]] as const) assert.equal(days(s)[0]?.from, from, s);
  for (const s of ["31/31/2020", "1/2 inch", "24/7 support", "version 3.2.1", "555-0100", "11/22"]) assert.equal(days(s).length, 0, s);
});
test("two dates that belong together become one stretch", () => {
  const one = (s: string) => spans(s).map((x) => `${x.from}..${x.to}`).join(" ");
  assert.equal(one("manufactured between February 1, 2019 and August 23, 2019"), "2019-02-01..2019-08-23");
  assert.equal(one("PRODUCED FROM JANUARY 24 THROUGH MAY 29, 2010"), "2010-01-24..2010-05-29");
  assert.equal(one("Best Before of Aug-02-24 and any earlier date"), "..2024-08-02");
  assert.equal(one("manufactured prior to May 21, 2021"), "..2021-05-21");
  assert.equal(one("made on July 14, 2016 and July 23, 2016"), "2016-07-14..2016-07-14 2016-07-23..2016-07-23");
});
test("a week code is the right week", () => {
  assert.deepEqual(week(41, 2024), { from: "2024-10-07", to: "2024-10-13" }); assert.deepEqual(week(1, 2021), { from: "2021-01-04", to: "2021-01-10" }); assert.equal(week(54, 2024), undefined);
});
test("inside, outside, and neither", () => {
  const all = [{ from: "2016-07-01", to: "2016-10-31" }];
  assert.equal(place({ from: "2016-08-01", to: "2016-08-31" }, all), "in"); assert.equal(place({ from: "2016-11-01", to: "2016-11-30" }, all), "out"); assert.equal(place({ from: "2016-01-01", to: "2016-12-31" }, all), "unsure");
});
test("a car seat needs its model number and its date of manufacture", () => {
  const l = item("Pellwick Skyperch car seat");
  assert.equal(judge(l, seat).ask?.fact, "model"); assert.equal(judge(l, seat, { model: "1923980" }).ask?.fact, "made");
  assert.equal(state(l, seat, { model: "1923980", made: "August 2016" }), "in"); assert.equal(state(l, seat, { made: "2019-02-01" }), "out"); assert.equal(state(l, seat, { model: "5550001" }), "out");
  assert.equal(state(item("Pellwick Skyperch car seat", "Model 1923980, DOM 08/14/2016"), seat), "in");
  assert.equal(judge(l, seat, { model: "1923980", made: "no idea" }).ask?.misread, true);
  // Bought or expired in a year is not made in that year.
  assert.equal(judge(item("Pellwick Skyperch car seat", "Model 1923980. Bought in March 2019, expires 2026."), seat).ask?.fact, "made");
});
test("a feed line with its two dates the wrong way round says nothing", () => {
  assert.deepEqual(campaign(line({ from: "20260820", to: "20201113" })).made, []);
});
test("when the feed and the sentence disagree, a person decides", () => {
  const r = campaign(line({ from: "20180101", to: "20181231", text: "Pellwick Inc. is recalling certain Skyperch child seats manufactured July 1, 2016, to October 31, 2016." }));
  assert.equal(state(item("Pellwick Skyperch car seat", "made August 2016"), r), "unsure");
});
test("a tire needs its size and the last four digits of its DOT number", () => {
  assert.equal(judge(item("Pellwick Roadbird tire"), tire).ask?.fact, "size");
  const l = item("Pellwick Roadbird LT285/75R16"); assert.match(judge(l, tire).ask!.words, /last four digits/);
  assert.equal(state(l, tire, { made: "DOT U2LL LMLR 4117" }), "in"); assert.equal(state(l, tire, { made: "4124" }), "out"); assert.equal(state(item("Pellwick Roadbird 265/70R17", "DOT 4117"), tire), "out");
  assert.deepEqual(tireSizes("285 / 75 R 16 or LT285/75R16, 225/45/17"), ["285 / 75 R 16", "225/45/17"]);
});
test("food and medicine go by lot, then by date", () => {
  const lots = food("Lot: X4054A, Exp: 2/2026; X4136A, X4137A, Exp: 5/2026"), l = item("Pellwick dark chocolate bar");
  assert.equal(judge(l, lots).ask?.fact, "lot"); assert.equal(state(l, lots, { lot: "x4136a" }), "in"); assert.equal(state(l, lots, { lot: "Z9000" }), "out"); assert.equal(state(item("Pellwick bar", "Lot X4137A"), lots), "in");
  // A date alone does not settle a notice that goes by lot, unless no listed date fits.
  assert.equal(judge(l, lots, { best: "02/2026" }).ask?.fact, "lot"); assert.equal(state(l, lots, { best: "12/2028" }), "out");
  const best = food("Best Before of Aug-02-24 and any earlier date"); assert.equal(judge(l, best).ask?.fact, "best"); assert.equal(state(l, best, { best: "July 1, 2024" }), "in"); assert.equal(state(l, best, { best: "2027-03-01" }), "out");
  assert.equal(state(l, food("All lots within expiry")), "all"); assert.equal(state(l, food("UPC: 748732000300")), "all"); assert.equal(state(l, food("All codes sold between June 1 and July 21, 2014")), "unsure");
});
test("a weight in the code line is not a lot, and a store's item numbers are not lots", () => {
  assert.deepEqual(lotsIn("Good Start 19.4 oz: Lot 301557652Z - USE BY 16JUL2024").lots, ["301557652Z"]); assert.equal(state(item("Good Start 19.4 oz", "lot 626457651Z"), food("19.4 oz: Lot 301557652Z")), "out");
  assert.equal(state(item("Pellwick mouthwash"), food("SKUs: 900733; 902704; 908114")), "unsure");
});
test("a thing made after the recall was filed is not part of it, whatever else the notice leaves open", () => {
  const open = campaign(line({ text: "Pellwick Inc. is recalling certain Skyperch child seats. Please refer to the recall report for the specific models." }));
  assert.equal(state(item("Pellwick Skyperch", "made Nov 9, 2026"), open), "out"); assert.equal(state(item("Pellwick Skyperch", "made Nov 9, 2024"), open), "unsure");
});
test("a name with a number in it is not taken for a model number", () => {
  assert.equal(judge(item("Pellwick Skyperch R120"), seat, {}, { model: "R120" }).ask?.fact, "model"); assert.equal(judge(item("Pellwick 1812930 car seat"), seat, {}, { model: "1812930" }).state, "out");
  assert.equal(judge(item("Pellwick Skyperch", "Model 1923980, box has a 2019 date"), seat, {}, { made: "2019 date" }).state, "out");
});
test("runs of lots, and codes that are not lots", () => {
  assert.deepEqual(lotsIn("Z324-Z350").ranges, [{ head: "z", lo: 324, hi: 350, wide: 3 }]); assert.deepEqual(lotsIn("LOT 001 to 154").ranges, [{ head: "", lo: 1, hi: 154, wide: 3 }]);
  assert.deepEqual(lotsIn("Lot 1-230813, item No. 03-02319, UPC 8 10129 11007 4, 12 oz").lots, ["1-230813"]);
  assert.equal(lotsIn("All lots up to 025014").open, true);
  assert.equal(judge(item("Pellwick kimchi", "Date on lid 09152021"), food("09052021 to 09252021"), {}, { best: "09152021" }).state, "in");
});
test("what the reader keeps from each agency", () => {
  assert.equal(readRow(line({ type: "V" })), undefined, "whole cars are left out"); assert.equal(seat.source, "nhtsa"); assert.deepEqual(seat.numbers, ["1910130", "1923980"]);
  assert.equal(parseFlatFile(Buffer.from([line({}), line({ model: "TUMBLEWICK" }), "broken line", ""].join("\r\n"))).get("99C001000")!.length, 2);
  assert.deepEqual(food("Lot 5").upcs, ["070852544007"]); assert.equal(food("Lot 5").name, "Pellwick Dark Chocolate Bar");
  assert.equal(forSale({ product_description: "Pellwick tablets, 30 count, Rx only" }, "drug"), false); assert.equal(forSale({ product_description: "Pellwick sunscreen SPF 50" }, "drug"), true);
  assert.deepEqual(fromApi({ campaignId: "99T002000", description: "Pellwick Inc. is recalling certain Roadbird tires, size LT285/75R16 LR E with date code 4124.", manufacturerName: "Pellwick Inc." }, "tire", "2026-12-11").sizes, ["LT285/75R16"]);
});
test("a hostile code line is read in well under a second", () => {
  const start = Date.now(); for (const s of ["1".repeat(8000), "A1-".repeat(2600), "Lot 1 to ".repeat(880), "jan 1, ".repeat(1100)]) { lotsIn(s); judge(item("x", s.slice(0, 1500)), food("Lot 5")); } assert.ok(Date.now() - start < 1500);
});
