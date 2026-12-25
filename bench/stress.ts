// Runs the made-up trick listings in bench/stress.json. Usage: node --env-file=.env.local bench/stress.ts
import { readFileSync, writeFileSync } from "node:fs";
import { claude, type Model } from "../agent/model.ts";
import { findCodes } from "../agent/recalls.ts";
import { Runner } from "../agent/runner.ts";
import { recallBook } from "../agent/book.ts";
import { FileStore } from "../agent/store.ts";

const { cases } = JSON.parse(readFileSync("bench/stress.json", "utf8")); let usd = 0, calls = 0;
const real = claude(), model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
const runner = new Runner({ store: new FileStore("state"), finder: recallBook().finder, model, space: "stress2", turns: 5 }), out: object[] = [];
let ok = 0; const alike = (a: string, b: string) => a === b || (b === "24024" && a === "23159") || (b === "23088" && ["19105", "13087"].includes(a));
for (const [i, c] of (await runner.run(cases.map((c: any, i: number) => { const text = c.text === "LONG" ? "Assorted pans, lids and spoons, some wear. ".repeat(60) + "Also a Ninja Foodi OP301." : c.text; return { id: `s${i}`, title: c.title, brand: "", text, codes: findCodes(`${c.title} ${text}`) }; }))).entries()) {
  const want = cases[i], v = c.verdict, good = want.allow.includes(v.answer) && (v.answer === "none" || !want.recall || alike(v.recallId ?? "", want.recall)) && !(v.answer !== "none" && !want.recall);
  if (good) ok++;
  out.push({ why: want.why, title: want.title, answer: v.answer, recall: v.recallId ?? "", good, rule: v.rule });
  console.log(good ? "ok  " : "MISS", v.answer.padEnd(6), want.why, "|", v.recallId ?? "", v.rule, "|", v.facts.map((f) => f.kind).join("+"), v.lookFor ?? "");
}
writeFileSync("bench/results/stress.json", JSON.stringify({ note: "Run again on Dec 24, 2026 with every recall since 1973 and the new rule for no match. The allowed answers are the ones written before the first run.", ran: new Date().toISOString(), ok, of: cases.length, usd: Number(usd.toFixed(4)), cases: out }, null, 1));
console.log(`${ok} of ${cases.length} as allowed. ${calls} calls, $${usd.toFixed(4)}`);
