// stranger: a fresh clone with no keys, using the `node` a stranger has and the commands in the README: it installs, the tests
// and the type check pass, and the page plays the saved run.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "stranger-")), env = { ...process.env, ANTHROPIC_API_KEY: "", RUN_SECRET: "" }, port = 4000 + Math.floor(Math.random() * 900);
const sh = (cmd, ms) => { try { execFileSync("sh", ["-c", cmd], { cwd: dir, env, timeout: ms, stdio: "pipe" }); return ""; } catch (e) { return (`${e.stdout ?? ""}${e.stderr ?? ""}`.split("\n").find((l) => /error|ERR_|not ok|✖/i.test(l)) ?? e.message).trim().slice(0, 160); } };
let fail = "", saw = "", server;
try {
  execFileSync("git", ["clone", "-q", ".", dir]);
  const readme = readFileSync(join(dir, "README.md"), "utf8"), need = /Node(?:\.js)? (\d+)/.exec(readme)?.[1], have = Number(process.versions.node.split(".")[0]);
  for (const c of ["npm install", "npm test", "npm run dev"]) if (!readme.includes(c)) throw new Error(`expected "${c}" in the README`);
  let bad = sh("npm install --no-audit --no-fund", 60000); if (bad) throw new Error(`npm install: ${bad}`);
  bad = sh("npm test", 30000); if (bad) throw new Error(`expected npm test to pass on Node ${process.versions.node}, the README ${need ? `asks for Node ${need}` : "names no Node version"}, saw: ${bad}`);
  if (!need || have < Number(need)) throw new Error(`expected the README to name a Node version this one meets, saw ${need ?? "none"} and Node ${have}`);
  bad = sh("npx tsc --noEmit", 30000); if (bad) throw new Error(`type check: ${bad}`);
  server = spawn("npm", ["run", "dev", "--", "-p", String(port)], { cwd: dir, env, stdio: "ignore", detached: true });
  let page = ""; for (let i = 0; i < 40 && !page; i++) { await new Promise((r) => setTimeout(r, 1000)); page = await fetch(`http://localhost:${port}/`).then((r) => r.text()).catch(() => ""); }
  if (!page.includes("Check the sample shop")) throw new Error(`expected the page with "Check the sample shop" on port ${port}, saw ${page.length} characters`);
  const saved = await fetch(`http://localhost:${port}/api/saved`).then((r) => r.json()).catch(() => ({}));
  if (!(saved.items?.length >= 20)) throw new Error(`expected the saved run of the sample shop, saw ${saved.items?.length ?? 0} items`);
  saw = `Node ${process.versions.node}, install, tests and type check pass, the page plays a saved run of ${saved.items.length} items with no key`;
} catch (e) { fail = e.message.split("\n")[0]; }
if (server) try { process.kill(-server.pid); } catch {}
rmSync(dir, { recursive: true, force: true });
console.log(fail ? `FAIL stranger: ${fail}` : `ok stranger: ${saw}`); process.exit(fail ? 1 : 0);
