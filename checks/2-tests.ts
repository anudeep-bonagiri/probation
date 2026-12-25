// Part 2 is done when all three methods have a counted result on the held-out notices, and counting the saved cases again gives the same numbers.
import { readFileSync } from "node:fs";
const { summary: s, finds, near } = JSON.parse(readFileSync("bench/results/final.json", "utf8")), said = (c: any) => c.answer === "pull" || c.answer === "check", n = (x: any[], f: (c: any) => unknown) => x.filter(f).length;
const need = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
const agent = [n(finds, (c) => said(c) && c.right), n(near, said)], names = [n(finds, (c) => c.nameRight), n(near, (c) => c.name)], bars = [n(finds, (c) => c.barRight), n(near, (c) => c.bar)];
need(agent[0] === s.agent.found && agent[1] === s.agent.falseAlarms, `agent: ${agent[0]} of ${finds.length} found, ${agent[1]} false alarms in ${near.length}`);
need(names[0] === s.nameMatching.found && names[1] === s.nameMatching.falseAlarms, `name matching: ${names[0]} found, ${names[1]} false alarms`);
need(bars[0] === s.barcode.found && bars[1] === s.barcode.falseAlarms, `barcodes: ${bars[0]} found, ${bars[1]} false alarms`);
need(agent[0] - agent[1] > names[0] - names[1], "the agent is ahead of name matching");
const retired = new Set(JSON.parse(readFileSync("bench/retest.json", "utf8")).real);
need(finds.every((c: any) => !retired.has(c.key)), "no held-out notice was used in an earlier test");
