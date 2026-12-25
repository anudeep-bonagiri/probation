"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Other } from "./other.tsx";
import { Sheet } from "./sheet.tsx";
import type { Shown } from "./shown.ts";

interface Tag { id: string; title: string; price: string }
interface Hero { title: string; price: string; listed: string; recalled: string; photo: string; alt: string }
type Phase = "hero" | "running" | "stopped" | "done";
interface End { tookDown: number; stillThere: number; calls: number; seconds: number; saved?: string }

export const date = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const KEY = "still-for-sale";
const load = (): { visit?: string; state?: "running" | "done" } => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
const keep = (x: object) => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* private window: the run still works, it just cannot be picked up after a reload */ } };
const newVisit = () => [...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, "0")).join("");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Board({ listings, recalls, live, hero }: { listings: Tag[]; recalls: number; live: boolean; hero: Hero }) {
  const [phase, setPhase] = useState<Phase>("hero"), [items, setItems] = useState<Record<string, Shown>>({}), [busy, setBusy] = useState<Record<string, boolean>>({});
  const [end, setEnd] = useState<End>(), [open, setOpen] = useState<string>(), [other, setOther] = useState(false), [had, setHad] = useState(0), [trouble, setTrouble] = useState("");
  const visit = useRef(""), leg = useRef(1), stopping = useRef(false), running = useRef(false);

  // A run that was cut off, by a closed tab or a crash, is offered again instead of started over.
  useEffect(() => { const s = load(); if (s.visit && s.state === "running") { visit.current = s.visit; setPhase("stopped"); } }, []);

  const run = useCallback(async (fresh: boolean, again = 0) => {
    if (running.current) return; running.current = true; stopping.current = false; let retry = false;
    if (fresh || !visit.current) visit.current = newVisit();
    keep({ visit: visit.current, state: "running" });
    setPhase("running"); setEnd(undefined); setTrouble(""); setHad(0); setBusy({}); if (fresh) setItems({});
    let finished = false, already = 0;
    try {
      const res = await fetch("/api/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ visit: visit.current }) });
      if (!res.ok || !res.body) throw new Error();
      if (!res.headers.get("content-type")?.includes("ndjson")) {
        const s = await res.json(); if (s.t !== "saved") throw new Error();
        setItems({});
        for (const x of s.items as Shown[]) { setBusy((b) => ({ ...b, [x.id]: true })); await wait(140); setItems((i) => ({ ...i, [x.id]: x })); }
        setEnd({ tookDown: s.items.filter((x: Shown) => x.answer === "pull").length, stillThere: 0, calls: 0, seconds: s.seconds, saved: new Date(s.ran).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) }); finished = true; keep({}); setPhase("done"); return;
      }
      const read = res.body.getReader(), dec = new TextDecoder(); let rest = "";
      for (;;) {
        const { done, value } = await read.read(); if (done) break;
        rest += dec.decode(value, { stream: true }); const rows = rest.split("\n"); rest = rows.pop()!;
        for (const row of rows.filter(Boolean)) {
          const e = JSON.parse(row);
          if (e.t === "start") leg.current = e.leg;
          else if (e.t === "step") setBusy((b) => (b[e.id] ? b : { ...b, [e.id]: true }));
          else if (e.t === "item") { const x = e.item as Shown; if (x.steps.some((s) => s.step === "examined" && s.reused)) setHad(++already); setItems((i) => ({ ...i, [x.id]: x })); }
          else if (e.t === "stopped") { finished = true; setPhase("stopped"); }
          else if (e.t === "end") { finished = true; keep({ visit: visit.current, state: "done" }); setEnd({ tookDown: e.tookDown.length, stillThere: e.stillThere, calls: e.calls, seconds: e.seconds }); setPhase("done"); }
        }
      }
      if (!finished) throw new Error();
    } catch {
      // A dropped connection is picked up again by itself, twice at most. After that the button does it.
      if (!finished) { retry = again < 2; if (!retry) { setTrouble("The check was cut off."); setPhase("stopped"); } }
    } finally { running.current = false; }
    if (retry) { await wait(1500); await run(false, again + 1); }
  }, []);
  const stop = () => { if (stopping.current) return; stopping.current = true; setTrouble(""); fetch("/api/stop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ visit: visit.current, leg: leg.current }) }).catch(() => { stopping.current = false; }); };

  const done = Object.keys(items).length, flagged = useMemo(() => listings.map((l) => items[l.id]).filter((x) => x && x.answer !== "none").sort((a, b) => (a.answer === "pull" ? 0 : 1) - (b.answer === "pull" ? 0 : 1)), [items, listings]);
  const pull = flagged.filter((x) => x.answer === "pull").length, check = flagged.length - pull, at = flagged.findIndex((x) => x.id === open);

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
        <div className="bar"><p>An agent checks every listing against {recalls.toLocaleString("en-US")} US recalls.</p><button className="go" onClick={() => run(true)}>Check the sample shop</button></div>
      </> : <>
        <h1 className="small" aria-live="polite">{
          phase === "running" ? `Checked ${done} of ${listings.length}`
          : phase === "stopped" ? (done ? `Stopped at ${done} of ${listings.length}` : "Your check was cut off")
          : `${pull} to pull, ${check} to check`}</h1>
        <p className="note">{
          phase === "running" ? (had ? `${had} were already saved, so they are not asked again.` : "Every finished step is saved.")
          : phase === "stopped" ? `${trouble ? trouble + " " : ""}What was finished is saved.`
          : end?.saved ? `A saved run from ${end.saved}. Tap a tag for the reason.`
          : end?.stillThere ? `${end.stillThere} could not be taken down. Tap a tag for the reason.`
          : `The agent took ${end?.tookDown} down, read the shop again, and they were gone.`}</p>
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
          {phase === "running" && <button className="quiet" onClick={stop}>Stop it halfway</button>}
          {phase === "stopped" && <button className="go" onClick={() => run(false)}>Pick it up again</button>}
          {phase === "done" && <>{flagged[0] && <button className="go" onClick={() => setOpen(flagged[0].id)}>See why</button>}{live && <button className="quiet" onClick={() => setOther(true)}>Check your own item</button>}</>}
        </div>
      </>}

      {open && items[open] && <Sheet item={items[open]} onClose={() => setOpen(undefined)} next={at >= 0 && at < flagged.length - 1 ? () => setOpen(flagged[at + 1].id) : undefined} visit={end?.saved ? undefined : visit.current} sample />}
      {other && <Other onClose={() => setOther(false)} />}
    </main>
  );
}
