// The agent from a terminal.
//   node --env-file=.env.local agent/cli.ts sample              check the made-up shop, state in state/, safe to kill and run again
//   node --env-file=.env.local agent/cli.ts list products.csv   check your own shop's product export
import { readFileSync, writeFileSync } from "node:fs";
import { claude, type Model } from "./model.ts";
import { Runner } from "./runner.ts";
import { recallBook } from "./book.ts";
import { runSample } from "./sample.ts";
import { readList } from "./shop.ts";
import { FileStore, hash } from "./store.ts";

const [what, name] = process.argv.slice(2), store = new FileStore("state");
let calls = 0, usd = 0; const real = claude();
const model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
const LABEL = { pull: "PULL IT ", check: "CHECK   ", none: "no match", person: "PERSON  " };

if (what === "sample") {
  const start = Date.now(), space = `sample-${name ?? "local"}`;
  const run = await runSample({ store, space, model, onDone: (c) => console.log(LABEL[c.verdict.answer], c.listing.title, "|", c.verdict.recallId ?? "", c.verdict.rule, c.verdict.limit ? `| limit: "${c.verdict.limit}"` : "", c.verdict.dispute ? `| EXAMINER: ${c.verdict.dispute.examiner} DOUBTER: ${c.verdict.dispute.doubter}` : "", ...c.steps.flatMap((s) => s.looked ?? []).map((k) => `| looked: ${k.asked}`)) });
  console.log(`${run.checked.length} checked, ${run.tookDown.length} taken down, still there after re-reading: ${run.stillThere.length}. ${calls} model calls, $${usd.toFixed(4)}, ${((Date.now() - start) / 1000).toFixed(1)} s`);
  if (process.env.SAVE) writeFileSync("runs/sample.json", JSON.stringify({ ran: new Date().toISOString(), seconds: Math.round((Date.now() - start) / 100) / 10, calls, usd: Number(usd.toFixed(4)), checked: run.checked }));
} else if (what === "list" && name) {
  const listings = readList(readFileSync(name, "utf8")), { finder, recalls } = recallBook();
  console.log(`${listings.length} listings read. Checking them against ${recalls.length} recalls.`);
  const out = await new Runner({ store, finder, model, space: `list-${hash(name)}`, atOnce: 6 }).run(listings);
  for (const c of out) if (c.verdict.answer !== "none") console.log(LABEL[c.verdict.answer], c.listing.title, "|", recalls.find((r) => r.id === c.verdict.recallId)?.url ?? "", `| ${c.verdict.lookFor ?? c.verdict.rule}`);
  console.log(`${out.filter((c) => c.verdict.answer === "none").length} of ${out.length} match nothing. ${calls} model calls, $${usd.toFixed(4)}`);
} else { console.log("usage: agent/cli.ts sample | agent/cli.ts list <products.csv>"); process.exit(2); }
