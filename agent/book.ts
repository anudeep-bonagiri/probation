// The recall book: every recall on file, ready to search. Loaded once.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Finder } from "./finder.ts";
import type { Recall } from "./types.ts";

export interface Book { recalls: Recall[]; finder: Finder; pulled: string; from: string; to: string }
let kept: Book | undefined;
export function recallBook(): Book {
  if (!kept) {
    const { recalls, pulled, from, to } = JSON.parse(gunzipSync(readFileSync(join(process.cwd(), "data", "recalls.json.gz"))).toString("utf8")) as Omit<Book, "finder">;
    kept = { recalls, pulled, from, to, finder: new Finder(recalls) };
  }
  return kept;
}
