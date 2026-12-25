// Made-up recalls, made-up items and a stand-in model, for tests only.
import { appendFileSync } from "node:fs";
import type { Ask, Model } from "../agent/model.ts";
import { parseRecall } from "../agent/recalls.ts";
import { hash } from "../agent/store.ts";
import type { Listing } from "../agent/types.ts";

const NAMES = ["Skyperch", "Emberline", "Tumblewick", "Glowmere", "Rockabye", "Hollowell", "Brindlecap", "Quillmoor", "Fernhatch", "Saddlebrook", "Wexcombe", "Larkspire", "Otterby", "Plumridge", "Marrowby", "Thistledown", "Cobblewick", "Nettlefold", "Dovestone", "Inkwell"];
export const recalls = NAMES.map((n, i) => parseRecall({ RecallNumber: `99${100 + i}`, RecallDate: "2026-01-01T00:00:00", Title: `Pellwick Recalls ${n} Chairs`, Products: [{ Name: `Pellwick ${n} Chairs` }], Description: `This recall involves the Pellwick ${n} chair, model PW-${4400 + i}. The number is on a label under the seat.` }));
export const items: Listing[] = NAMES.map((n, i) => ({ id: `item-${i}`, title: `${n} chair`, brand: "Pellwick", text: `Model PW-${4400 + i}, good condition.`, codes: [] }));

export const fakeModel = (log?: string, ms = 0): Model => (async (a: Ask) => {
  if (log) appendFileSync(log, `${a.role} ${hash(a)}\n`);
  if (ms) await new Promise((r) => setTimeout(r, ms));
  const input = a.input as any, name = input.listing.title.split(" ")[0], recall = (input.notices ?? []).find((n: any) => n.product.includes(name))?.id ?? "";
  const data = a.role === "examiner"
    ? { recall, why: "It names the same chair.", facts: [{ kind: "brand", listing_words: "Pellwick", recall_words: "Pellwick" }, { kind: "name", listing_words: name, recall_words: name }], covers: "every_unit", look_for: "label under the seat" }
    : { same_product: "yes", why: "I found no difference.", differences: [], look_for: "" };
  return { data, model: "stand-in", ms, tokensIn: 0, tokensOut: 0, usd: 0 };
}) as Model;
