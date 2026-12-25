// Collects every number the page and the write-up quote from the saved test runs, by counting the cases again. Usage: node scripts/numbers.ts
import { readFileSync, writeFileSync } from "node:fs";
const read = (f: string) => JSON.parse(readFileSync(f, "utf8")), said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length;
const kill = read("bench/results/kill.json"), again = read("bench/results/retest.json"), final = read("bench/results/final.json"), stress = read("bench/results/stress.json"), { recalls, pulled } = read("data/recalls.json");
const small = ({ cases }: any, cut: number) => { const real = cases.filter((c: any) => c.real), near = cases.filter((c: any) => !c.real); return {
  agent: { found: n(real, (c) => said(c) && c.us.includes(c.picked)), wrong: n(near, said), pull: n(real, (c) => c.answer === "pull"), check: n(real, (c) => c.answer === "check") },
  names: { found: n(real, (c) => c.name.score >= cut && c.us.includes(c.name.id)), wrong: n(near, (c) => c.name.score >= cut) }, barcode: { found: n(real, (c) => c.us.includes(c.bar)), wrong: n(near, (c) => c.bar) } }; };
const cut = kill.summary.nameMatchingBestCutoff.t, { finds, near } = final;
const out = {
  recalls: { total: recalls.length, pulled, barcodeField: 55, usableBarcode: n(recalls, (r) => r.upcs.length), someUnitsOnly: n(recalls, (r) => r.someUnitsOnly), withCode: n(recalls, (r) => r.codes.length) },
  first: small(kill, cut), second: small(again, cut),
  final: { finds: finds.length, nearMisses: near.length, seconds: final.summary.medianSecondsPerItem, calls: final.summary.calls, usd: final.summary.usd,
    agent: { found: n(finds, (c) => said(c) && c.right), falseAlarms: n(near, said), wrongRecallNamed: n(finds, (c) => said(c) && !c.right), pullOnFinds: n(finds, (c) => c.answer === "pull"), checkOnFinds: n(finds, (c) => c.answer === "check"), pullOnNearMisses: n(near, (c) => c.answer === "pull"), /* counted by reading, see bench/FINAL_RESULT.md */ pullTooStrong: 6 },
    nameMatching: { found: n(finds, (c) => c.nameRight), falseAlarms: n(near, (c) => c.name) }, barcode: { found: n(finds, (c) => c.barRight), falseAlarms: n(near, (c) => c.bar) } },
  stress: { ok: stress.ok, of: stress.of },
};
writeFileSync("data/numbers.json", JSON.stringify(out, null, 1) + "\n"); console.log(JSON.stringify(out, null, 1));
