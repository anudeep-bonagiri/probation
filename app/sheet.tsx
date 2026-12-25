"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { date } from "./board.tsx";
import type { Shown } from "./shown.ts";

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
const plainly = (rule: string) => rule.startsWith("The doubter could not") ? "It looks the same, but the listing does not say which version it is."
  : /^The doubter found a different (size|color)/.test(rule) ? `It looks the same, but the ${/size|color/.exec(rule)![0]} is not one the recall names.`
  : rule.startsWith("The recall covers only some") ? "It looks the same, but only some of these were recalled."
  : rule.startsWith("Only one matching") ? "One thing matches, and pulling an item takes two."
  : rule.startsWith("The second look") ? "It looks the same, but the second look did not finish." : rule;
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

export function Sheet({ item: x, onClose, next, sample, visit, from = "The listing" }: { item: Shown; onClose: () => void; next?: () => void; sample?: boolean; visit?: string; from?: string }) {
  const r = x.recall, strong = x.facts.filter((f) => f.kind !== "look"), quotes = x.facts.map((f) => f.recall_words), mine = x.facts.map((f) => f.listing_words);
  const clash = x.differences[0], listing = `${x.title}. ${x.text}`;
  return (
    <Dialog label={`${SAY[x.answer]}: ${x.title}`} onClose={onClose}>
      <h2 className={x.answer}>{sample || x.answer === "none" ? SAY[x.answer] : "Looks like a recalled product. Check the label."}</h2>
      {x.answer !== "none" && x.answer !== "person" && <p className="why">{
        x.answer === "pull" ? `${strong.length === 3 ? "Three" : "Two"} separate things match: ${list(strong.map((f) => NAME[f.kind]))}. The recall names no batch or date limits.`
        : <>{plainly(x.rule)}{x.lookFor && <> Look for: <q>{bare(x.lookFor)}</q></>}</>}</p>}
      {(x.answer === "none" || x.answer === "person") && <p className="why">{x.rule}{clash && <> The listing says <q>{clash.listing_words}</q>, the recall says <q>{clash.recall_words}</q>.</>}</p>}
      <div className="pair">
        <section data-sample><h3>{from}</h3>
          <p><Marked text={listing} quotes={[...mine, ...(clash ? [clash.listing_words] : [])]} /></p>
          {(x.price || x.listed) && <p className="fine">{[x.price, x.listed && `listed ${date(x.listed)}`].filter(Boolean).join(", ")}</p>}</section>
        {r && <section data-sample><h3>The US recall, {date(r.date)}</h3>
          {r.photo && x.answer !== "none" && <img key={r.photo} src={r.photo} alt={r.photoCaption || r.name} loading="lazy" onError={(e) => { e.currentTarget.remove(); }} />}
          <p><b><Marked text={r.name} quotes={quotes} /></b></p>
          <p><Marked text={excerpt(r.text, quotes)} quotes={quotes} /></p>
          {r.hazard && x.answer !== "none" && <p>{first(r.hazard)}</p>}
          <p className="fine"><a href={r.url} target="_blank" rel="noopener noreferrer">Read it at cpsc.gov</a>{r.photo && x.answer !== "none" && " Photo: CPSC"}</p></section>}
      </div>
      <details key={x.id}><summary>What the agent did</summary><ul>{x.steps.map((s) => <li key={s.step}><b>{STEP[s.step]}</b> {s.note}{s.reused ? "" : s.ms > 50 ? `, ${(s.ms / 1000).toFixed(1)} s` : ""}{s.turn > 1 ? `, on try ${s.turn}` : ""}</li>)}
        {x.answer === "pull" && sample && <li><b>Runner</b> took it down, then read the shop again{visit && <>: <a href={`/api/shop?visit=${visit}`} target="_blank" rel="noopener noreferrer">the shop's list now</a></>}</li>}</ul></details>
      {next && <button className="go" onClick={next}>Next one</button>}
    </Dialog>
  );
}
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
