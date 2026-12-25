// Part 5 is done when a fresh browser finishes a shop check in under 60 seconds with a stop and a crash in the middle, what was
// finished before the crash is on screen and not asked again, and every sheet opens, explains itself and closes on a phone.
// Usage: PLAYWRIGHT=<path to playwright> node checks/5-page.cjs http://localhost:4984/     about $0.09 with live checks on
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const url = process.argv[2] || "http://localhost:3000/";
const need = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), errors = [], asked = [];
  const open = async () => { const p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message)); p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(new URL(url).origin)) errors.push(`${r.status()} ${r.url()}`); }); p.on("request", (r) => { if (/api\/check/.test(r.url())) asked.push(JSON.parse(r.postData()).id); }); await p.goto(url); return p; };
  let p = await open(); const head = () => p.textContent("h1"), count = async () => Number(/(\d+) of/.exec(await head())[1]);
  const start = Date.now(); await p.tap("button.go");
  await p.waitForFunction(() => /Checked ([5-9]|1\d) of/.test(document.querySelector("h1").textContent), null, { timeout: 60000 });
  await p.tap("text=Stop it halfway"); await p.waitForSelector("text=Pick it up again", { timeout: 40000 }); need(await count() < 24, `stopped: ${await head()}`);
  await p.tap("text=Pick it up again"); await p.waitForFunction((n) => Number(/(\d+) of/.exec(document.querySelector("h1").textContent)?.[1]) > n, await count(), { timeout: 60000 });
  await p.close({ runBeforeUnload: false }); p = await open(); const kept = await count(), before = asked.length;
  need(/Cut off/.test(await head()) && kept > 0, `tab killed and opened again: ${await head()}, results still on screen`);
  const done = new Set(await p.$$eval("li:not(.wait) .tag b", (x) => x.map((e) => e.textContent)));
  await p.tap("text=Pick it up again"); await p.waitForSelector("text=/to pull/", { timeout: 90000 }); const seconds = (Date.now() - start) / 1000;
  need(asked.length - before === 24 - kept, `${kept} were saved, so ${asked.length - before} were asked after the crash`);
  need(seconds < 60, `finished in ${seconds.toFixed(0)} seconds in all: ${await head()}`); need(done.size === kept, "every saved item was shown before going on");
  const pulled = await p.locator(".pull").count(); need(new RegExp(`${24 - pulled} listings left`).test(await p.textContent(".note")), `${pulled} pulled, and the shop read again has ${24 - pulled} left`);
  // Every tag: open its sheet, read it, close it with a tap on the cross.
  let closed = 0, years = 0, none = 0; const texts = [];
  for (const li of await p.$$(".rail li")) {
    await (await li.$(".slip") ?? await li.$(".tag")).tap(); await p.waitForSelector("dialog[open]"); const t = await p.innerText("dialog"); texts.push(t);
    if (/^\W*No match/m.test(t)) { none++; if (/from 1973 to/.test(t)) years++; }
    await p.tap("dialog .x"); await p.waitForTimeout(60); if (!(await p.$("dialog[open]"))) closed++; else await p.keyboard.press("Escape");
  }
  need(closed === 24, `${closed} of 24 sheets close with a tap on the cross`); need(years === none, `all ${none} "No match" answers say which years were checked`);
  const hero = texts.find((t) => /Rock 'n Play sleeper/.test(t)); need(/Pull it|Check the label/.test(hero), "the first thing on the page is never cleared");
  const mirror = texts.find((t) => /LETTAN mirror/.test(t)); need(/2105/.test(mirror) && /What to do/.test(mirror), "the mirror says the limit itself and what to do"); need(texts.some((t) => /Doubter:/.test(t)), "an argument between the parts is shown");
  need(errors.length === 0, `no errors on the page${errors.length ? ": " + errors.join("; ") : ""}`); await b.close();
})().catch((e) => { console.log("FAIL", e.message.split("\n")[0]); process.exit(1); });
