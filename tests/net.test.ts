import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { Blocked, getPublic, publicAddress, shopHost } from "../agent/net.ts";
import { mayRead, readShop, toListing, toListings } from "../agent/shop.ts";

test("only plain public https shop names get through", () => {
  for (const ok of ["shop.example.com", "https://Shop.Example.com/collections/all", "http://shop.example.com", " shop.example.com. "]) assert.equal(shopHost(ok), "shop.example.com");
  for (const no of ["", "localhost", "https://localhost", "127.0.0.1", "https://127.0.0.1/", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://[::ffff:10.0.0.1]/", "10.0.0.5", "http://169.254.169.254/latest/meta-data", "https://metadata.google.internal", "https://user:pw@shop.example.com", "https://shop.example.com:8443", "ftp://shop.example.com", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,hi", "shop", "https://printer.local", "https://db.internal/", "a".repeat(400) + ".com"]) assert.throws(() => shopHost(no), Blocked, no);
});
test("private, loopback, link-local and reserved addresses are refused", () => {
  for (const no of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "not an ip"]) assert.equal(publicAddress(no), false, no);
  for (const ok of ["8.8.8.8", "23.227.38.65", "172.32.0.1", "2606:4700::1111", "2620:127:f00f:5::"]) assert.equal(publicAddress(ok), true, ok);
});
test("a public name that points at this machine is refused when connecting", async () => {
  let hits = 0; const server = createServer((_, r) => { hits++; r.end("{}"); }); await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  // localtest.me is a public name whose answer is 127.0.0.1. Without a network the look-up fails, which is also a refusal.
  await assert.rejects(() => getPublic("localtest.me", "/products.json", { timeoutMs: 4000 }));
  assert.equal(hits, 0); server.close();
});
test("robots.txt is obeyed", () => {
  assert.equal(mayRead("User-agent: *\nDisallow: /admin\nDisallow: /cart"), true);
  assert.equal(mayRead("User-agent: *\nDisallow: /"), false);
  assert.equal(mayRead("User-agent: *\nDisallow: /*.json$"), false);
  assert.equal(mayRead("User-agent: *\nDisallow: /\nAllow: /products.json"), true);
  assert.equal(mayRead("User-agent: StillForSaleBot\nDisallow: /\n\nUser-agent: *\nDisallow:"), false);
  assert.equal(mayRead("User-agent: Googlebot\nDisallow: /"), true);
  assert.equal(mayRead(""), true);
});
const page = (status: number, body: string) => ({ status, body, host: "shop.example.com" });
test("a shop is read in two requests, one after the other, and a refusal ends it", async () => {
  const asked: string[] = [], shop = async (_: string, path: string) => { asked.push(path); return page(200, path.includes("robots") ? "" : JSON.stringify({ products: [{ id: 1, title: "Mug" }, null, { id: 1, title: "Same id" }, { title: "" }] })); };
  assert.deepEqual((await readShop("shop.example.com", shop as any)).map((l) => l.title), ["Mug"]);
  assert.deepEqual(asked, ["/robots.txt", "/products.json?limit=250"]);
  for (const status of [401, 403, 429]) { let n = 0; await assert.rejects(() => readShop("shop.example.com", (async () => { n++; return page(status, ""); }) as any), /does not want to be read/); assert.equal(n, 1); }
  await assert.rejects(() => readShop("shop.example.com", (async (_: string, p: string) => page(200, p.includes("robots") ? "" : "<html>hello")) as any), /product list/);
});
test("odd products never crash the reader, and never bring markup along", () => {
  const l = toListing({ id: 7, title: "<b>High chair</b>", vendor: "Pellwick", body_html: "<script>alert(1)</script><p>Model PW-4410 &amp; tray</p>", options: [{ values: ["Gray"] }], variants: [{ sku: "PW-4410-G", price: "72.00" }] })!;
  assert.equal(l.title, "High chair"); assert.ok(!l.text.includes("alert")); assert.ok(l.codes.includes("PW-4410-G") && l.codes.includes("PW-4410")); assert.equal(l.price, "$72.00");
  for (const odd of [null, 3, "x", [], { title: 5, variants: "no", options: 4, body_html: {} }]) toListing(odd);
  assert.equal(toListings(Array.from({ length: 900 }, (_, i) => ({ id: i, title: `t${i}` }))).length, 250);
  assert.throws(() => toListings({}), Blocked);
});
