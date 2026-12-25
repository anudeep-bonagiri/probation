// Reader, part two: turns a shop's own product list into listings.
import { findCodes } from "./recalls.ts";
import type { Listing } from "./types.ts";

export const MOST = 250;
/** Said to the person as it is. */
export class BadList extends Error {}

/** Takes the markup out in one pass from left to right, so the work grows with the length and nothing worse. */
function noTags(s: string): string {
  const low = s.toLowerCase(); let out = "", at = 0;
  for (;;) {
    const open = s.indexOf("<", at); if (open < 0) return out + s.slice(at);
    out += s.slice(at, open) + " ";
    const close = s.indexOf(">", open); if (close < 0) return out + s.slice(open).replaceAll("<", " ");
    const block = /^<(script|style)\b/.exec(low.slice(open, open + 8))?.[1], end = block ? low.indexOf(`</${block}`, close) : -1;
    if (block && end < 0) return out;
    at = block ? Math.max(s.indexOf(">", end), end) + 1 : close + 1;
  }
}
const text = (html: string): string => noTags(html).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
/** The field is cut before anything is cleaned. Markup can take more room than words, so it gets four times the length. */
const str = (x: unknown, most: number): string => text((typeof x === "string" || typeof x === "number" ? String(x) : "").slice(0, most * 4)).slice(0, most);

/** One Shopify product as a listing. Missing or odd fields become empty strings, never a crash. */
export function toListing(p: any): Listing | undefined {
  if (!p || typeof p !== "object") return undefined;
  const title = str(p.title, 300); if (!title) return undefined;
  const variants = Array.isArray(p.variants) ? p.variants.slice(0, 100) : [], options = Array.isArray(p.options) ? p.options : [];
  const choices = options.flatMap((o: any) => (Array.isArray(o?.values) ? o.values.map((v: unknown) => str(v, 60)) : [])).filter((v: string) => v && v !== "Default Title").slice(0, 30);
  const body = str(p.body_html, 4000);
  const skus = variants.flatMap((v: any) => [str(v?.sku, 60), str(v?.barcode, 20)]).filter(Boolean);
  const src = p.images?.[0]?.src ?? p.image?.src;
  return {
    id: str(p.id, 60) || str(p.handle, 60) || title.slice(0, 60),
    title, brand: str(p.vendor, 100),
    text: [body, choices.length ? `Options: ${choices.join(", ")}` : "", str(p.product_type, 80)].filter(Boolean).join(". "),
    codes: [...new Set<string>([...skus, ...findCodes(`${title} ${body}`)])].slice(0, 20),
    price: variants[0]?.price ? `$${str(variants[0].price, 12)}` : undefined,
    listed: str(p.published_at ?? p.created_at, 10) || undefined,
    photo: typeof src === "string" && src.startsWith("https://") ? src : undefined,
  };
}

export function toListings(products: unknown): Listing[] {
  if (!Array.isArray(products)) throw new BadList("That file has no list of products in it.");
  const seen = new Set<string>();
  return products.slice(0, MOST).map(toListing).filter((l): l is Listing => !!l && !seen.has(l.id) && !!seen.add(l.id));
}

/** Spreadsheet rows, with quoted commas, quotes and line breaks. */
export function rows(csv: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cell = "", inside = false;
  const s = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inside) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else inside = false; } else cell += c; }
    else if (c === '"' && cell === "") inside = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x)) out.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x)) out.push(row);
  return out;
}

/** The column names of Shopify's product export, the older and the newer one, and the plain names people use. */
const COLUMN: Record<string, string[]> = {
  handle: ["handle", "url handle", "id"], title: ["title", "name", "product name"], body: ["body (html)", "description", "body"], vendor: ["vendor", "brand"], type: ["type", "product type"],
  sku: ["variant sku", "sku", "model", "model number"], barcode: ["variant barcode", "barcode", "upc"], price: ["variant price", "price"], option: ["option1 value"],
};

/** Reads the file a shop owner exports from their own shop: Shopify's product CSV, any CSV with a title column, or a products.json. */
export function readList(file: string): Listing[] {
  const t = file.trim(); if (!t) throw new BadList("That file is empty.");
  if (t[0] === "{" || t[0] === "[") {
    let j: any; try { j = JSON.parse(t); } catch { throw new BadList("That file could not be read."); }
    return toListings(Array.isArray(j) ? j : j.products);
  }
  const [head = [], ...body] = rows(t), names = head.map((h) => h.trim().toLowerCase());
  const at = Object.fromEntries(Object.entries(COLUMN).map(([k, all]) => [k, names.findIndex((n) => all.includes(n))]));
  if (at.title < 0) throw new BadList("That file has no title column. Use the product export from your shop.");
  const products = new Map<string, any>(); let last = "";
  for (const [i, r] of body.entries()) {
    const get = (k: string) => (at[k] >= 0 ? (r[at[k]] ?? "").trim() : "");
    const key = get("handle") || (get("title") ? `row-${i}` : last); if (!key) continue; last = key;
    // One product can fill several rows, one for each size or color. Only the first carries the title.
    const p = products.get(key) ?? products.set(key, { id: key, title: "", vendor: "", body_html: "", product_type: "", variants: [], options: [{ values: [] }] }).get(key);
    p.title ||= get("title"); p.vendor ||= get("vendor"); p.body_html ||= get("body"); p.product_type ||= get("type");
    p.variants.push({ sku: get("sku"), barcode: get("barcode").replace(/^'/, ""), price: get("price") }); if (get("option")) p.options[0].values.push(get("option"));
  }
  return toListings([...products.values()]);
}
