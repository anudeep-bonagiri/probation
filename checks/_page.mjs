// Shared by the page checks: the browser, the address and the one-line report.
import { createRequire } from "node:module";
export const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
export const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
export const report = (name, fails, saw) => { console.log(fails.length ? `FAIL ${name}: ${fails.join("; ")}` : `ok ${name}: ${saw}`); process.exit(fails.length ? 1 : 0); };
export const text = async (p, sel) => ((await p.locator(sel).first().textContent({ timeout: 3000 }).catch(() => "")) || "").trim();
