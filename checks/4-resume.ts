// Part 4 is done when a real run can be killed (SIGKILL) in the middle, started again, and no finished step is paid for twice.
// Uses the real models: about $0.05. Usage: node --env-file=.env.local checks/4-resume.ts
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
const space = `check4-${Date.now()}`, dir = `state/sample-${space}`;
const need = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
const files = () => { try { return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".json")); } catch { return []; } };
const steps = () => files().filter((f) => /(planned|examined|doubted)-[0-9a-f]+\.json$/.test(f)), turns = () => files().filter((f) => /\.turn\d+\.json$/.test(f));
const go = (killAt?: number) => new Promise<{ out: string; signal: string | null }>((ok) => {
  const p = spawn(process.execPath, ["agent/cli.ts", "sample", space], { env: process.env }); let out = "";
  p.stdout.on("data", (b) => { out += b; if (killAt && out.split("\n").length > killAt) p.kill("SIGKILL"); }); p.on("exit", (_, signal) => ok({ out, signal }));
});
const first = await go(9), saved = steps().length, begun = turns().length;
need(first.signal === "SIGKILL" && saved > 0, `killed after ${first.out.trim().split("\n").length} of 24 listings: ${saved} paid steps saved, ${begun - saved} in the air`);
const second = await go(), last = second.out.trim().split("\n").pop()!, calls = Number(/(\d+) model calls/.exec(last)?.[1]);
need(/^24 checked/.test(last), `second run: ${last}`);
need(steps().length === saved + calls, `${steps().length} paid steps in all: ${saved} from before the kill, ${calls} after. Nothing finished was asked twice`);
need(turns().length - steps().length <= 4, `${turns().length - steps().length} steps were cut off in the air and asked again (at most 4, one for each worker)`);
const third = (await go()).out.trim().split("\n").pop()!;
need(/ 0 model calls/.test(third), `third run, nothing changed: ${third}`);
