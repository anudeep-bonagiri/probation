// core: the agent is tested on real shop listings, not on another agency's notices. The US recall texts name the Amazon
// listing (ASIN) of some recalled products, so the truth was written by the agency. The listing text comes from the
// archived product page. The check counts the saved answers again and asks the real agent about two of the listings.
// Usage: node --env-file=.env.local checks/core.mjs     Needs Node 24. About 6 paid calls, under $0.02.
import { existsSync, readFileSync } from "node:fs";
const stop = (m) => { console.log(`FAIL core: ${m}`); process.exit(1); }, read = (f) => JSON.parse(readFileSync(f, "utf8")), said = (c) => c.answer === "pull" || c.answer === "check";
const SET = "bench/listings.json", OUT = "bench/results/listings.json", LEAST = 8;
if (!existsSync(SET)) stop(`expected ${SET} with at least ${LEAST} real listings of recalled products and ${LEAST} of products not recalled, saw no file`);
const { recallBook } = await import("../agent/book.ts").catch(() => stop("this check needs Node 24 to read the agent's code"));
const { finder } = recallBook(), { cases } = read(SET), real = cases.filter((c) => c.recall), plain = cases.filter((c) => !c.recall);
if (real.length < LEAST || plain.length < LEAST) stop(`expected at least ${LEAST} of each, saw ${real.length} recalled and ${plain.length} not recalled`);
for (const c of cases) {
  if (!/^https:\/\/web\.archive\.org\/web\/\d+/.test(c.source ?? "")) stop(`${c.asin}: expected the archived page as its source, saw ${c.source}`);
  if (new RegExp(`recall|${c.asin}`, "i").test(`${c.title} ${c.text}`)) stop(`${c.asin}: the listing text gives the answer away`);
  if (c.recall && !finder.byId(c.recall)?.text.includes(c.asin)) stop(`${c.asin}: expected recall ${c.recall} to name it, it does not`);
}
if (!existsSync(OUT)) stop(`expected the saved answers in ${OUT}, saw no file`);
const res = read(OUT), by = new Map(res.cases.map((c) => [c.asin, c])), got = (x) => x.map((c) => by.get(c.asin) ?? stop(`${c.asin}: no saved answer`));
const found = got(real).filter((a, i) => said(a) && a.picked === real[i].recall).length, alarms = got(plain).filter(said).length;
if (found !== res.summary?.agent?.found || alarms !== res.summary?.agent?.falseAlarms || !res.summary?.titleMatching) stop(`expected the summary to be the recount (${found} found, ${alarms} false alarms) beside title matching, saw ${JSON.stringify(res.summary)}`);
if (!process.env.ANTHROPIC_API_KEY) stop("not connected: no ANTHROPIC_API_KEY, so the real agent was not asked");
const { Runner } = await import("../agent/runner.ts"), { MemoryStore } = await import("../agent/store.ts"), { claude } = await import("../agent/model.ts"), { findCodes } = await import("../agent/recalls.ts");
const live = [];
for (const c of [real[0], plain[0]]) {
  const v = (await new Runner({ store: new MemoryStore(), finder, model: claude(20_000), space: "core", turnMs: 25_000, turns: 2 }).check({ id: c.asin, title: c.title, brand: c.brand ?? "", text: c.text, codes: findCodes(`${c.title} ${c.text}`) })).verdict;
  if (v.answer === "person") stop(`${c.asin}: expected the real agent to answer, saw "${v.rule}"`);
  if (!c.recall && said(v)) stop(`${c.asin}: a product that was not recalled was accused live`);
  if (c.recall && v.recallId !== c.recall) stop(`${c.asin}: expected recall ${c.recall} live, saw ${v.recallId ?? "no match"}`);
  live.push(`${c.asin} ${v.answer}`);
}
console.log(`ok core: ${found} of ${real.length} recalled listings found, ${alarms} of ${plain.length} others accused, title matching ${res.summary.titleMatching.found} and ${res.summary.titleMatching.falseAlarms}; live: ${live.join(", ")}`);
