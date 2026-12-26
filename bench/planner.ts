// Does the planner leave the first test's items alone? Asks it about every case of bench/new.json, and runs the whole agent again on the ones it sends further.
// These cases are used up, so this is a check that nothing broke, not a new score. Usage: node --env-file=.env.local bench/planner.ts <out.json>
import { readFileSync, writeFileSync } from "node:fs";
import { desk } from "../agent/book.ts";
import { claude, type Model } from "../agent/model.ts";
import { plan, readPlanned } from "../agent/planner.ts";
import { Runner } from "../agent/runner.ts";
import { FileStore } from "../agent/store.ts";
import type { Planned } from "../agent/types.ts";
import { asListing, type Notice } from "./names.ts";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8")), notices = read("bench/notices-new.json").notices as Notice[], then = read("bench/results/new.json"), real = claude(); let usd = 0, next = 0;
const model: Model = async (a) => { const r = await real<any>(a); usd += r.usd; return r; }, sent: any[] = [], cases = [...then.finds.map((c: any) => ({ c, near: false })), ...then.near.map((c: any) => ({ c, near: true }))];
const plans = new Map<string, Planned>(), keys = [...new Set(cases.map((x) => x.c.key))] as string[];
await Promise.all(Array.from({ length: 6 }, async () => { while (next < keys.length) { const k = keys[next++], l = asListing(notices.find((n) => n.key === k)!); plans.set(k, readPlanned((await model<Planned>(plan(l))).data, l)); } }));
for (const { c, near } of cases) { const p = plans.get(c.key)!; if (!p.also.length) continue;
  const v = (await new Runner({ store: new FileStore("state"), finder: desk("cpsc"), desk, model, space: `planner-${near ? "near" : "real"}`, hide: new Set(near ? c.us : []) }).check(asListing(notices.find((n) => n.key === c.key)!))).verdict;
  sent.push({ product: c.product, also: p.also, near, us: c.us, before: `${c.answer} ${c.recall}`.trim(), now: `${v.answer} ${v.recallId ?? ""}`.trim(), rule: v.rule }); }
const out = { ran: new Date().toISOString(), notices: keys.length, sentFurther: new Set(sent.map((s) => s.product)).size, cases: sent, usd: Math.round(usd * 1e4) / 1e4 };
writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + "\n"); console.log(JSON.stringify(out, null, 1));
