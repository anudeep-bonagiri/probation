// Freezes which notices are for building and which are held out. Decided by a hash of the address, before any test ran.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { Recall } from "../agent/types.ts";
import { keyWords, words } from "../agent/words.ts";

export interface Notice { key: string; url: string; us: string[]; product: string; brand: string; text: string }
const { notices } = JSON.parse(readFileSync("bench/notices.json", "utf8")) as { notices: Notice[] };
const { recalls } = JSON.parse(readFileSync("data/recalls.json", "utf8")) as { recalls: Recall[] };
const order = notices.map((n) => ({ n, h: createHash("sha256").update("still for sale split, 2026-12-24 " + n.url).digest("hex") })).sort((a, b) => (a.h < b.h ? -1 : 1)).map((x) => x.n);
const dev = order.slice(0, 100), held = order.slice(100);

/** A near miss: with its own recall taken away, some other recall still has the same brand or the same kind of product (last word of the name). */
const last = (s: string) => words(s.replace(/\(.*?\)/g, "").split(/\b(?:with|for|and|sold)\b|,/i)[0]).filter((w) => !/\d/.test(w)).pop() ?? "";
const nearMiss = (n: Notice) => {
  const brand = keyWords(n.brand).filter((w) => w.length > 2), kind = last(n.product);
  return recalls.some((r) => !n.us.includes(r.id) && ((brand.length > 0 && brand.every((w) => words(`${r.name} ${r.title}`).includes(w))) || (kind.length > 2 && last(r.name) === kind)));
};
const found = dev.slice(0, 40), rest = dev.slice(40), miss = rest.filter(nearMiss).slice(0, 40), spare = rest.filter((n) => !miss.includes(n));
const keys = (x: Notice[]) => x.map((n) => n.key);
writeFileSync("bench/split.json", JSON.stringify({ rule: "sha256('still for sale split, 2026-12-24 ' + address), first 100 for building, the rest held out", kill: { real: keys(found), nearMiss: keys(miss) }, wiring: keys(spare), heldOut: keys(held), heldOutNearMiss: keys(held.filter(nearMiss)) }, null, 1));
console.log(`building ${dev.length}: ${found.length} real, ${miss.length} near misses, ${spare.length} for wiring. Held out ${held.length}, of which ${held.filter(nearMiss).length} have a near miss left when their own recall is hidden.`);
