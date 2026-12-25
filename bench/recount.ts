// Counts the saved answers of the Dec 24 held-out run again, without asking any model. Usage: node bench/recount.ts
//   - as published then, and through today's gate (the rule for "no match" changed after that run)
//   - the first model alone, and two rivals with no model: title matching, and this project's own search
import { readFileSync, writeFileSync } from "node:fs";
import { recallBook } from "../agent/book.ts";
import { Finder } from "../agent/finder.ts";
import { decide } from "../agent/gate.ts";
import { asListing, barcode, Names, type Notice } from "./names.ts";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const { notices } = read("bench/notices.json") as { notices: Notice[] }, get = (k: string) => notices.find((n) => n.key === k)!;
const answers = read("bench/results/final-answers.json"), then = read("bench/results/final.json").summary, kill = read("bench/results/kill.json");
// That run knew only the recalls since 2023, so the recount does too.
const recalls = recallBook().recalls.filter((r) => r.date >= "2023-01-01"), finder = new Finder(recalls), names = new Names(recalls);

const gate = (a: any) => {
  const r = a.examined?.candidate ? finder.byId(a.named) : undefined, seen = a.examined && { recall: r?.id ?? "", why: "", facts: a.examined.facts, covers: a.examined.covers, look_for: a.examined.look_for };
  return decide(asListing(get(a.key)), r, seen, a.doubted && { why: "", ...a.doubted }, finder.rarity);
};
const said = (v: any) => v.answer === "pull" || v.answer === "check", right = (a: any, id = "") => get(a.key).us.includes(id);
const now = { finds: answers.finds.map((a: any) => ({ a, v: gate(a) })), near: answers.near.map((a: any) => ({ a, v: gate(a) })) };

// Each rival gets one cut-off, picked on the first kill test and not touched since.
type Pick = (n: Notice, hide: ReadonlySet<string>) => { id: string; score: number };
const search: Pick = (n, hide) => { const c = finder.find(asListing(n), 1, hide)[0]; return { id: c?.recall.id ?? "", score: c?.score ?? 0 }; }, titles: Pick = (n, hide) => names.best(asListing(n), hide);
const cutoff = (pick: Pick, get = (k: string) => notices.find((n) => n.key === k)!) => {
  const seen = kill.cases.map((c: any) => ({ real: c.real, us: c.us, ...pick(get(c.key), new Set(c.real ? [] : c.us)) }));
  return seen.map((s: any) => s.score).map((t: number) => ({ t, gain: seen.filter((c: any) => c.real && c.score >= t && c.us.includes(c.id)).length - seen.filter((c: any) => !c.real && c.score >= t).length })).sort((a: any, b: any) => b.gain - a.gain || b.t - a.t)[0].t as number;
};
const rival = (pick: Pick) => { const t = cutoff(pick); return { cutoff: Math.round(t * 1000) / 1000, found: answers.finds.filter((a: any) => { const p = pick(get(a.key), new Set()); return p.score >= t && right(a, p.id); }).length, falseAlarms: answers.near.filter((a: any) => pick(get(a.key), new Set(get(a.key).us)).score >= t).length }; };

const out = {
  finds: answers.finds.length, nearMisses: answers.near.length,
  published: { found: then.agent.found, falseAlarms: then.agent.falseAlarms, pull: then.agent.pullOnFinds },
  today: { found: now.finds.filter(({ a, v }: any) => said(v) && right(a, v.recallId)).length, falseAlarms: now.near.filter(({ v }: any) => said(v)).length, pull: now.finds.filter(({ v }: any) => v.answer === "pull").length },
  firstModelAlone: { found: answers.finds.filter((a: any) => a.examined?.candidate && right(a, a.named)).length, falseAlarms: answers.near.filter((a: any) => a.examined?.candidate).length },
  ownSearchNoModel: rival(search), titleMatching: rival(titles),
  barcode: { found: answers.finds.filter((a: any) => right(a, barcode(asListing(get(a.key)), recalls, new Set()))).length, falseAlarms: answers.near.filter((a: any) => barcode(asListing(get(a.key)), recalls, new Set(get(a.key).us))).length },
};
// The second held-out set, with every recall since 1973. The rivals' cut-offs come from the same first kill test, scored against all of them.
const fresh = read("bench/results/new.json"), extra = read("bench/notices-new.json").notices as Notice[], g2 = (k: string) => extra.find((n) => n.key === k)!, book = recallBook(), allNames = new Names(book.recalls);
const search2: Pick = (n, hide) => { const c = book.finder.find(asListing(n), 1, hide)[0]; return { id: c?.recall.id ?? "", score: c?.score ?? 0 }; }, titles2: Pick = (n, hide) => allNames.best(asListing(n), hide);
const rival2 = (pick: Pick) => { const t = cutoff(pick); return { cutoff: Math.round(t * 1000) / 1000, found: fresh.finds.filter((c: any) => { const p = pick(g2(c.key), new Set()); return p.score >= t && c.us.includes(p.id); }).length, falseAlarms: fresh.near.filter((c: any) => pick(g2(c.key), new Set(c.us)).score >= t).length }; };
const second = { finds: fresh.finds.length, nearMisses: fresh.near.length, agent: { found: fresh.finds.filter((c: any) => said(c) && c.right).length, falseAlarms: fresh.near.filter(said).length, pull: fresh.finds.filter((c: any) => c.answer === "pull").length }, ownSearchNoModel: rival2(search2), titleMatching: rival2(titles2), barcode: { found: fresh.finds.filter((c: any) => c.us.includes(c.bar)).length, falseAlarms: fresh.near.filter((c: any) => c.bar).length } };
Object.assign(out, { second });
writeFileSync("bench/results/recount.json", JSON.stringify(out, null, 1) + "\n"); console.log(JSON.stringify(out, null, 1));
if (process.argv.includes("-v")) {
  for (const { a, v } of now.finds) if (!(said(v) && right(a, v.recallId))) console.log("miss ", get(a.key).product.slice(0, 60), "|", v.answer, v.recallId ?? "", v.rule);
  for (const { a, v } of now.near) if (a.examined?.candidate) console.log("near ", get(a.key).product.slice(0, 60), "|", v.answer, v.recallId ?? "", v.rule, JSON.stringify(a.doubted?.differences?.slice(0, 1)));
  console.log("pulled:", now.finds.filter(({ v }: any) => v.answer === "pull").map(({ v }: any) => v.recallId).join(" "));
}
