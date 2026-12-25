// numbers: every count the entry quotes is the one the saved cases give when counted again, in the README and in the
// submission text alike. The before and after: right recall found by matching titles, then by the agent, on the 60 newest notices.
import { existsSync, readFileSync } from "node:fs";
const read = (f) => JSON.parse(readFileSync(f, "utf8")), fails = [], said = (c) => c.answer === "pull" || c.answer === "check";
const n = read("data/numbers.json"), { summary, finds, near } = read("bench/results/new.json"), run = read("runs/sample.json");
const found = finds.filter((c) => said(c) && c.right).length, alarms = near.filter(said).length, f = n.fresh;
if (found !== f.agent.found || alarms !== f.agent.falseAlarms || found !== summary.agent.found) fails.push(`expected the recount ${found} found and ${alarms} false alarms in data/numbers.json, saw ${f.agent.found} and ${f.agent.falseAlarms}`);
const total = n.recalls.total, before = `${f.titleMatching.found} of ${finds.length}`, after = `${found} of ${finds.length}`, cost = run.usd.toFixed(2);
const texts = ["README.md", "docs/SUBMISSION.md", "docs/STORY.md", "docs/ENTRY.json", "docs/script.json"].filter(existsSync);
for (const file of texts) {
  const t = readFileSync(file, "utf8");
  const counts = [...new Set([...t.matchAll(/([\d,]{4,}) (?:real )?US recalls/g)].map((m) => m[1]))].filter((x) => Number(x.replace(/,/g, "")) !== total);
  if (counts.length) fails.push(`${file}: expected ${total.toLocaleString("en-US")} US recalls, saw ${counts.join(" and ")}`);
  const costs = [...new Set([...t.matchAll(/\$(\d+\.\d+) for 24 listings/g)].map((m) => m[1]))].filter((x) => x !== cost);
  if (costs.length) fails.push(`${file}: expected $${cost} for 24 listings (runs/sample.json), saw $${costs.join(" and $")}`);
  const gone = [...new Set(t.match(/\b(?:agent|app|bench|checks|tests|scripts|data|runs)\/[\w./-]+\.\w+/g) ?? [])].filter((x) => !existsSync(x));
  if (gone.length) fails.push(`${file}: names files that are not there: ${gone.join(", ")}`);
  if (/^(README\.md|docs\/SUBMISSION\.md)$/.test(file) && !(t.includes(before) && t.includes(after))) fails.push(`${file}: expected the before and after, "${before}" and "${after}", saw ${t.includes(after) ? "only the after" : "neither"}`);
  if (/supabase/i.test(t) && !/supabase/i.test(readFileSync("README.md", "utf8"))) fails.push(`${file}: lists Supabase, the README does not`);
}
console.log(fails.length ? `FAIL numbers: ${fails.join("; ")}` : `ok numbers: ${texts.length} texts agree with the recount: ${total} recalls, titles ${before}, agent ${after}, ${alarms} false alarms in ${near.length}, $${cost} and ${run.seconds} s for 24 listings`);
process.exit(fails.length ? 1 : 0);
