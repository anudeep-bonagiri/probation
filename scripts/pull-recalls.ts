// Pull every recall since 2023 from the CPSC feed into data/recalls.json. Usage: node scripts/pull-recalls.ts [since]
import { writeFileSync } from "node:fs";
import { pullRecalls } from "../agent/recalls.ts";

const since = process.argv[2] ?? "2023-01-01";
const { recalls } = await pullRecalls(since);
writeFileSync("data/recalls.json", JSON.stringify({ pulled: new Date().toISOString(), since, recalls }));
const n = (f: (r: (typeof recalls)[number]) => unknown) => recalls.filter(f).length;
console.log(`${recalls.length} recalls. With a barcode: ${n((r) => r.upcs.length)}. With a code to look for: ${n((r) => r.codes.length)}. Some units only: ${n((r) => r.someUnitsOnly)}. With sold dates: ${n((r) => r.sold)}.`);
