// Re-reads saved model answers through today's gate. Costs nothing. Usage: node bench/regate.ts wiring
import { readFileSync } from "node:fs";
import { decide } from "../agent/gate.ts";
import { findCodes } from "../agent/recalls.ts";
import type { Recall } from "../agent/types.ts";
import { Rarity } from "../agent/words.ts";
import type { Notice } from "./split.ts";
const { recalls } = JSON.parse(readFileSync("data/recalls.json", "utf8")) as { recalls: Recall[] };
const { notices } = JSON.parse(readFileSync("bench/notices.json", "utf8")) as { notices: Notice[] };
const { cases } = JSON.parse(readFileSync(`bench/results/${process.argv[2] ?? "wiring"}.json`, "utf8")), rarity = new Rarity(recalls);
for (const c of cases) {
  const n = notices.find((x) => x.key === c.key)!, l = { id: n.key, title: n.product, brand: n.brand, text: n.text, codes: findCodes(n.text) };
  const v = decide(l, recalls.find((r) => r.id === c.picked), c.seen, c.doubted, rarity);
  if (v.answer !== c.answer || v.facts.length !== c.facts.length) console.log(c.real ? "real" : "miss", n.product.slice(0, 50), "|", c.answer, "->", v.answer, "|", v.rule, "|", v.facts.map((f) => f.kind).join("+"));
}
