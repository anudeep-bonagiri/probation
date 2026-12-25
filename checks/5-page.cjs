// Part 5 is done when a fresh browser finishes a shop check in under 60 seconds, a stopped run picks up on screen, and what was pulled is really gone from the shop's list.
// Usage: PLAYWRIGHT=<path to playwright> node checks/5-page.cjs http://localhost:4984/
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const url = process.argv[2] || "http://localhost:3000/";
const need = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ channel: "chrome" }), p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(e.message)); p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(new URL(url).origin)) errors.push(`${r.status()} ${r.url()}`); });
  const head = () => p.textContent("h1");
  await p.goto(url); const start = Date.now(); await p.click("button.go");
  await p.waitForFunction(() => /Checked ([6-9]|1\d) of/.test(document.querySelector("h1").textContent), null, { timeout: 60000 });
  await p.click("text=Stop it halfway"); await p.waitForSelector("text=Pick it up again", { timeout: 30000 }); const stopped = Number(/(\d+) of/.exec(await head())[1]);
  need(stopped < 24, `stopped on screen: ${await head()}`);
  await p.reload(); await p.click("text=Pick it up again"); await p.waitForSelector("text=/to pull/", { timeout: 60000 }); const seconds = (Date.now() - start) / 1000;
  need(seconds < 60, `finished in ${seconds.toFixed(0)} seconds, with a stop and a reload in the middle: ${await head()}`);
  const pulled = await p.locator(".pull").count(); await p.click("text=See why"); await p.click("summary"); const list = new URL(await p.getAttribute("dialog li a", "href"), url).href, left = (await (await p.request.get(list)).json()).products.length;
  need(left === 24 - pulled, `${pulled} pulled, and the shop's own list went from 24 to ${left}`);
  need(/again: the shop's list now/.test(await p.innerText("dialog")), "the reason and the steps are on the sheet");
  await p.click("dialog .x"); await p.click("text=How it works"); await p.waitForSelector("text=How often is it wrong?"); await p.click("text=Back to the shop"); await p.waitForSelector("text=Find the recalled products");
  need(errors.length === 0, `no errors on the page${errors.length ? ": " + errors.join("; ") : ""}`);
  await b.close();
})().catch((e) => { console.log("FAIL", e.message.split("\n")[0]); process.exit(1); });
