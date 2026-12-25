// edges: what a judge tries next, on a phone 390 px wide. A short first screen with one button, two taps in a row,
// a finished run that is still there after a look at "How it works", a service that does not answer, a service that is down.
// Usage: BASE_URL=<page address> PLAYWRIGHT=<path> node checks/edges.mjs     With live checks on, one run costs about $0.09.
import { BASE, chromium, report, text } from "./_page.mjs";
const fails = [], saw = [], b = await chromium.launch({ channel: "chrome" });
const phone = async () => (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
const step = async (name, f) => { try { await f(); } catch (e) { fails.push(`${name}: ${e.message.split("\n")[0]}`); } };
const API = /\/api\/(check|saved)/;

await step("first screen", async () => {
  const p = await phone(); let runs = 0; p.on("request", (r) => { if (/\/api\/saved/.test(r.url()) || (/\/api\/check/.test(r.url()) && JSON.parse(r.postData()).id === "7001")) runs++; });
  await p.goto(BASE, { timeout: 20000 });
  const words = (await p.innerText("body")).split(/\s+/).filter(Boolean).length, buttons = await p.locator("button.go").count();
  if (words > 60 || buttons !== 1) throw new Error(`expected at most 60 words and one main button, saw ${words} words and ${buttons} buttons`);
  await p.locator("button.go").dblclick({ timeout: 5000 });
  await p.waitForFunction(() => /to pull/.test(document.querySelector("h1")?.textContent ?? ""), null, { timeout: 60000 });
  if (runs > 1) throw new Error(`expected two taps to start one run, saw ${runs}`);
  const done = await text(p, "h1"); saw.push(`${words} words, one button, two taps gave one run: "${done}"`);
  await step("back from How it works", async () => {
    await p.click("text=How it works"); await p.waitForSelector("text=Back to the shop", { timeout: 20000 }); await p.click("text=Back to the shop"); await p.waitForSelector("header nav", { timeout: 20000 }); await p.waitForTimeout(1500);
    const now = await text(p, "h1"); if (now !== done) throw new Error(`expected the finished run "${done}" still on screen, saw "${now}"`);
    saw.push("the run is still there after How it works");
  });
});
await step("service does not answer", async () => {
  const p = await phone(); await p.route(API, () => {}); await p.goto(BASE, { timeout: 20000 }); await p.tap("button.go"); await p.waitForTimeout(15000);
  const says = `${await text(p, "h1")} / ${await text(p, ".note")}`;
  if (!/slow|waiting|taking longer|no answer/i.test(says)) throw new Error(`expected the page to say it is waiting after 15 seconds of silence, saw "${says}"`);
  saw.push(`silence: "${says}"`);
});
await step("service is down", async () => {
  const p = await phone(); await p.route(API, (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"why":"down"}' })); await p.goto(BASE, { timeout: 20000 }); await p.tap("button.go");
  const again = await p.waitForSelector("text=Pick it up again", { timeout: 30000 }).catch(() => null);
  if (!again) throw new Error(`expected "Pick it up again" within 30 seconds, saw "${await text(p, "h1")}"`);
  saw.push(`down: "${await text(p, "h1")}" with a way to go on`);
});
await b.close(); report("edges", fails, saw.join("; "));
