// Turns saved pages from Canada's recall site into listing-like text. Usage: node bench/notices.ts <folder of saved pages> <since> <until> <out.json>
// The pages were read once each, two seconds apart. Contains information licensed under the Open Government Licence - Canada.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pullRecalls } from "../agent/recalls.ts";

const [folder, since = "2023-01-01", until = "2026-12-31", outFile = "bench/notices.json"] = process.argv.slice(2);
const strip = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<\/(p|li|td|th|tr|div|h\d)>/g, " \n").replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&[a-z]+;|&#\d+;/g, " ")
  .split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).join(". ").replace(/([.:;,])\.\s/g, "$1 ").trim();
const cut = (h: string, from: RegExp, to: RegExp) => { const a = h.search(from); if (a < 0) return ""; const rest = h.slice(a), b = rest.slice(10).search(to); return b < 0 ? rest : rest.slice(0, b + 10); };

/** Leave the product, take out anything that says "this was recalled" or points at the US agency. */
const listingText = (s: string) => s.replace(/https?:\/\/\S+/g, " ")
  .replace(/\bThe following products are affected:?\.?/gi, " ")
  .replace(/\b(?:This|The) (?:voluntary )?(?:recall|corrective action|advisory|alert|warning)(?: \w+)? (?:involves|includes|affects|concerns|applies to|covers|is for)( only)?( the)?/gi, " ")
  .replace(/\b(?:recalled|affected|recall)\b/gi, " ")
  .split(/(?<=[.!?])\s+/).filter((x) => !/health canada|consumer product safety commission|cpsc|united states|sold in canada|hazard|injur/i.test(x)).join(" ")
  .replace(/\s+/g, " ").trim().slice(0, 1200);

const raw = (await pullRecalls(since)).raw.filter((r) => String(r.RecallDate).slice(0, 10) <= until);
const byUrl = new Map<string, string[]>();
for (const r of raw) for (const i of r.Inconjunctions ?? []) {
  // A few links in the feed have one address pasted inside another. The last one is the real one.
  const typed = String(i.URL ?? "").trim(), u = typed.slice(typed.lastIndexOf("https://"));
  if (u.includes("recalls-rappels.canada.ca")) byUrl.set(u, [...(byUrl.get(u) ?? []), String(r.RecallNumber)]);
}
const out: object[] = []; const missing: string[] = [];
for (const [url, us] of byUrl) {
  const key = createHash("sha256").update(url).digest("hex").slice(0, 16), file = `${folder}/${key}.html`;
  const html = existsSync(file) ? readFileSync(file, "utf8") : "";
  const product = strip(cut(html, /<div class="field field--name-field-product /, /<div class="issue-type/)).replace(/^Product\.?\s*/, "").replace(/\s*\.$/, "")
    .replace(/\s+recalled (?:due|for|because)\b.*$/i, "").replace(/\brecalled by\b/gi, "by");
  const brand = [...cut(html, /<div class="ar-brand">/, /<\/details>/).matchAll(/<div class="field--item">([\s\S]*?)<\/div>/g)].map((m) => strip(m[1])).join(", ");
  const text = listingText(strip(cut(html, /<section class="ar-affected-products/, /<\/section>/).replace(/<h2[\s\S]*?<\/h2>/, "")));
  if (!product || !text) { missing.push(url); continue; }
  out.push({ key, url, us: [...new Set(us)], product, brand, text });
}
writeFileSync(outFile, JSON.stringify({ source: "recalls-rappels.canada.ca, Open Government Licence - Canada", notices: out }, null, 1));
const recalls = new Set([...byUrl.values()].flat());
console.log(`${recalls.size} US recalls link to ${byUrl.size} Canadian notices. Usable text: ${out.length}. No page or no product text: ${missing.length}`);
for (const u of missing) console.log("  left out:", u);
