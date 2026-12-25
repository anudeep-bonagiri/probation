// Part 1 is done when the reader holds every recall in the feed and 30 random ones from all years say what their public page says.
import { createHash } from "node:crypto";
import { recallBook } from "../agent/book.ts";
import { BOT } from "../agent/recalls.ts";
import { quoted, words } from "../agent/words.ts";

const { recalls } = recallBook();
const need = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
need(recalls.length >= 10142, `${recalls.length} recalls held (10,142 on Dec 24, 2026)`);
need(recalls.some((r) => r.id === "21198") && recalls.some((r) => r.date < "1980"), "old recalls are there, the 2021 newborn lounger among them");
need(recalls.every((r) => r.limits.every((s) => r.text.includes(s))), "every limit shown is a sentence copied from the recall");
need(new Set(recalls.map((r) => r.id)).size === recalls.length, "every recall number is there once");
need(recalls.every((r) => r.name && r.text && r.url && /^\d{4}-\d\d-\d\d$/.test(r.date)), "every recall has a product, a text, a link and a date");
need(recalls.every((r) => r.codes.every((c) => r.text.includes(c))), "every code to look for is in the recall text letter for letter");

const pick = recalls.map((r) => ({ r, h: createHash("sha256").update("page check " + r.id).digest("hex") })).sort((a, b) => (a.h < b.h ? -1 : 1)).slice(0, 30).map((x) => x.r);
let same = 0;
for (const r of pick) {
  const ask = () => fetch(r.url, { headers: { "user-agent": BOT }, signal: AbortSignal.timeout(30_000) }), res = await ask().catch(async () => { await new Promise((ok) => setTimeout(ok, 5000)); return ask(); });
  if ([401, 403, 429].includes(res.status)) { console.log(`stopped: cpsc.gov answered ${res.status}`); process.exitCode = 1; break; }
  const page = (await res.text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&ldquo;|&rdquo;|&#8220;|&#8221;/g, '"').replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&reg;|&trade;|&#174;|&#8482;/g, "");
  const on = new Set(words(page)), mine = [...new Set(words(r.text))], share = mine.filter((w) => on.has(w)).length / mine.length;
  // The agency's own pages leave out phone numbers and notes that its feed still holds, mostly on old notices.
  const ok = res.ok && share >= 0.9 && r.codes.every((c) => quoted(c, page) || page.includes(c));
  if (ok) same++; else console.log(`     differs: ${r.id} (${Math.round(share * 100)}% of its words are on the page, status ${res.status})`);
  await new Promise((ok) => setTimeout(ok, 1500));
}
need(same >= 27, `${same} of 30 random recalls match the words and codes on their public page`);
