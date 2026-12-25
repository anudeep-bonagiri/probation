"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Other } from "./other.tsx";
import { checkShop, keep, load, Off, start, stillForSale, type Kept } from "./run.ts";
import { Sheet } from "./sheet.tsx";
import type { Shown } from "./shown.ts";

interface Tag { id: string; title: string; price: string }
interface Hero { title: string; price: string; listed: string; recalled: string; photo: string; alt: string }
interface End { took: number; still: number; left: number; saved?: string }
export interface Book { total: number; from: string; to: string }
type Phase = "hero" | "running" | "stopped" | "done";

export const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ORDER = { pull: 0, check: 1, person: 2, none: 3 };

export function Board({ listings, book, live, hero }: { listings: Tag[]; book: Book; live: boolean; hero: Hero }) {
  const [phase, setPhase] = useState<Phase>("hero"), [items, setItems] = useState<Record<string, Shown>>({}), [busy, setBusy] = useState<Record<string, boolean>>({});
  const [end, setEnd] = useState<End>(), [open, setOpen] = useState<string>(), [other, setOther] = useState(false), [had, setHad] = useState(0), [cut, setCut] = useState(false);
  const kept = useRef<Kept | undefined>(undefined), stop = useRef(false), running = useRef(false);

  // A run that was cut off, by a closed tab or a crash, is shown as far as it got and goes on from there.
  useEffect(() => { const k = load(); if (k && !k.over) { kept.current = k; setItems(k.done); setCut(true); setPhase("stopped"); } }, []);

  const run = useCallback(async (fresh: boolean) => {
    if (running.current) return; running.current = true; stop.current = false;
    if (fresh || !kept.current) { kept.current = start(); setItems({}); }
    const k = kept.current; if (live) keep(k); setHad(Object.keys(k.done).length); setBusy({}); setEnd(undefined); setCut(false); setPhase("running");
    const playSaved = async () => {
      const s = await (await fetch("/api/saved")).json() as { ran: string; items: Shown[] }; setItems({}); setHad(0);
      for (const x of s.items) { setBusy((b) => ({ ...b, [x.id]: true })); await wait(140); setItems((i) => ({ ...i, [x.id]: x })); }
      const took = s.items.filter((x) => x.answer === "pull").length;
      setEnd({ took, still: 0, left: listings.length - took, saved: new Date(s.ran).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) }); setPhase("done");
    };
    try {
      if (!live) return await playSaved();
      const all = await checkShop(listings.map((l) => l.id), k, { busy: (id) => setBusy((b) => ({ ...b, [id]: true })), item: (x) => setItems((i) => ({ ...i, [x.id]: x })), stopped: () => stop.current });
      if (!all) return setPhase("stopped");
      const pulled = Object.values(k.done).filter((x) => x.answer === "pull").map((x) => x.id), after = await stillForSale(k, pulled);
      k.over = true; keep(k); setEnd({ took: pulled.length, ...after }); setPhase("done");
    } catch (e) {
      stop.current = true;
      if (e instanceof Off) { k.over = true; keep(k); await playSaved(); } else { setCut(true); setPhase("stopped"); }
    } finally { running.current = false; }
  }, [listings, live]);

  const done = Object.keys(items).length, all = useMemo(() => listings.map((l) => items[l.id]).filter(Boolean), [items, listings]);
  const pull = all.filter((x) => x.answer === "pull").length, check = all.filter((x) => x.answer === "check" || x.answer === "person").length, argued = all.filter((x) => x.dispute).length;
  // What there is to read: what was flagged, then what was cleared only after an argument.
  const read = all.filter((x) => x.answer !== "none" || x.dispute).sort((a, b) => ORDER[a.answer] - ORDER[b.answer]), at = read.findIndex((x) => x.id === open);

  return (
    <main className={phase === "hero" ? "wall first" : "wall"}>
      <header><strong>Still For Sale</strong><nav><Link href="/how">How it works</Link></nav></header>

      {phase === "hero" ? <>
        <h1>Find the recalled products your shop is still selling</h1>
        <figure className="hero" data-sample>
          <span className="hook l" /><span className="hook r" />
          <img src={hero.photo} alt={hero.alt} width={612} height={750} onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
          <figcaption>
            <span className="tag big"><i /><b>{hero.title}</b><em>{hero.price}</em><small>Listed {date(hero.listed)}</small></span>
            <span className="slip">US recall<br />{date(hero.recalled)}</span>
          </figcaption>
        </figure>
        <div className="bar"><p>An agent checks every listing against {book.total.toLocaleString("en-US")} US recalls.</p><button className="go" onClick={() => run(true)}>Check the sample shop</button></div>
      </> : <>
        <h1 className="small" aria-live="polite">{
          phase === "running" ? `Checked ${done} of ${listings.length}`
          : phase === "stopped" ? `${cut ? "Cut off" : "Stopped"} at ${done} of ${listings.length}`
          : `${pull} to pull, ${check} to check`}</h1>
        <p className="note">{
          phase === "running" ? (had ? `${had} were already saved, so they are not asked again.` : "Every finished item is saved in this browser.")
          : phase === "stopped" ? "What was finished is saved in this browser."
          : <>{end?.saved ? `A saved run from ${end.saved}.` : end?.still ? `${end.still} could not be taken down.` : `The agent took ${end?.took} down and read the shop again: ${end?.left} listings left.`}{argued > 0 && ` It argued with itself over ${argued}.`}</>}</p>
        <ol className="rail" data-sample>
          {listings.map((l) => { const x = items[l.id], state = x ? x.answer : busy[l.id] && phase === "running" ? "busy" : "wait"; return (
            <li key={l.id} className={state}>
              <span className="hook" />
              <button className="tag" disabled={!x} onClick={() => setOpen(l.id)} aria-label={x ? `${l.title}: ${x.answer === "pull" ? "pull it" : x.answer === "check" ? "check the label" : x.answer === "person" ? "a person should look" : "no match"}` : l.title}>
                <i /><b>{l.title}</b><em>{l.price}</em>
                {(state === "check" || state === "person") && <span className="tape">{state === "check" ? "Check label" : "Ask a person"}</span>}
              </button>
              {state === "pull" && <button className="slip" onClick={() => setOpen(l.id)}><b>Pulled</b>{l.title}</button>}
            </li>); })}
        </ol>
        <div className="bar">
          {phase === "running" && <button className="quiet" onClick={() => { stop.current = true; }}>Stop it halfway</button>}
          {phase === "stopped" && <button className="go" onClick={() => run(false)}>Pick it up again</button>}
          {phase === "done" && <>{read[0] && <button className="go" onClick={() => setOpen(read[0].id)}>See why</button>}{live && <button className="quiet" onClick={() => setOther(true)}>Check your own item</button>}</>}
        </div>
      </>}

      {open && items[open] && <Sheet item={items[open]} book={book} onClose={() => setOpen(undefined)} next={at >= 0 && at < read.length - 1 ? () => setOpen(read[at + 1].id) : undefined} sample />}
      {other && <Other book={book} onClose={() => setOther(false)} />}
    </main>
  );
}
