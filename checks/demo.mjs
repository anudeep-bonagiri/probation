// demo: a stranger presses the one button, sees what to pull, opens the reason with the same words marked in both texts,
// and reads under the heading how long the run took, how many model calls it made and what it cost.
// Usage: BASE_URL=<page address> PLAYWRIGHT=<path> node checks/demo.mjs     With live checks on, one run costs about $0.09.
import { BASE, chromium, report, text } from "./_page.mjs";
const fails = [], b = await chromium.launch({ channel: "chrome" }), p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
let saw = "";
try {
  await p.goto(BASE, { timeout: 20000 });
  const go = p.locator("button.go", { hasText: "Check the sample shop" });
  if (!(await go.count())) throw new Error(`expected the button "Check the sample shop" at ${BASE}, saw the heading "${await text(p, "h1")}"`);
  const t0 = Date.now(); await go.click();
  await p.waitForFunction(() => /to pull/.test(document.querySelector("h1")?.textContent ?? ""), null, { timeout: 60000 }).catch(() => {});
  const head = await text(p, "h1"), secs = ((Date.now() - t0) / 1000).toFixed(0);
  if (!/[1-9]\d* to pull/.test(head)) throw new Error(`expected "N to pull" within 60 seconds, saw "${head}"`);
  const note = await text(p, ".note");
  if (!(/\d+(\.\d+)? (s|seconds)\b/.test(note) && /\d+ model calls/.test(note) && /\$\d+\.\d+/.test(note))) fails.push(`expected the run's seconds, model calls and cost under the heading, saw "${note}"`);
  await p.click("text=See why"); await p.waitForSelector("dialog[open]", { timeout: 5000 });
  const title = await text(p, "dialog h2"), marks = await p.$$eval("dialog .pair section", (s) => s.map((x) => x.querySelectorAll("mark").length));
  if (!/Pull it/.test(title)) fails.push(`expected the first reason to say "Pull it", saw "${title}"`);
  if (!(marks.length === 2 && marks.every((n) => n > 0))) fails.push(`expected marked words in the listing and in the recall, saw ${JSON.stringify(marks)}`);
  await p.click("dialog summary"); const trace = await text(p, "dialog details");
  for (const part of ["Finder", "Examiner", "Doubter", "Gate"]) if (!trace.includes(part)) fails.push(`expected ${part} in "What the agent did", saw "${trace.slice(0, 80)}"`);
  saw = `"${head}" after ${secs} s, "${title}" with ${marks.join(" and ")} marked words, note: "${note}"`;
} catch (e) { fails.push(e.message.split("\n")[0]); }
await b.close(); report("demo", fails, saw);
