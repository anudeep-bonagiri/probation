// The final benchmark, once, on the held-out notices. It uses the real runner, so it can be killed and started again.
// Usage: node --env-file=.env.local bench/final.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { claude, type Model } from "../agent/model.ts";
import { findCodes } from "../agent/recalls.ts";
import { Runner, type Checked } from "../agent/runner.ts";
import { recallBook } from "../agent/sample.ts";
import { FileStore } from "../agent/store.ts";
import type { Listing } from "../agent/types.ts";
import { barcode, Names } from "./names.ts";
import type { Notice } from "./split.ts";

const FILE = "bench/results/final.json"; if (existsSync(FILE)) throw new Error("the final benchmark has already been run; one run counts");
const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const { notices } = read("bench/notices.json") as { notices: Notice[] }, set = read("bench/final.json"), cut = read("bench/results/kill.json").summary.nameMatchingBestCutoff.t as number;
const get = (k: string) => notices.find((n) => n.key === k)!, { recalls, finder } = recallBook(), names = new Names(recalls), store = new FileStore("state"), real = claude();
let calls = 0, usd = 0; const times: number[] = [];
const model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
const listing = (n: Notice): Listing => ({ id: n.key, title: n.product, brand: n.brand, text: n.text, codes: findCodes(n.text) });

async function part(keys: string[], hidden: boolean) {
  const out: object[] = []; let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < keys.length) {
      const n = get(keys[next++]), l = listing(n), hide = new Set(hidden ? n.us : []);
      const c: Checked = await new Runner({ store, finder, model, space: hidden ? "final-near" : "final-real", hide, turns: 6 }).check(l);
      const paid = c.steps.filter((s) => s.ms > 0 && s.step !== "found").reduce((a, s) => a + s.ms, 0); if (paid) times.push(paid);
      const best = names.best(l, hide), bar = barcode(l, recalls, hide), v = c.verdict, right = (id: string) => n.us.includes(id);
      out.push({ key: n.key, product: n.product, us: n.us, inFive: finder.find(l, 5, hide).some((x) => right(x.recall.id)), answer: v.answer, recall: v.recallId ?? "", right: right(v.recallId ?? ""), rule: v.rule, facts: v.facts, differences: v.differences, name: best.score >= cut ? best.id : "", nameRight: best.score >= cut && right(best.id), bar, barRight: right(bar) });
    }
  }));
  return out as any[];
}
const finds = await part(set.finds, false), near = await part(set.nearMisses.map((x: any) => x.key), true);
const said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length;
times.sort((a, b) => a - b);
const summary = {
  ran: new Date().toISOString(), finds: finds.length, nearMisses: near.length, rightRecallInFinderFive: n(finds, (c) => c.inFive),
  agent: { found: n(finds, (c) => said(c) && c.right), wrongRecallNamed: n(finds, (c) => said(c) && !c.right), notChecked: n([...finds, ...near], (c) => c.answer === "person"), falseAlarms: n(near, said), pullOnFinds: n(finds, (c) => c.answer === "pull"), checkOnFinds: n(finds, (c) => c.answer === "check"), pullOnNearMisses: n(near, (c) => c.answer === "pull"), checkOnNearMisses: n(near, (c) => c.answer === "check") },
  nameMatching: { cutoff: cut, found: n(finds, (c) => c.nameRight), falseAlarms: n(near, (c) => c.name) },
  barcode: { found: n(finds, (c) => c.barRight), falseAlarms: n(near, (c) => c.bar) },
  calls, usd: Math.round(usd * 1e4) / 1e4, medianSecondsPerItem: times.length ? times[Math.floor(times.length / 2)] / 1000 : 0,
};
writeFileSync(FILE, JSON.stringify({ summary, finds, near }, null, 1));
console.log(JSON.stringify(summary, null, 1));
