// Checks the product export a shop owner drops in. The answer goes to that visitor only and never says more than "looks like, check the label".
import { allowance, LIMITS } from "../../../agent/limits.ts";
import { claude } from "../../../agent/model.ts";
import { Runner, type Checked } from "../../../agent/runner.ts";
import { recallBook } from "../../../agent/book.ts";
import { sampleProducts } from "../../../agent/sample.ts";
import { BadList, readList } from "../../../agent/shop.ts";
import { MemoryStore } from "../../../agent/store.ts";
import { limits, liveStore, no, sameSite, show, smallJson, who } from "../../server.ts";
export const runtime = "nodejs"; export const maxDuration = 60; export const dynamic = "force-dynamic";
const MOST_ITEMS = 12, MOST_CALLS = 24;

export async function POST(req: Request) {
  if (!sameSite(req)) return no("Open the page to check a list.", 403);
  const body = await smallJson(req, 2_400_000); if (typeof body?.file !== "string") return no("Choose a file under 2 MB.");
  let listings; try { listings = readList(body.file); } catch (e) { return no(e instanceof BadList ? e.message : "That file could not be read."); }
  if (!listings.length) return no("No products were found in that file.");
  const store = await liveStore()?.catch(() => undefined); if (!store) return no("Live checks are off right now.", 503);
  // Plain search looks at everything. The paid part looks only at the listings most like a recall.
  const { finder } = recallBook(), alike = listings.map((x) => ({ x, top: finder.find(x, 1)[0]?.score ?? 0 })).filter((y) => y.top > 0).sort((a, b) => b.top - a.top), picked = alike.slice(0, MOST_ITEMS).map((y) => y.x);
  const l = limits(store);
  if (picked.length) {
    if (!(await l.visitor(who(req), "list", LIMITS.listsPerVisitor))) return no(`That is ${LIMITS.listsPerVisitor} lists today, the most for one visitor. Come back tomorrow.`, 429);
    if (!(await l.book(MOST_CALLS))) return no("Today's live checks are used up. Come back tomorrow.", 429);
  }
  // Kept in memory for this one answer. Nothing from the file is saved.
  const out: Checked[] = await new Runner({ store: new MemoryStore(), finder, model: claude(20_000), space: "list", mayAsk: allowance(MOST_CALLS), turnMs: 25_000, turns: 2 }).run(picked);
  const items = out.filter((c) => c.verdict.answer === "pull" || c.verdict.answer === "check").map((c) => ({ ...show(c), answer: "check" as const })), failed = out.filter((c) => c.verdict.answer === "person").length;
  return Response.json({ read: listings.length, looked: picked.length - failed, notLooked: alike.length - picked.length + failed, items }, { headers: { "cache-control": "no-store" } });
}

/** A made-up export to try, in Shopify's column names. */
export function GET() {
  const cell = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  const csv = [["Handle", "Title", "Body (HTML)", "Vendor", "Type", "Variant SKU", "Variant Price", "Variant Barcode"], ...sampleProducts().map((p) => [p.handle, p.title, p.body_html, p.vendor, "", p.variants[0].sku, p.variants[0].price, ""])].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="made-up-shop.csv"' } });
}
