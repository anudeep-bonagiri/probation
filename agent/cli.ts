// The agent from a terminal.
//   node --env-file=.env.local agent/cli.ts sample              check the made-up shop, state in state/, safe to kill and run again
//   node --env-file=.env.local agent/cli.ts shop example.com    check a public Shopify shop you name; nothing is saved but its progress
import { writeFileSync } from "node:fs";
import { claude, type Model } from "./model.ts";
import { Runner } from "./runner.ts";
import { recallBook, runSample } from "./sample.ts";
import { readShop } from "./shop.ts";
import { FileStore, hash } from "./store.ts";

const [what, address] = process.argv.slice(2), store = new FileStore("state");
let calls = 0, usd = 0; const real = claude();
const model: Model = async (a) => { calls++; const r = await real<any>(a); usd += r.usd; return r; };
const LABEL = { pull: "PULL IT ", check: "CHECK   ", none: "no match", person: "PERSON  " };

if (what === "sample") {
  const start = Date.now(), space = `sample-${address ?? "local"}`;
  const run = await runSample({ store, space, model, onDone: (c) => console.log(LABEL[c.verdict.answer], c.listing.title, "|", c.verdict.recallId ?? "", c.verdict.rule, c.verdict.lookFor ? `| "${c.verdict.lookFor}"` : "") });
  console.log(`${run.checked.length} checked, ${run.tookDown.length} taken down, still there after re-reading: ${run.stillThere.length}. ${calls} model calls, $${usd.toFixed(4)}, ${((Date.now() - start) / 1000).toFixed(1)} s`);
  if (process.env.SAVE) { const { recalls } = recallBook(); writeFileSync("runs/sample.json", JSON.stringify({ ran: new Date().toISOString(), seconds: Math.round((Date.now() - start) / 100) / 10, calls, usd: Number(usd.toFixed(4)), checked: run.checked, recalls: recalls.filter((r) => run.checked.some((c) => c.verdict.recallId === r.id)) })); }
} else if (what === "shop" && address) {
  const listings = await readShop(address), { finder } = recallBook();
  console.log(`${listings.length} listings read. Checking them against ${recallBook().recalls.length} recalls.`);
  const out = await new Runner({ store, finder, model, space: `shop-${hash(address)}`, atOnce: 6 }).run(listings);
  // Someone else's shop: the strongest thing this ever says is "looks like".
  for (const c of out) if (c.verdict.answer !== "none") console.log(c.verdict.answer === "person" ? "not checked:" : "looks like a recalled product, check the label:", c.listing.title, "|", finder && recallBook().recalls.find((r) => r.id === c.verdict.recallId)?.url, `| "${c.verdict.lookFor ?? c.verdict.rule}"`);
  console.log(`${out.filter((c) => c.verdict.answer === "none").length} of ${out.length} match nothing. ${calls} model calls, $${usd.toFixed(4)}`);
} else { console.log("usage: agent/cli.ts sample | agent/cli.ts shop <address>"); process.exit(2); }
