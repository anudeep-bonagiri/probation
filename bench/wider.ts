// Runs the agent once on listings for car seats, tires, equipment, food and medicine, and counts. The rules are in bench/WIDER.md.
// Usage: node --env-file=.env.local bench/wider.ts <set.json> <result.json> [title cut-off]     a result file is never overwritten
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { desk, recallBook } from "../agent/book.ts";
import { claude, GiveUp, type Model } from "../agent/model.ts";
import { findCodes } from "../agent/recalls.ts";
import { Runner } from "../agent/runner.ts";
import { FileStore, hash } from "../agent/store.ts";
import type { Listing, Recall } from "../agent/types.ts";
import { Names } from "./names.ts";

export interface Case { recall: string; kind: string; form: "full" | "silent" | "outside" | "other"; title: string; brand: string; text: string; right: string[]; needs: string[] }
const [setFile, outFile, given] = process.argv.slice(2); if (existsSync(outFile)) throw new Error("this set has already been run; one run counts");
const { cases } = JSON.parse(readFileSync(setFile, "utf8")) as { cases: Case[] }, all: Recall[] = (["cpsc", "nhtsa", "fda"] as const).flatMap((s) => recallBook(s).recalls), event = new Map(all.map((r) => [r.id, r.event ?? r.id]));
let calls = 0, usd = 0; const LIMIT = Number(process.env.MOST_USD ?? 1), real = claude(), model: Model = async (a) => { if (usd > LIMIT) throw new GiveUp("over the money set for this run"); calls++; const r = await real<any>(a); usd += r.usd; return r; };
const listing = (c: Case, i: number): Listing => ({ id: `case-${i}`, title: c.title, brand: c.brand, text: c.text, codes: findCodes(`${c.title} ${c.text}`) });
/** Two products of one FDA event are one recall. */
const right = (c: Case, id = "") => !!id && c.right.some((x) => x === id || event.get(x) === event.get(id));
const names = new Names(all), out: any[] = []; let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < cases.length) {
    const i = next++, c = cases[i], l = listing(c, i), got = await new Runner({ store: new FileStore("state"), finder: desk("cpsc"), desk, model, space: `wider-${hash(setFile)}`, turns: 6 }).check(l), v = got.verdict, best = names.best(l, new Set());
    out[i] = { ...c, plan: got.steps.find((s) => s.step === "planned")?.note, answer: v.answer, named: v.recallId ?? "", isRight: right(c, v.recallId), rule: v.rule, ask: v.ask?.fact ?? "", facts: v.facts, differences: v.differences, dispute: v.dispute, looked: got.steps.flatMap((s) => s.looked ?? []), usd: got.steps.reduce((a, s) => a + s.usd, 0), title_match: { ...best, isRight: right(c, best.id) } };
  }
}));
const n = (x: any[], f: (c: any) => unknown) => x.filter(f).length, said = (c: any) => c.answer === "pull" || c.answer === "check", recalled = out.filter((c) => c.form === "full" || c.form === "silent"), clean = out.filter((c) => c.form === "outside" || c.form === "other"), silent = recalled.filter((c) => c.form === "silent" && c.needs.length);
const at = (t: number) => ({ found: n(recalled, (c) => c.title_match.score >= t && c.title_match.isRight), falseAlarms: n(clean, (c) => c.title_match.score >= t) });
const cut = given ? Number(given) : [...new Set(out.map((c) => c.title_match.score))].map((t) => ({ t, ...at(t) })).sort((a, b) => b.found - b.falseAlarms - (a.found - a.falseAlarms) || b.t - a.t)[0].t;
const summary = { ran: new Date().toISOString(), recalls: all.length, recalled: recalled.length, clean: clean.length,
  agent: { found: n(recalled, (c) => said(c) && c.isRight), otherRecallNamed: n(recalled, (c) => said(c) && !c.isRight), falseAlarms: n(clean, said), pullOnClean: n(clean, (c) => c.answer === "pull"), pullOnRecalled: n(recalled, (c) => c.answer === "pull"), pullWhenTheFactIsGiven: `${n(recalled, (c) => c.form === "full" && c.answer === "pull")} of ${n(recalled, (c) => c.form === "full")}`, notChecked: n(out, (c) => c.answer === "person") },
  asked: { right: n(silent, (c) => c.needs.includes(c.ask)), of: silent.length }, titleMatching: { cutoff: cut, ...at(cut) },
  byKind: Object.fromEntries([...new Set(out.map((c) => c.kind))].map((k) => [k, { found: `${n(recalled, (c) => c.kind === k && said(c) && c.isRight)} of ${n(recalled, (c) => c.kind === k)}`, falseAlarms: `${n(clean, (c) => c.kind === k && said(c))} of ${n(clean, (c) => c.kind === k)}` }])), calls, usd: Math.round(usd * 1e4) / 1e4 };
writeFileSync(outFile, JSON.stringify({ summary, cases: out }, null, 1)); console.log(JSON.stringify(summary, null, 1));
