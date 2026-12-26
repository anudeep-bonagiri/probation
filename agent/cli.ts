// The agent from a terminal.
//   node --env-file=.env.local agent/cli.ts sample               check the made-up shop, state in state/, safe to kill and run again
//   node --env-file=.env.local agent/cli.ts list products.csv    check your own shop's product export
//   node --env-file=.env.local agent/cli.ts watch products.csv   check it, then stay awake: every six hours read the agencies' new recalls and ask again only about what they touch
import { readFileSync, writeFileSync } from "node:fs";
import { AGENCY, desk, recallBook, sourceOf } from "./book.ts";
import { claude, type Model } from "./model.ts";
import { deskWith, pullNews, SOURCES, touched } from "./news.ts";
import { Runner, type Checked } from "./runner.ts";
import { runSample } from "./sample.ts";
import { readList } from "./shop.ts";
import { FileStore, hash } from "./store.ts";
import type { Recall } from "./types.ts";

const [what, name] = process.argv.slice(2), store = new FileStore("state");
let calls = 0, usd = 0; const real = claude();
const model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
const LABEL = { pull: "PULL IT ", check: "CHECK   ", none: "no match", person: "PERSON  " }, spent = () => `${calls} model calls, $${usd.toFixed(4)}`;
const total = () => SOURCES.map((s) => `${recallBook(s).recalls.length} ${AGENCY[s]}`).join(", ");
const line = (c: Checked, url = "") => [LABEL[c.verdict.answer], c.listing.title, "|", url || (c.verdict.recallId ?? ""), `| ${c.verdict.rule}`, c.verdict.ask ? `| ASKS: ${c.verdict.ask.words}` : "", c.verdict.lookFor ? `| look for: ${c.verdict.lookFor}` : ""].filter(Boolean).join(" ");

if (what === "sample") {
  const start = Date.now(), space = `sample-${name ?? "local"}`;
  const run = await runSample({ store, space, model, onDone: (c) => console.log(line(c), c.verdict.dispute ? `| EXAMINER: ${c.verdict.dispute.examiner} DOUBTER: ${c.verdict.dispute.doubter}` : "", `| ${c.steps[0].note}`, ...c.steps.flatMap((s) => s.looked ?? []).map((k) => `| looked: ${k.asked}`)) });
  console.log(`${run.checked.length} checked, ${run.tookDown.length} taken down, still there after re-reading: ${run.stillThere.length}. ${spent()}, ${((Date.now() - start) / 1000).toFixed(1)} s`);
  if (process.env.SAVE) writeFileSync("runs/sample.json", JSON.stringify({ ran: new Date().toISOString(), seconds: Math.round((Date.now() - start) / 100) / 10, calls, usd: Number(usd.toFixed(4)), checked: run.checked }));
} else if ((what === "list" || what === "watch") && name) {
  const shop = () => readList(readFileSync(name, "utf8")), space = `list-${hash(name)}`, runner = (d = desk) => new Runner({ store, finder: d("cpsc"), desk: d, model, space, atOnce: 6 }), listings = shop();
  console.log(`${listings.length} listings read. The book holds ${total()} recalls.`);
  const out = await runner().run(listings), url = (c: Checked, more: Recall[] = []) => (more.find((r) => r.id === c.verdict.recallId) ?? SOURCES.map((s) => desk(s).byId(c.verdict.recallId ?? "")).find(Boolean))?.url ?? "";
  for (const c of out) if (c.verdict.answer !== "none") console.log(line(c, url(c)));
  console.log(`${out.filter((c) => c.verdict.answer === "none").length} of ${out.length} match nothing. ${spent()}`);
  for (const known = new Set<string>(); what === "watch";) {
    const { at, fresh, silent } = await pullNews(), news = fresh.filter((r) => !known.has(r.id)); for (const r of news) known.add(r.id);
    const now = shop(), d = deskWith(fresh), hits = touched(now, news, d), ids = new Set(hits.map((h) => h.listing));
    console.log(`${at} woke up. ${SOURCES.map((s) => `${news.filter((r) => sourceOf(r) === s).length} new from ${AGENCY[s]}`).join(", ")}${silent.length ? `. No answer from ${silent.map((s) => AGENCY[s]).join(", ")}` : ""}. ${ids.size} of ${now.length} listings touched.`);
    for (const c of await runner(d).run(now.filter((l) => ids.has(l.id)))) console.log(line(c, url(c, fresh)));
    if (process.env.ONCE) break; await new Promise((r) => setTimeout(r, 6 * 3600_000));
  }
} else { console.log("usage: agent/cli.ts sample | agent/cli.ts list <products.csv> | agent/cli.ts watch <products.csv>"); process.exit(2); }
