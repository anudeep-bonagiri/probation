// Reader, part two: turns a shop's public product list (Shopify's /products.json) into listings.
import { Blocked, getPublic, shopHost } from "./net.ts";
import { findCodes } from "./recalls.ts";
import type { Listing } from "./types.ts";

export const MOST = 250;

const text = (html: unknown): string => String(html ?? "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const str = (x: unknown, most: number): string => text(typeof x === "string" || typeof x === "number" ? x : "").slice(0, most);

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
  if (!Array.isArray(products)) throw new Blocked("That address does not share a product list.");
  const seen = new Set<string>();
  return products.slice(0, MOST).map(toListing).filter((l): l is Listing => !!l && !seen.has(l.id) && !!seen.add(l.id));
}

/** Does robots.txt ask us to stay out of the product list? Only the rules for everyone and for this bot are read. */
export function mayRead(robots: string, path = "/products.json"): boolean {
  let mine = false, named = false, last = ""; const rules = { all: [] as [boolean, string][], us: [] as [boolean, string][] }; let us = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === "user-agent") { if (last !== "user-agent") { mine = false; us = false; } if (value === "*") mine = true; if (/stillforsale/i.test(value)) { us = true; named = true; } }
    else if (value) { if (us) rules.us.push([key === "allow", value]); if (mine) rules.all.push([key === "allow", value]); }
    last = key;
  }
  let best: [number, boolean] = [-1, true];
  for (const [allow, rule] of named ? rules.us : rules.all) {
    const re = new RegExp("^" + rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(path) && (rule.length > best[0] || (rule.length === best[0] && allow))) best = [rule.length, allow];
  }
  return best[1];
}

/** Reads a real shop: robots.txt first, then one product list, one request at a time. */
export async function readShop(typed: string, get = getPublic): Promise<Listing[]> {
  const host = shopHost(typed), robots = await get(host, "/robots.txt", { maxBytes: 500_000, timeoutMs: 5000 });
  if (robots.status === 401 || robots.status === 403 || robots.status === 429) throw new Blocked("That shop does not want to be read, so we stopped.");
  if (robots.status === 200 && !mayRead(robots.body)) throw new Blocked("That shop's robots.txt asks us not to read its list, so we stopped.");
  const got = await get(host, `/products.json?limit=${MOST}`);
  if (got.status === 401 || got.status === 403 || got.status === 429) throw new Blocked("That shop does not want to be read, so we stopped.");
  let list: any; try { list = JSON.parse(got.body); } catch { throw new Blocked("That address does not share a product list. It works with Shopify shops."); }
  return toListings(list?.products);
}
