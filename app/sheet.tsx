"use client";
import { useEffect, useRef, type ReactNode } from "react";
import type { Book } from "./board.tsx";
import type { Shown } from "./shown.ts";
import { date } from "./when.ts";

const SAY = { pull: "Pull it", check: "Check the label", none: "No match", person: "Ask a person" };
const NAME: Record<string, string> = { brand: "the brand", name: "the product name", code: "the model number", look: "the look" };
const STEP: Record<string, string> = { found: "Finder", examined: "Examiner", doubted: "Doubter", decided: "Gate" };

export function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const x = d.current; if (x && !x.open) x.showModal(); return () => x?.close(); }, []);
  useEffect(() => { d.current?.scrollTo(0, 0); }, [label]);
  return <dialog ref={d} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === d.current) onClose(); }}><div className="paper"><button className="x" onClick={onClose} aria-label="Close">×</button>{children}</div></dialog>;
}

/** The gate's rule in the words of someone standing in the shop. */
const plainly = (x: Shown) => { const rule = x.rule;
  return x.limit && !/different/.test(rule) ? "It looks the same, but only some of these were recalled."
  : rule.startsWith("The doubter could not") ? "It looks the same, but the listing does not say which version it is."
  : /^The doubter found a different (size|color)/.test(rule) ? `It looks the same, but the ${/size|color/.exec(rule)![0]} is not one the recall names.`
  : rule.startsWith("The doubter called it") ? "One model says it is a different product and could not prove it, so it is not cleared."
  : rule.startsWith("The examiner passed") ? "The first model passed it over, but the same names are on both sides, so it is not cleared."
  : rule.startsWith("The recall covers only some") ? "It looks the same, but only some of these were recalled."
  : rule.startsWith("Only one matching") ? "One thing matches, and pulling an item takes two."
  : rule.startsWith("No matching fact") ? "It looks the same, but nothing could be matched word for word."
  : rule.startsWith("The second look") ? "It looks the same, but the second look did not finish." : rule; };
/** Drops a quote mark that has lost its partner. */
const bare = (s: string) => { const t = s.trim(); return (t.match(/["\u201c\u201d]/g)?.length ?? 0) === 2 && /^["\u201c].*["\u201d]$/.test(t) ? t.slice(1, -1) : t; };
const first = (s: string) => /^.{20,220}?[.!?](?=\s|$)/.exec(s)?.[0] ?? s;

/** Marks the quoted words inside a text. The quotes were found by code, so they are really there. */
function Marked({ text, quotes }: { text: string; quotes: string[] }) {
  const spans: [number, number][] = [];
  for (const q of quotes) {
    const parts = q.match(/[\p{L}\p{N}]+/gu); if (!parts) continue;
    const m = new RegExp(parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^\\p{L}\\p{N}]+"), "iu").exec(text);
    if (m && !spans.some(([a, b]) => m.index < b && m.index + m[0].length > a)) spans.push([m.index, m.index + m[0].length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = []; let at = 0;
  for (const [a, b] of spans) { out.push(text.slice(at, a), <mark key={a}>{text.slice(a, b)}</mark>); at = b; }
  return <>{out}{text.slice(at)}</>;
}

/** The part of a long notice that holds the quotes, cut at sentence ends. */
function excerpt(text: string, quotes: string[]): string {
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z"\u201c])/), low = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
  const hit = sentences.filter((s) => quotes.some((q) => low(s).includes(low(q).trim())));
  const out = (hit.length ? hit : sentences.slice(0, 2)).slice(0, 3).join(" ");
  return out.length > 420 ? `${out.slice(0, 420).replace(/\s\S*$/, "")} ...` : out;
}

export function Sheet({ item: x, book, onClose, next, sample, from = "The listing" }: { item: Shown; book: Book; onClose: () => void; next?: () => void; sample?: boolean; from?: string }) {
  const r = x.recall, strong = x.facts.filter((f) => f.kind !== "look"), quotes = [...x.facts.map((f) => f.recall_words), ...x.differences.map((d) => d.recall_words)], mine = [...x.facts, ...x.differences].map((f) => f.listing_words), flagged = x.answer === "pull" || x.answer === "check";
  const years = `${book.total.toLocaleString("en-US")} US recalls from ${book.from.slice(0, 4)} to ${date(book.to)}`;
  return (
    <Dialog label={`${SAY[x.answer]}: ${x.title}`} onClose={onClose}>
      <h2 className={x.answer}>{sample || !flagged ? SAY[x.answer] : "Looks like a recalled product. Check the label."}</h2>
      <p className="why">{
        x.answer === "pull" ? `${strong.length > 2 ? "Three" : "Two"} separate things match: ${list(strong.map((f) => NAME[f.kind]))}. The notice names no batch or date limit.`
        : x.answer === "check" ? plainly(x)
        : x.answer === "none" ? (r ? `The nearest recall is for a different ${/different (\w+)/.exec(x.rule)?.[1] ?? "product"}.` : "No recall names this product.")
        : x.rule}</p>
      {x.answer !== "pull" && x.limit && <p className="limit"><b>Recalled:</b> <q>{bare(x.limit)}</q></p>}
      {x.answer === "check" && x.lookFor && !x.limit?.includes(x.lookFor) && <p className="limit"><b>Look for:</b> <q>{bare(x.lookFor)}</q></p>}
      {flagged && r && <p className="limit"><b>What to do:</b> {x.answer === "pull" ? "Take it off sale." : "Keep it off sale until you have checked."} {r.remedy ? `The recall offers: ${r.remedy.toLowerCase()}. ` : ""}{r.advice && <>The notice says: <q>{first(r.advice)}</q></>}</p>}
      {x.dispute && <div className="argue"><h3>{x.dispute.between === "models" ? "The two models did not agree" : "Both models passed it over, and the code asked for proof"}</h3>
        <p><b>Examiner:</b> {x.dispute.examiner || "Named this recall."}</p><p><b>Doubter:</b> {x.dispute.doubter}</p>
        <p><b>What the rule did:</b> {x.answer === "none" ? "Cleared it, because the difference is quoted word for word in both texts." : "Kept it flagged, because no difference was proven with a quote."}</p></div>}
      {x.answer === "none" && <p className="fine">Checked against {years}. "No match" does not prove that it is safe.</p>}
      <div className="pair">
        <section data-sample><h3>{from}</h3>
          <p><Marked text={x.text ? `${x.title}. ${x.text}` : x.title} quotes={mine} /></p>
          {(x.price || x.listed) && <p className="fine">{[x.price, x.listed && `listed ${date(x.listed)}`].filter(Boolean).join(", ")}</p>}</section>
        {r && <section data-sample><h3>The US recall, {date(r.date)}</h3>
          {r.photo && flagged && <img key={r.photo} src={r.photo} alt={r.photoCaption || r.name} loading="lazy" onError={(e) => { e.currentTarget.remove(); }} />}
          <p><b><Marked text={r.headline} quotes={quotes} /></b></p>
          <p><Marked text={excerpt(r.text, quotes)} quotes={quotes} /></p>
          {r.hazard && flagged && <p>{first(r.hazard)}</p>}
          <p className="fine"><a href={r.url} target="_blank" rel="noopener noreferrer">Read it at cpsc.gov</a>{r.photo && flagged && " Photo: CPSC"}</p></section>}
      </div>
      <details key={x.id}><summary>What the agent did</summary><ul>{x.steps.map((s) => <li key={s.step}><b>{STEP[s.step]}</b> {s.note}{s.reused ? "" : s.ms > 50 ? `, ${(s.ms / 1000).toFixed(1)} s` : ""}{s.turn > 1 ? `, on try ${s.turn}` : ""}{(s.looked ?? []).map((k, i) => <span key={i}>, {k.tool === "search_recalls" ? `chose to search again for "${k.asked}"` : `chose to open recall ${k.asked}`}</span>)}</li>)}
        {x.answer === "pull" && sample && <li><b>Shop</b> The listing was taken down, and the shop was read again after the run.</li>}</ul></details>
      {next && <button className="go" onClick={next}>Next one</button>}
    </Dialog>
  );
}
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
