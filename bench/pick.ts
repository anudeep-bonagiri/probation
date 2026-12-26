// Picks recalls for a test by a hash of their number, so nobody chooses them. Usage: node bench/pick.ts <build|held> <out.json> [numbers already used.json]
// Nothing from December 2026 on, because those were read while the page was being made.
// build: recalls that may be looked at while building. held: the quarter that was kept away from it (hash starts with c, d, e or f).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { recallBook } from "../agent/book.ts";
import type { Recall } from "../agent/types.ts";

const [part, out, usedFile] = process.argv.slice(2), used = new Set<string>(usedFile ? JSON.parse(readFileSync(usedFile, "utf8")) : []), sha = (s: string) => createHash("sha256").update(s).digest("hex"), group = (r: Recall) => (r.source === "fda" ? `fda:${r.event}` : `nhtsa:${r.id}`), held = (r: Recall) => /^[c-f]/.test(sha(group(r)));
const all = [...recallBook("nhtsa").recalls, ...recallBook("fda").recalls].filter((r) => held(r) === (part === "held") && !used.has(group(r))).map((r) => ({ r, key: sha(`pick:${group(r)}:${r.id}`) })).sort((a, b) => a.key.localeCompare(b.key));
/** How many of each kind to hand to the writer, about twice what is used, because some are things no shop sells. The years a shop may still meet them. */
const WANT: [Recall["kind"], number, string][] = [["seat", 22, "2007"], ["tire", 14, "2008"], ["equipment", 28, "2008"], ["food", 24, "2021"], ["drug", 18, "2021"]];
// The second test had few recent car seats left, so it goes back further.
if (used.size) WANT[0] = ["seat", 14, "1996"], WANT[1][1] = 16, WANT[2][1] = 32, WANT[4][1] = 20;
const words = (r: Recall) => new Set(`${r.title} ${r.name}`.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
const near = (r: Recall) => { const mine = words(r); return (["cpsc", "nhtsa", "fda"] as const).flatMap((s) => recallBook(s).recalls).filter((x) => group(x) !== group(r)).map((x) => ({ x, n: [...words(x)].filter((w) => mine.has(w)).length })).sort((a, b) => b.n - a.n || b.x.date.localeCompare(a.x.date)).slice(0, 5).map(({ x }) => ({ id: x.id, date: x.date, title: x.title.slice(0, 170), notice: x.text.slice(0, 160) })); };
const seen = new Set<string>(), picked = WANT.flatMap(([kind, many, since]) => all.filter(({ r }) => r.kind === kind && r.date >= since && r.date < "2026-12-01" && !seen.has(group(r)) && !!seen.add(group(r))).slice(0, many));
writeFileSync(out, JSON.stringify(picked.map(({ r, key }) => ({
  id: r.id, kind: r.kind, date: r.date, title: r.title, notice: r.text.slice(0, 1400), ...(r.made?.length ? { dates_of_manufacture_in_the_feed: r.made.slice(0, 12) } : {}),
  // Two listings for each: one of the recalled thing, one of something that is not recalled. The hash says which form each takes.
  recalled: parseInt(key[20], 16) % 2 ? "full" : "silent", clean: parseInt(key[21], 16) % 2 ? "outside" : "other", recalls_like_it: near(r),
})), null, 1));
console.log(picked.length, "recalls written to", out);
