// The kill test, exactly as bench/KILL_TEST.md says. Usage: node --env-file=.env.local bench/kill.ts wiring|kill
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { doubt, readDoubted } from "../agent/doubter.ts";
import { examine, readExamined } from "../agent/examiner.ts";
import { Finder } from "../agent/finder.ts";
import { decide } from "../agent/gate.ts";
import { claude, TryAgain, type Ask } from "../agent/model.ts";
import { findCodes } from "../agent/recalls.ts";
import type { Doubted, Examined, Listing, Recall } from "../agent/types.ts";
import { barcode, Names } from "./names.ts";
import type { Notice } from "./split.ts";

const part = process.argv[2] ?? "wiring";
const { recalls } = JSON.parse(readFileSync("data/recalls.json", "utf8")) as { recalls: Recall[] };
const { notices } = JSON.parse(readFileSync("bench/notices.json", "utf8")) as { notices: Notice[] };
const split = JSON.parse(readFileSync("bench/split.json", "utf8"));
const get = (k: string) => notices.find((n) => n.key === k)!;
const cases = part === "wiring" ? split.wiring.flatMap((k: string) => [{ n: get(k), real: true }, { n: get(k), real: false }])
  : [...split.kill.real.map((k: string) => ({ n: get(k), real: true })), ...split.kill.nearMiss.map((k: string) => ({ n: get(k), real: false }))];

const finder = new Finder(recalls), names = new Names(recalls), ask = claude(); let usd = 0;
const say = async <T>(a: Ask): Promise<T> => { for (let i = 0; ; i++) try { const r = await ask<T>(a); usd += r.usd; return r.data; } catch (e) { if (!(e instanceof TryAgain) || i === 4) throw e; await new Promise((r) => setTimeout(r, e.waitMs ?? 1500 * 2 ** i)); } };

const listing = (n: Notice): Listing => ({ id: n.key, title: n.product, brand: n.brand, text: n.text, codes: findCodes(n.text) });
async function one({ n, real }: { n: Notice; real: boolean }) {
  const l = listing(n), hide = new Set(real ? [] : n.us), found = finder.find(l, 5, hide);
  let seen: Examined | undefined, doubted: Doubted | undefined, r: Recall | undefined;
  if (found.length) { seen = readExamined(await say<Examined>(examine(l, found)), found.length); r = found[seen.candidate - 1]?.recall; }
  if (r) doubted = readDoubted(await say<Doubted>(doubt(l, r)));
  const v = decide(l, r, seen, doubted, finder.rarity), name = names.best(l, hide), bar = barcode(l, recalls, hide);
  return { key: n.key, product: n.product, real, us: n.us, candidates: found.map((c) => c.recall.id), rightInFive: found.some((c) => n.us.includes(c.recall.id)), picked: r?.id ?? "", answer: v.answer, rule: v.rule, facts: v.facts, differences: v.differences, lookFor: v.lookFor, seen, doubted, name, bar };
}
const out: Awaited<ReturnType<typeof one>>[] = new Array(cases.length); let at = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (at < cases.length) { const i = at++; out[i] = await one(cases[i]); } }));

const real = out.filter((c) => c.real), near = out.filter((c) => !c.real), said = (c: (typeof out)[number]) => c.answer === "pull" || c.answer === "check";
const agent = { found: real.filter((c) => said(c) && c.us.includes(c.picked)).length, wrong: near.filter(said).length, wrongOnReal: real.filter((c) => said(c) && !c.us.includes(c.picked)).length, pull: out.filter((c) => c.answer === "pull").length };
const cuts = [...new Set(out.map((c) => c.name.score))].map((t) => ({ t, found: real.filter((c) => c.name.score >= t && c.us.includes(c.name.id)).length, wrong: near.filter((c) => c.name.score >= t).length })).sort((a, b) => b.found - b.wrong - (a.found - a.wrong) || a.wrong - b.wrong);
const bars = { found: real.filter((c) => c.us.includes(c.bar)).length, wrong: near.filter((c) => c.bar).length };
const verdict = part !== "kill" ? "wiring only" : agent.found < 32 ? "DEAD: found too few" : agent.wrong > 4 ? "DEAD: too many wrong accusations" : cuts[0].found - cuts[0].wrong >= agent.found - agent.wrong ? "DEAD: name matching does as well" : "ALIVE";
const summary = { part, ran: new Date().toISOString(), real: real.length, nearMisses: near.length, rightRecallInFinderFive: real.filter((c) => c.rightInFive).length, agent, nameMatchingBestCutoff: cuts[0], barcode: bars, usd: Math.round(usd * 1e4) / 1e4, verdict };
mkdirSync("bench/results", { recursive: true });
const file = `bench/results/${part}.json`;
if (part === "kill" && existsSync(file)) throw new Error("the kill test has already been run; one run counts");
writeFileSync(file, JSON.stringify({ summary, cases: out }, null, 1));
console.log(JSON.stringify(summary, null, 1));
