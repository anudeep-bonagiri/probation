"use client";
import { useState, type FormEvent } from "react";
import { Dialog, Sheet } from "./sheet.tsx";
import type { Shown } from "./shown.ts";

/** Check one typed item, or look at a public Shopify shop. Only shown when live checks are on. */
export function Other({ onClose }: { onClose: () => void }) {
  const [what, setWhat] = useState<"item" | "shop">("item"), [busy, setBusy] = useState(false), [why, setWhy] = useState(""), [open, setOpen] = useState<Shown>();
  const [shop, setShop] = useState<{ read: number; looked: number; notLooked: number; items: Shown[] }>();
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (busy) return; const form = Object.fromEntries(new FormData(e.currentTarget)); setBusy(true); setWhy(""); setShop(undefined);
    const ask = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) };
    try {
      const res = what === "item" ? await fetch("/api/item", ask) : await fetch("/api/look", ask), got = await res.json();
      if (!res.ok) setWhy(got.why ?? "That did not work. Try again."); else if (what === "item") setOpen(got.item); else setShop(got);
    } catch { setWhy("That did not work. Try again."); } finally { setBusy(false); }
  };
  const tab = (w: "item" | "shop", t: string) => <button type="button" role="tab" aria-selected={what === w} onClick={() => { setWhat(w); setWhy(""); setShop(undefined); }}>{t}</button>;
  return <>
    <Dialog label="Check your own item" onClose={onClose}>
      <div className="tabs" role="tablist">{tab("item", "One item")}{tab("shop", "A Shopify shop")}</div>
      <form onSubmit={send} key={what}>
        {what === "item" ? <>
          <label>What is it?<input name="title" required maxLength={200} placeholder="Brand and name" autoComplete="off" /></label>
          <label>What does the listing or label say?<textarea name="text" maxLength={1500} rows={3} placeholder="Color, size, model number" /></label>
        </> : <>
          <label>The shop's address<input name="address" required maxLength={300} placeholder="example.com" inputMode="url" autoCapitalize="none" autoComplete="off" spellCheck={false} /></label>
          <p className="fine">Reads the shop's public list once, up to 250 items. Only you see the result, and nothing is sent to the shop.</p>
        </>}
        <button className="go" disabled={busy}>{busy ? "Checking" : "Check it"}</button>
      </form>
      <div aria-live="polite">
        {why && <p className="why">{why}</p>}
        {shop && <><p className="why">{shop.items.length ? `${shop.items.length} of ${shop.read} look like a recalled product. Check the label before you decide anything.` : `Read ${shop.read} listings. None looks like a recalled product.`}{shop.notLooked > 0 && ` ${shop.notLooked} weaker matches were not looked at.`}</p>
          <ul className="found">{shop.items.map((x) => <li key={x.id}><button onClick={() => setOpen(x)}>{x.title}</button></li>)}</ul></>}
      </div>
    </Dialog>
    {open && <Sheet item={open} from={what === "item" ? "What you typed" : "The listing"} onClose={() => setOpen(undefined)} />}
  </>;
}
