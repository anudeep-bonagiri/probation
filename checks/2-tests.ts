// Part 2 is done when the agent and its rivals have a counted result on the held-out notices, and counting the saved cases again gives the same numbers.
import { readFileSync } from "node:fs";
const read = (f: string) => JSON.parse(readFileSync(f, "utf8")), said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length;
const need = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
const { summary: s, finds, near } = read("bench/results/new.json"), { second } = read("bench/results/recount.json"), used = new Set(read("bench/notices.json").notices.map((x: any) => x.key));
need(n(finds, (c) => said(c) && c.right) === s.agent.found && n(near, said) === s.agent.falseAlarms, `agent: ${s.agent.found} of ${finds.length} found, ${s.agent.falseAlarms} false alarms in ${near.length}`);
for (const [who, r] of [["its own search with no model", second.ownSearchNoModel], ["title matching", second.titleMatching], ["barcodes", second.barcode]] as const) need(s.agent.found - s.agent.falseAlarms > r.found - r.falseAlarms, `ahead of ${who}: ${r.found} found, ${r.falseAlarms} false alarms`);
need(finds.every((c: any) => !used.has(c.key)), "no notice in it was used in an earlier test");
