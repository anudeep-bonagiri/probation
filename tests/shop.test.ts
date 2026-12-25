import assert from "node:assert/strict";
import { test } from "node:test";
import { BadList, readList, rows, toListing } from "../agent/shop.ts";

test("reads Shopify's older and newer product exports, joining the rows of one product", () => {
  const older = readList('Handle,Title,Body (HTML),Vendor,Type,Option1 Value,Variant SKU,Variant Price,Variant Barcode\r\nchair,"Skyperch chair, gray","<p>Says ""PW-4410""</p>",Pellwick,Chairs,Gray,PW-4410-G,72.00,\'810002862779\r\nchair,,,,,Pink,PW-4410-P,72.00,\r\nmug,Mug,,,,,,5.00,\r\n');
  assert.equal(older.length, 2); assert.equal(older[0].title, "Skyperch chair, gray"); assert.match(older[0].text, /Says "PW-4410".*Gray, Pink/);
  assert.ok(["PW-4410-G", "PW-4410-P", "810002862779"].every((c) => older[0].codes.includes(c)));
  assert.equal(readList("Title,URL handle,Description,Vendor,SKU,Barcode,Price\nSkyperch chair,chair,Gray,Pellwick,PW-1,,5").at(0)!.brand, "Pellwick");
  assert.equal(readList("name,brand\nMug,\nBowl,Pellwick").length, 2);
  assert.equal(readList('{"products":[{"id":1,"title":"Mug"}]}').length, 1);
});
test("a wrong file gets a plain sentence, not a crash", () => {
  for (const bad of ["", "   ", "{", "{}", "[1,2", "hello", "a,b,c\n1,2,3", "%PDF-1.7 \u0000\u0001"]) assert.throws(() => readList(bad), BadList, bad);
  assert.equal(readList("Title\n").length, 0);
});
test("line breaks and quotes inside a cell stay in the cell", () => assert.deepEqual(rows('a,"b\n""c"""\nd,e'), [["a", 'b\n"c"'], ["d", "e"]]));
test("odd products never crash the reader, and never bring markup along", () => {
  const l = toListing({ id: 7, title: "<b>High chair</b>", vendor: "Pellwick", body_html: "<script>alert(1)</script><p>Model PW-4410 &amp; tray</p>", options: [{ values: ["Gray"] }], variants: [{ sku: "PW-4410-G", price: "72.00" }] })!;
  assert.equal(l.title, "High chair"); assert.ok(!l.text.includes("alert")); assert.ok(l.codes.includes("PW-4410-G") && l.codes.includes("PW-4410")); assert.equal(l.price, "$72.00");
  for (const odd of [null, 3, "x", [], { title: 5, variants: "no", options: 4, body_html: {} }]) toListing(odd);
  assert.equal(readList(JSON.stringify(Array.from({ length: 900 }, (_, i) => ({ id: i, title: `t${i}` })))).length, 250);
});
test("a hostile file is read in well under a second", () => {
  const big = 200_000, files: [string, string][] = [
    ["only <", `Title,Body (HTML)\nMug,"${"<".repeat(big)}"`], ["< in the title", `Title\n${"<".repeat(big)}`], ["open script tags", `Title,Description\nMug,"${"<script>".repeat(big / 8)}"`],
    ["one endless code", `Title,Description\nMug,"${"a.1-".repeat(big / 4)}"`], ["quotes", '"'.repeat(big)], ["commas", ",".repeat(big)], ["no title", "x".repeat(big)],
    ["250 long codes", `Title,Description\n${Array.from({ length: 250 }, (_, i) => `Mug ${i},"${"a1.".repeat(2600)}"`).join("\n")}`], ["nested json", `${"[".repeat(big)}`],
  ];
  for (const [what, file] of files) { const start = performance.now(); try { readList(file); } catch (e) { assert.ok(e instanceof BadList, what); } const ms = performance.now() - start; assert.ok(ms < 700, `${what} took ${Math.round(ms)} ms`); }
});
