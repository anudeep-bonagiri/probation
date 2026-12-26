// Collects every number the page and the write-up quote, by counting the saved cases again. Usage: node bench/recount.ts && node scripts/numbers.ts
import { readFileSync, writeFileSync } from "node:fs";
import { recallBook } from "../agent/book.ts";
const read = (f: string) => JSON.parse(readFileSync(f, "utf8")), said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length;
const kill = read("bench/results/kill.json"), again = read("bench/results/retest.json"), recount = read("bench/results/recount.json"), stress = read("bench/results/stress.json"), odd = read("bench/results/odd-words.json"), fresh = read("bench/results/new.json").summary, { recalls, from, to } = recallBook();
const more = (s: "nhtsa" | "fda") => { const b = recallBook(s), k = (kind: string) => n(b.recalls, (r) => r.kind === kind); return { total: b.recalls.length, from: b.from, to: b.to, kinds: Object.fromEntries([...new Set(b.recalls.map((r) => r.kind!))].map((x) => [x, k(x)])) }; };
/** The two tests on the other two agencies. The first one failed. */
const wide = (f: string) => { const { summary: x } = read(f); return { recalled: x.recalled, clean: x.clean, agent: { found: x.agent.found, falseAlarms: x.agent.falseAlarms, pullOnClean: x.agent.pullOnClean }, pullWhenGiven: x.agent.pullWhenTheFactIsGiven, asked: x.asked, titles: { found: x.titleMatching.found, falseAlarms: x.titleMatching.falseAlarms }, usd: x.usd, calls: x.calls }; };
const small = ({ cases }: any, cut: number) => { const real = cases.filter((c: any) => c.real), near = cases.filter((c: any) => !c.real); return {
  agent: { found: n(real, (c) => said(c) && c.us.includes(c.picked)), wrong: n(near, said) }, names: { found: n(real, (c) => c.name.score >= cut && c.us.includes(c.name.id)), wrong: n(near, (c) => c.name.score >= cut) } }; };
const cut = kill.summary.nameMatchingBestCutoff.t, { second, ...spent } = recount;
const out = {
  recalls: { total: recalls.length, from, to, usableBarcode: n(recalls, (r) => r.upcs.length), someUnitsOnly: n(recalls, (r) => r.someUnitsOnly) },
  more: { nhtsa: more("nhtsa"), fda: more("fda") }, wider: wide("bench/results/wider.json"), wider2: wide("bench/results/wider-2.json"),
  first: small(kill, cut), retest: small(again, cut),
  /** Read by Claude, not counted by code: see bench/FINAL_RESULT.md and bench/NEW_RESULT.md. */
  spent: { ...spent, pullTooStrong: 9 }, fresh: { ...second, medianSeconds: fresh.medianSeconds, usd: fresh.usd, calls: fresh.calls, pullTooStrong: 0 },
  stress: { ok: stress.ok, of: stress.of }, odd: { withLooks: odd.withLooks, without: odd.without, of: odd.of },
};
writeFileSync("data/numbers.json", JSON.stringify(out, null, 1) + "\n"); console.log(JSON.stringify(out, null, 1));
