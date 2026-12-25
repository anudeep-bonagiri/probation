// Runs the agent on a set of cases and counts. Uses the real runner, so it can be killed and started again.
// Usage: node --env-file=.env.local bench/run.ts <set.json> <result.json> [how many]     a result file is never overwritten
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { recallBook } from "../agent/book.ts";
import { claude, GiveUp, type Model } from "../agent/model.ts";
import { Runner } from "../agent/runner.ts";
import { FileStore, hash } from "../agent/store.ts";
import { asListing, barcode, type Notice } from "./names.ts";

const [setFile, outFile, most] = process.argv.slice(2), read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
if (existsSync(outFile)) throw new Error("this set has already been run; one run counts");
const set = read(setFile), { notices } = read(set.notices) as { notices: Notice[] }, get = (k: string) => notices.find((n) => n.key === k)!, { recalls, finder } = recallBook();
let calls = 0, usd = 0; const LIMIT = Number(process.env.MOST_USD ?? 1), times: number[] = [], real = claude(), store = new FileStore("state");
const model: Model = async (a) => { if (usd > LIMIT) throw new GiveUp("over the money set for this run"); calls++; const r = await real<any>(a); usd += r.usd; return r; };

async function part(keys: string[], hidden: boolean) {
  const out: any[] = []; let next = 0; const todo = keys.slice(0, most ? Number(most) : undefined);
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < todo.length) {
      const n = get(todo[next++]), l = asListing(n), hide = new Set(hidden ? n.us : []), space = `${hash(setFile)}-${hidden ? "near" : "real"}`;
      const c = await new Runner({ store, finder, model, space, hide, turns: 6 }).check(l), v = c.verdict, paid = c.steps.filter((s) => s.step !== "found").reduce((a, s) => a + s.ms, 0); if (paid) times.push(paid);
      const top = finder.find(l, 1, hide)[0];
      out.push({ key: n.key, product: n.product, us: n.us, inFive: finder.find(l, 5, hide).some((x) => n.us.includes(x.recall.id)), answer: v.answer, recall: v.recallId ?? "", right: n.us.includes(v.recallId ?? ""), rule: v.rule, limit: v.limit, facts: v.facts, differences: v.differences, dispute: v.dispute, looked: c.steps.find((s) => s.step === "examined")?.looked ?? [], search: { id: top?.recall.id ?? "", score: top?.score ?? 0 }, bar: barcode(l, recalls, hide) });
    }
  }));
  return out.sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
}
const finds = await part(set.finds, false), near = await part(set.nearMisses.map((x: any) => x.key ?? x), true);
const said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length; times.sort((a, b) => a - b);
const summary = { ran: new Date().toISOString(), recalls: recalls.length, finds: finds.length, nearMisses: near.length, rightRecallInFinderFive: n(finds, (c) => c.inFive),
  agent: { found: n(finds, (c) => said(c) && c.right), otherRecallNamed: n(finds, (c) => said(c) && !c.right), falseAlarms: n(near, said), notChecked: n([...finds, ...near], (c) => c.answer === "person"), pullOnFinds: n(finds, (c) => c.answer === "pull"), pullOnNearMisses: n(near, (c) => c.answer === "pull") },
  lookedFurther: n([...finds, ...near], (c) => c.looked.length), calls, usd: Math.round(usd * 1e4) / 1e4, medianSeconds: times.length ? times[Math.floor(times.length / 2)] / 1000 : 0 };
writeFileSync(outFile, JSON.stringify({ summary, finds, near }, null, 1)); console.log(JSON.stringify(summary, null, 1));
