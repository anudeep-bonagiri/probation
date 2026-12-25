// Does letting the examiner look further help? The same listings, with its tools and without. Usage: node --env-file=.env.local bench/odd-words.ts
import { readFileSync, writeFileSync } from "node:fs";
import { recallBook } from "../agent/book.ts";
import { headline } from "../agent/examiner.ts";
import { claude, type Model } from "../agent/model.ts";
import { Runner } from "../agent/runner.ts";
import { MemoryStore } from "../agent/store.ts";

const { cases } = JSON.parse(readFileSync("bench/odd-words.json", "utf8")), { finder } = recallBook(), real = claude(); let usd = 0;
const ask = (looks: boolean): Model => async (a) => { const r = await real<any>(looks || !a.tools ? a : { ...a, tools: undefined, system: a.system.replace(/You can look further[\s\S]*?second search\.\n\n/, "") }); usd += r.usd; return r; };
const go = async (looks: boolean) => (await new Runner({ store: new MemoryStore(), finder, model: ask(looks), space: "odd", turns: 5 }).run(cases.map((c: any, i: number) => ({ id: `o${i}`, title: c.title, brand: "", text: c.text, codes: [] })))).map((c, i) => {
  const r = finder.byId(c.verdict.recallId ?? ""), said = c.verdict.answer === "pull" || c.verdict.answer === "check";
  return { title: cases[i].title, ok: said && !!r && new RegExp(cases[i].right, "i").test(`${headline(r)} ${r.name}`), answer: c.verdict.answer, recall: r ? `${r.id} ${r.name.slice(0, 60)}` : "", looked: c.steps.find((s) => s.step === "examined")?.looked ?? [] };
});
const withLooks = await go(true), without = await go(false);
for (const [i, c] of withLooks.entries()) console.log(c.ok ? "ok  " : "miss", without[i].ok ? "ok  " : "miss", c.title, "|", c.answer, c.recall, "|", c.looked.map((x) => `${x.tool === "search_recalls" ? "searched" : "opened"} ${x.asked}`).join("; "), "| without:", without[i].answer, without[i].recall);
const out = { ran: new Date().toISOString(), of: cases.length, withLooks: withLooks.filter((c) => c.ok).length, without: without.filter((c) => c.ok).length, usd: Math.round(usd * 1e4) / 1e4, cases: withLooks.map((c, i) => ({ ...c, without: without[i] })) };
writeFileSync("bench/results/odd-words.json", JSON.stringify(out, null, 1)); console.log(out.withLooks, "with,", out.without, "without, of", out.of, "$" + out.usd);
