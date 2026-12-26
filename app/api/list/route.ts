// Checks the product export a shop owner drops in. The answer goes to that visitor only and never says more than "looks like, check the label".
import { desk } from "../../../agent/book.ts";
import { codeNames } from "../../../agent/facts.ts";
import { SOURCES } from "../../../agent/news.ts";
import { Runner, type Checked } from "../../../agent/runner.ts";
import { sampleProducts } from "../../../agent/sample.ts";
import { BadList, readList } from "../../../agent/shop.ts";
import { MemoryStore } from "../../../agent/store.ts";
import { begin, no, paidModel, purse, show, who, yes } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";
const MOST_ITEMS = 12;

export async function POST(req: Request) {
  const b = await begin(req, 2_400_000); if ("stop" in b) return b.stop;
  if (!purse().room(who(req), 0.1)) return no("Today's live checks are used up. Come back tomorrow.", 429);
  if (typeof b.body?.file !== "string") return no("Choose a file under 2 MB.");
  let listings; try { listings = readList(b.body.file); } catch (e) { return no(e instanceof BadList ? e.message : "That file could not be read."); }
  if (!listings.length) return no("No products were found in that file.");
  // Plain search looks at everything. The paid part looks only at the listings most like a recall.
  const alike = listings.map((x) => { const hits = SOURCES.flatMap((s) => desk(s).find(x, 2).map((c) => ({ score: c.score, named: codeNames(x, c.recall, desk(s).rarity) }))); return { x, named: hits.some((h) => h.named), top: Math.max(0, ...hits.map((h) => h.score)) }; })
    .filter((y) => y.top > 0).sort((a, b) => Number(b.named) - Number(a.named) || b.top - a.top), picked = alike.slice(0, MOST_ITEMS).map((y) => y.x);
  // Kept in memory for this one answer. Nothing from the file is saved.
  const out: Checked[] = await new Runner({ store: new MemoryStore(), finder: desk("cpsc"), desk, model: paidModel(who(req)), space: "list", turnMs: 25_000, turns: 2 }).run(picked);
  const items = out.filter((c) => c.verdict.answer === "pull" || c.verdict.answer === "check").map((c) => ({ ...show(c), answer: "check" as const })), failed = out.filter((c) => c.verdict.answer === "person").length;
  return yes({ read: listings.length, looked: picked.length - failed, notLooked: alike.length - picked.length + failed, items });
}

/** A made-up export to try, in Shopify's column names. */
export function GET() {
  const cell = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  const csv = [["Handle", "Title", "Body (HTML)", "Vendor", "Type", "Variant SKU", "Variant Price", "Variant Barcode"], ...sampleProducts().map((p) => [p.handle, p.title, p.body_html, p.vendor, "", p.variants[0].sku, p.variants[0].price, ""])].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="made-up-shop.csv"' } });
}
