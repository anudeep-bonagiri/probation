// Fetching an address a stranger typed. Everything here assumes the address is hostile.
import { lookup as dnsLookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { BOT } from "./recalls.ts";

export class Blocked extends Error {}

const bad = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) bad.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList(); publicV6.addSubnet("2000::", 3, "ipv6");
const badV6 = new BlockList(); for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const) badV6.addSubnet(net, bits, "ipv6");

export function publicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !bad.check(ip, "ipv4");
  if (v === 6) return publicV6.check(ip, "ipv6") && !badV6.check(ip, "ipv6");
  return false;
}

/** Turns what a person typed into a host name, or throws. Only plain public names on https, port 443. */
export function shopHost(typed: string): string {
  const t = typed.trim();
  if (!t || t.length > 300) throw new Blocked("Type a shop's web address.");
  let u: URL; try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[a-z0-9.-]+:\d/i.test(t) ? t : `https://${t}`); } catch { throw new Blocked("That is not a web address."); }
  if (u.protocol === "http:") u = new URL(`https://${u.host}`);
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) throw new Blocked("Only plain https shop addresses work.");
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (isIP(host.replace(/^\[|\]$/g, "")) || !/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(host)) throw new Blocked("Only a public shop name works, like example.com.");
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) throw new Blocked("Only a public shop name works, like example.com.");
  return host;
}

export interface Got { status: number; body: string; host: string }

/** The address is checked at the moment of connecting, so a name that changes its answer between check and use gains nothing. */
const guardedLookup = (host: string, options: any, done: any) => dnsLookup(host, { all: true, verbatim: true }, (err, all) => {
  if (err) return done(err);
  if (!all.length || !all.every((a) => publicAddress(a.address))) return done(new Blocked("That name points at a private address."));
  return options?.all ? done(null, all) : done(null, all[0].address, all[0].family);
});

export async function getPublic(host: string, path: string, { maxBytes = 6_000_000, timeoutMs = 9000, hops = 2, resolve = guardedLookup as any } = {}): Promise<Got> {
  const safe = shopHost(host);
  const got = await new Promise<Got & { location?: string }>((ok, no) => {
    const req = request({ host: safe, servername: safe, port: 443, path, method: "GET", agent: false, lookup: resolve, headers: { "user-agent": BOT, accept: "application/json, text/plain;q=0.8", "accept-encoding": "identity" } }, (res) => {
      const status = res.statusCode ?? 0, location = res.headers.location;
      if (status >= 300 && status < 400) { res.destroy(); clearTimeout(clock); return ok({ status, body: "", host: safe, location }); }
      if (Number(res.headers["content-length"] ?? 0) > maxBytes) { res.destroy(); clearTimeout(clock); return no(new Blocked("That shop's product list is too large to read here.")); }
      const parts: Buffer[] = []; let size = 0;
      res.on("data", (b: Buffer) => { size += b.length; if (size > maxBytes) { res.destroy(); clearTimeout(clock); no(new Blocked("That shop's product list is too large to read here.")); } else parts.push(b); });
      res.on("end", () => { clearTimeout(clock); ok({ status, body: Buffer.concat(parts).toString("utf8"), host: safe }); });
      res.on("error", no);
    });
    const clock = setTimeout(() => req.destroy(new Blocked("That shop took too long to answer.")), timeoutMs);
    req.on("error", (e) => { clearTimeout(clock); no(e); });
    req.end();
  });
  if (got.location === undefined && got.status >= 300 && got.status < 400) throw new Blocked("That shop sent us in a circle.");
  if (got.location !== undefined) {
    if (hops <= 0) throw new Blocked("That shop sent us in a circle.");
    let to: URL; try { to = new URL(got.location, `https://${safe}${path}`); } catch { throw new Blocked("That shop sent us somewhere odd."); }
    if (to.protocol !== "https:") throw new Blocked("That shop sent us to an address that is not https.");
    // The next address goes through every check again, and only the same file is asked for.
    if (to.pathname !== path.split("?")[0]) throw new Blocked("That address does not share a product list.");
    return getPublic(shopHost(to.href), path, { maxBytes, timeoutMs, hops: hops - 1, resolve });
  }
  return { status: got.status, body: got.body, host: got.host };
}
