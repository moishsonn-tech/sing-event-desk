// SING Event Desk <-> QuickBooks Online. Deploy: supabase functions deploy qbo --no-verify-jwt
// (the Intuit redirect arrives without a login, so every other action checks the login itself).
// Secrets: QBO_CLIENT_ID, QBO_CLIENT_SECRET, QBO_ENV (sandbox | production), APP_URL (https://desk.singentertainment.net)
// Redirect URI to register at developer.intuit.com: <SUPABASE_URL>/functions/v1/qbo?action=callback
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const URL_ = Deno.env.get("SUPABASE_URL")!, SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CID = Deno.env.get("QBO_CLIENT_ID") ?? "", SEC = Deno.env.get("QBO_CLIENT_SECRET") ?? "";
const PROD = (Deno.env.get("QBO_ENV") ?? "sandbox") === "production";
const APP = Deno.env.get("APP_URL") ?? "https://desk.singentertainment.net";
const API = PROD ? "https://quickbooks.api.intuit.com" : "https://sandbox-quickbooks.api.intuit.com";
const REDIRECT = `${URL_}/functions/v1/qbo?action=callback`;
const MV = "minorversion=75";
const db = createClient(URL_, SRK, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
class Fail extends Error { constructor(m: string, public code = 400) { super(m); } }

async function member(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const { data } = await db.auth.getUser(jwt);
  const email = data?.user?.email?.toLowerCase();
  if (!email) throw new Fail("Sign in first", 401);
  const { data: m } = await db.from("members").select("member_id,active").eq("email", email).maybeSingle();
  if (!m?.active) throw new Fail("Not a SING Desk member", 403);
  return m.member_id as string;
}
const basic = () => "Basic " + btoa(`${CID}:${SEC}`);
async function tokenCall(body: Record<string, string>) {
  const r = await fetch("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", { method: "POST",
    headers: { Authorization: basic(), Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const t = await r.json(); if (!r.ok) throw new Fail("QuickBooks sign-in failed: " + (t.error ?? r.status), 502); return t;
}
const exp = (s: number) => new Date(Date.now() + (s - 60) * 1000).toISOString();
async function conn() {
  const { data: c } = await db.from("qbo_conn").select("*").eq("id", 1).maybeSingle();
  if (!c) throw new Fail("QuickBooks is not connected yet. Connect it in Settings.", 409);
  if (new Date(c.access_exp) > new Date()) return c;
  if (new Date(c.refresh_exp) < new Date()) throw new Fail("The QuickBooks connection expired. Connect it again in Settings.", 409);
  const t = await tokenCall({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  const n = { ...c, access_token: t.access_token, refresh_token: t.refresh_token, access_exp: exp(t.expires_in), refresh_exp: exp(t.x_refresh_token_expires_in), updated_at: new Date().toISOString() };
  await db.from("qbo_conn").update(n).eq("id", 1); return n;
}
async function qb(c: any, path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}/v3/company/${c.realm_id}/${path}${path.includes("?") ? "&" : "?"}${MV}`, { ...init,
    headers: { Authorization: `Bearer ${c.access_token}`, Accept: "application/json", "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const t = await r.json().catch(() => ({}));
  if (!r.ok) throw new Fail("QuickBooks: " + (t?.Fault?.Error?.[0]?.Detail ?? t?.Fault?.Error?.[0]?.Message ?? r.status), 502);
  return t;
}
const q = (c: any, sql: string) => qb(c, "query?query=" + encodeURIComponent(sql));
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

async function customer(c: any, e: any) {
  const name = String(e.client || e.name).slice(0, 100).trim();
  const f = await q(c, `select * from Customer where DisplayName = '${esc(name)}'`);
  const hit = f.QueryResponse?.Customer?.[0];
  if (hit) return hit;
  const body: any = { DisplayName: name, CompanyName: name };
  if (e.email) body.PrimaryEmailAddr = { Address: String(e.email).split(/[;, ]+/)[0] };
  if (e.phone) body.PrimaryPhone = { FreeFormNumber: e.phone };
  if (e.contact) body.GivenName = String(e.contact).split(" ")[0];
  return (await qb(c, "customer", { method: "POST", body: JSON.stringify(body) })).Customer;
}
async function item(c: any) {
  const f = await q(c, "select * from Item where Name = 'Event services'");
  if (f.QueryResponse?.Item?.[0]) return f.QueryResponse.Item[0];
  const a = await q(c, "select * from Account where AccountType = 'Income' maxresults 1");
  const acc = a.QueryResponse?.Account?.[0]; if (!acc) throw new Fail("QuickBooks has no income account to book invoices to");
  return (await qb(c, "item", { method: "POST", body: JSON.stringify({ Name: "Event services", Type: "Service", IncomeAccountRef: { value: acc.Id } }) })).Item;
}
async function eventDoc(id: string) {
  const { data } = await db.from("docs").select("data").eq("kind", "event").eq("id", id).eq("deleted", false).maybeSingle();
  if (!data) throw new Fail("Project not found", 404); return data.data;
}
async function withLink(c: any, id: string) {
  const r = await qb(c, `invoice/${id}?include=invoiceLink`); return r.Invoice;
}

async function send(c: any, b: any) {
  const e = await eventDoc(b.ev), inv = (e.invoices ?? []).find((x: any) => x.id === b.inv);
  if (!inv) throw new Fail("Invoice not found", 404);
  if (inv.void) throw new Fail("That invoice is void");
  const to = String(b.to || e.email || "").split(/[;, ]+/)[0];
  if (!to.includes("@")) throw new Fail("Add the client email under Bill to first");
  let qi: any = null;
  if (inv.qbo?.id) qi = (await qb(c, `invoice/${inv.qbo.id}`)).Invoice;
  if (!qi) {
    const cu = await customer(c, e), it = await item(c);
    const Line = inv.lines.map((l: any) => l.amt >= 0
      ? { DetailType: "SalesItemLineDetail", Amount: l.amt, Description: l.d, SalesItemLineDetail: { ItemRef: { value: it.Id }, Qty: 1, UnitPrice: l.amt } }
      : { DetailType: "DiscountLineDetail", Amount: -l.amt, Description: l.d, DiscountLineDetail: { PercentBased: false } });
    qi = (await qb(c, "invoice", { method: "POST", body: JSON.stringify({
      CustomerRef: { value: cu.Id }, Line, DocNumber: String(inv.no).slice(0, 21), TxnDate: inv.date, DueDate: inv.due,
      BillEmail: { Address: to }, AllowOnlineCreditCardPayment: true, AllowOnlineACHPayment: true,
      CustomerMemo: { value: `${e.name}. Thank you!`.slice(0, 1000) }, PrivateNote: `SING Desk ${b.ev} / ${inv.id}` }) })).Invoice;
  }
  await fetch(`${API}/v3/company/${c.realm_id}/invoice/${qi.Id}/send?sendTo=${encodeURIComponent(to)}&${MV}`,
    { method: "POST", headers: { Authorization: `Bearer ${c.access_token}`, Accept: "application/json", "Content-Type": "application/octet-stream" } })
    .then(async r => { if (!r.ok) throw new Fail("QuickBooks could not email the invoice: " + ((await r.json().catch(() => ({})))?.Fault?.Error?.[0]?.Detail ?? r.status), 502); });
  const full = await withLink(c, qi.Id);
  return { id: qi.Id, num: full.DocNumber, total: full.TotalAmt, balance: full.Balance, link: full.InvoiceLink ?? "", to, sent: new Date().toISOString().slice(0, 10) };
}
async function payments(c: any, b: any) {
  const e = await eventDoc(b.ev), out: any[] = [];
  for (const inv of (e.invoices ?? []).filter((x: any) => x.qbo?.id && !x.void)) {
    const r = (await qb(c, `invoice/${inv.qbo.id}`)).Invoice;
    out.push({ inv: inv.id, total: r.TotalAmt, balance: r.Balance, paid: Math.round((r.TotalAmt - r.Balance) * 100) / 100 });
  }
  return { invoices: out };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url), action = u.searchParams.get("action") ?? "";
  try {
    if (action === "callback") {                       // Intuit sends the browser back here
      const st = u.searchParams.get("state") ?? "", code = u.searchParams.get("code") ?? "", realm = u.searchParams.get("realmId") ?? "";
      const { data: s } = await db.from("qbo_state").delete().eq("state", st).select().maybeSingle();
      if (!s || Date.now() - new Date(s.created_at).getTime() > 600000 || !code || !realm) return Response.redirect(`${APP}/#settings`, 302);
      const t = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: REDIRECT });
      const row: any = { id: 1, realm_id: realm, access_token: t.access_token, refresh_token: t.refresh_token, access_exp: exp(t.expires_in), refresh_exp: exp(t.x_refresh_token_expires_in), connected_by: s.member, updated_at: new Date().toISOString() };
      try { row.company = (await qb(row, `companyinfo/${realm}`)).CompanyInfo?.CompanyName ?? null; } catch { /* name is optional */ }
      await db.from("qbo_conn").upsert(row);
      return Response.redirect(`${APP}/#settings`, 302);
    }
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    const who = await member(req), b = await req.json().catch(() => ({}));
    const act = b.action ?? action;
    if (!CID || !SEC) throw new Fail("QuickBooks keys are not set on the server yet", 409);
    if (act === "status") {
      const { data: c } = await db.from("qbo_conn").select("company,realm_id,refresh_exp,connected_by,updated_at").eq("id", 1).maybeSingle();
      return json({ ok: !!c && new Date(c.refresh_exp) > new Date(), company: c?.company ?? "", by: c?.connected_by ?? "", env: PROD ? "production" : "sandbox" });
    }
    if (act === "connect") {
      const state = crypto.randomUUID();
      await db.from("qbo_state").insert({ state, member: who });
      const p = new URLSearchParams({ client_id: CID, response_type: "code", scope: "com.intuit.quickbooks.accounting com.intuit.quickbooks.payment", redirect_uri: REDIRECT, state });
      return json({ url: "https://appcenter.intuit.com/connect/oauth2?" + p });
    }
    if (act === "disconnect") { await db.from("qbo_conn").delete().eq("id", 1); return json({ ok: true }); }
    const c = await conn();
    if (act === "send") return json(await send(c, b));
    if (act === "payments") return json(await payments(c, b));
    throw new Fail("Unknown action");
  } catch (x) {
    const f = x instanceof Fail ? x : new Fail(String((x as Error)?.message ?? x), 500);
    return json({ error: f.message }, f.code);
  }
});
