// SING Event Desk public + scheduled actions. Deploy: supabase functions deploy desk --no-verify-jwt
// Public (no login, protected by long random tokens the team creates in the app):
//   GET  ?action=ping                       -> {ok:true}  (the app switches its share buttons on when this answers)
//   GET  ?action=client&t=TOKEN             -> the client page snapshot the team published for that project
//   GET  ?action=vendor&t=TOKEN&i=ITEM      -> one vendor's booking details
//   POST ?action=vconfirm  {t,i,note}       -> vendor confirms; the line is marked booked + confirmed
//   POST ?action=w9 (multipart t,i,file)    -> vendor uploads a W-9 into the project's private files
// Team only (signed-in member):
//   GET  ?action=tt-events                  -> Ticket Tailor events with tickets sold and money taken
//   GET  ?action=sms-check                  -> is the SimpleTexting key working (reads 1 message, sends nothing)
//   POST ?action=sms-test {to,text?}        -> sends one text through SimpleTexting (to a 10-digit US number)
//   POST ?action=proposal {text,pdf,ctx}  -> AI draft of a proposal from a first-meeting transcript (ANTHROPIC_API_KEY)
//   POST ?action=transcribe {path}         -> meeting recording in the files bucket -> text (DEEPGRAM_API_KEY)
// Client (share token):
//   POST ?action=papprove {t,name,ok,note} -> client approves the proposal (ok=true) or asks for changes
// Delivery drivers (token per truck):
//   GET  ?action=drv&t=TOKEN               -> that truck's stops
//   POST ?action=drvset {t,id,status,note}   -> mark a stop done / problem / open
//   POST ?action=drvusb {t,id,usb}           -> mark that a USB was left with the TV
//   GET  ?action=dlall&t=MASTER  /  POST ?action=dlset {t,id,status}  -> office master screen
// Scheduled (header x-desk-key = DIGEST_KEY):
//   POST ?action=digest                     -> emails each member their My Day
// Secrets: APP_URL, DIGEST_KEY, RESEND_API_KEY, MAIL_FROM (e.g. "SING Desk <desk@singentertainment.net>"), TT_API_KEY,
//          ST_API_KEY (SimpleTexting API token), ST_FROM (optional: 10-digit SimpleTexting number to send from),
//          ANTHROPIC_API_KEY (proposal writer), DEEPGRAM_API_KEY (recordings to text)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import Anthropic from "npm:@anthropic-ai/sdk@1.25.0";

const URL_ = Deno.env.get("SUPABASE_URL")!, SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP = Deno.env.get("APP_URL") ?? "https://desk.singentertainment.net";
const db = createClient(URL_, SRK, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Fail extends Error { constructor(m: string, public code = 400) { super(m); } }
const okTok = (t: unknown) => typeof t === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(t);

async function member(req: Request) {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const { data } = await db.auth.getUser(jwt);
  const email = data?.user?.email?.toLowerCase();
  if (!email) throw new Fail("Sign in first", 401);
  const { data: m } = await db.from("members").select("member_id,active").eq("email", email).maybeSingle();
  if (!m?.active) throw new Fail("Not a SING Desk member", 403);
  return m.member_id as string;
}
// find the project whose share (client) or vshare (vendor) token matches; tokens are compared in full
async function byToken(field: "share" | "vshare", t: string) {
  const { data, error } = await db.from("docs").select("id,data,rev").eq("kind", "event").eq("deleted", false).eq(`data->${field}->>token`, t).limit(1);
  if (error) throw new Fail("Lookup failed", 500);
  if (!data?.length) throw new Fail("This link is not valid any more. Ask SING for a new one.", 404);
  return data[0] as { id: string; data: any; rev: number };
}
// write a changed project back the same way the app does: next revision + history row
async function saveEvent(row: { id: string; data: any; rev: number }, who: string) {
  const { data, error } = await db.from("docs").update({ data: row.data, rev: row.rev + 1, updated_at: new Date().toISOString(), updated_by: who })
    .eq("kind", "event").eq("id", row.id).eq("rev", row.rev).select("rev");
  if (error || !data?.length) throw new Fail("Someone was editing at the same moment. Please try again.", 409);
  await db.from("doc_history").insert({ kind: "event", id: row.id, rev: row.rev + 1, data: row.data, deleted: false, changed_by: who });
}
const iso = () => new Date().toISOString();

async function client(u: URL) {
  const t = u.searchParams.get("t"); if (!okTok(t)) throw new Fail("Not a valid link", 404);
  const r = await byToken("share", t!); return json({ ok: true, view: r.data.share.view ?? null });
}
async function vendor(u: URL) {
  const t = u.searchParams.get("t"), i = u.searchParams.get("i") ?? ""; if (!okTok(t)) throw new Fail("Not a valid link", 404);
  const r = await byToken("vshare", t!), v = r.data.vshare.items?.[i]; if (!v) throw new Fail("This link is not valid any more. Ask SING for a new one.", 404);
  const it = (r.data.items ?? []).find((x: any) => x.id === i);
  return json({ ok: true, view: { ...v, confirmed: it?.vconf?.at ?? null, w9: !!it?.w9file } });
}
async function vconfirm(req: Request) {
  const b = await req.json().catch(() => ({})); if (!okTok(b.t)) throw new Fail("Not a valid link", 404);
  for (let k = 0; k < 3; k++) {
    const r = await byToken("vshare", b.t), it = (r.data.items ?? []).find((x: any) => x.id === b.i);
    if (!it || !r.data.vshare.items?.[b.i]) throw new Fail("This link is not valid any more.", 404);
    it.vconf = { at: iso(), note: String(b.note ?? "").slice(0, 500) };
    if (it.status !== "booked") it.status = "booked";
    try { await saveEvent(r, "vendor:" + (r.data.vshare.items[b.i].name ?? "")); return json({ ok: true }); } catch (e) { if (!(e instanceof Fail) || e.code !== 409) throw e; }
  }
  throw new Fail("Please try again in a moment.", 409);
}
async function w9(req: Request) {
  const f = await req.formData(), t = String(f.get("t") ?? ""), i = String(f.get("i") ?? ""), file = f.get("file");
  if (!okTok(t)) throw new Fail("Not a valid link", 404);
  if (!(file instanceof File) || file.size > 15 * 1024 * 1024) throw new Fail("Choose a PDF or photo under 15 MB.");
  if (!/pdf|image\//.test(file.type)) throw new Fail("The W-9 must be a PDF or a photo.");
  const r0 = await byToken("vshare", t), v = r0.data.vshare.items?.[i]; if (!v) throw new Fail("This link is not valid any more.", 404);
  const path = `events/${r0.id}/w9-${crypto.randomUUID().slice(0, 8)}-${file.name.replace(/[^\w.\- ]+/g, "_").slice(-60)}`;
  const up = await db.storage.from("files").upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Fail("Upload failed. Please try again.", 500);
  for (let k = 0; k < 3; k++) {
    const r = await byToken("vshare", t), it = (r.data.items ?? []).find((x: any) => x.id === i);
    if (it) it.w9file = path;
    (r.data.files ??= []).unshift({ id: crypto.randomUUID().slice(0, 8), name: `W-9 · ${v.name ?? ""}`, path, size: file.size, kind: "W-9 / 1099", by: "", at: iso().slice(0, 10) });
    try {
      await saveEvent(r, "vendor:" + (v.name ?? ""));
      if (it?.vendor) { // mark the contact's W-9 as received
        const { data: vd } = await db.from("docs").select("data,rev").eq("kind", "vendor").eq("id", it.vendor).maybeSingle();
        if (vd && !vd.data.w9) { vd.data.w9 = true; await db.from("docs").update({ data: vd.data, rev: vd.rev + 1, updated_at: iso(), updated_by: "vendor" }).eq("kind", "vendor").eq("id", it.vendor).eq("rev", vd.rev);
          await db.from("doc_history").insert({ kind: "vendor", id: it.vendor, rev: vd.rev + 1, data: vd.data, deleted: false, changed_by: "vendor" }); }
      }
      return json({ ok: true });
    } catch (e) { if (!(e instanceof Fail) || e.code !== 409) throw e; }
  }
  throw new Fail("Please try again in a moment.", 409);
}

// Ticket Tailor: events + tickets sold + money taken (orders total minus refunds), in dollars
async function tt(req: Request) {
  await member(req);
  const key = Deno.env.get("TT_API_KEY"); if (!key) throw new Fail("Ticket Tailor is not connected yet.", 409);
  const H = { Authorization: "Basic " + btoa(key + ":"), Accept: "application/json" };
  const all = async (path: string) => { const out: any[] = []; let after = "";
    for (let p = 0; p < 50; p++) { const r = await fetch(`https://api.tickettailor.com/v1/${path}${path.includes("?") ? "&" : "?"}limit=100${after ? "&starting_after=" + after : ""}`, { headers: H });
      if (!r.ok) throw new Fail("Ticket Tailor: " + r.status, 502); const j = await r.json(); out.push(...(j.data ?? [])); if ((j.data ?? []).length < 100) break; after = j.data[j.data.length - 1].id; }
    return out; };
  const evs = (await all("events")).filter((e: any) => new Date(e.start?.iso ?? e.start?.date ?? 0).getTime() > Date.now() - 120 * 864e5);
  const res = [];
  for (const e of evs) {
    const orders = await all(`orders?event_id=${e.id}`), good = orders.filter((o: any) => o.status === "completed");
    const cents = good.reduce((a: number, o: any) => a + (o.total ?? 0) - (o.refund_amount ?? 0), 0);
    const tix = good.reduce((a: number, o: any) => a + (o.issued_tickets ?? []).filter((x: any) => x.status !== "voided").length, 0);
    res.push({ id: e.id, name: e.name, date: (e.start?.date ?? "").slice(0, 10), sold: tix || e.total_issued_tickets || 0, money: Math.round(cents) / 100, currency: e.currency ?? "usd", url: e.url ?? "" });
  }
  return json({ ok: true, at: iso(), events: res });
}

// Morning email: each member's overdue + today + this week, from the snapshot the app keeps in settings doc "digest"
async function digest(req: Request) {
  if (!Deno.env.get("DIGEST_KEY") || req.headers.get("x-desk-key") !== Deno.env.get("DIGEST_KEY")) throw new Fail("Forbidden", 403);
  const RK = Deno.env.get("RESEND_API_KEY"), FROM = Deno.env.get("MAIL_FROM") ?? "SING Desk <desk@singentertainment.net>";
  if (!RK) throw new Fail("Email is not connected yet (RESEND_API_KEY).", 409);
  const { data: s } = await db.from("docs").select("data").eq("kind", "settings").eq("id", "digest").maybeSingle();
  const snap = s?.data?.v ?? s?.data ?? {}, today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const wk = new Date(Date.parse(today + "T12:00:00Z") + 7 * 864e5).toISOString().slice(0, 10);
  const { data: ms } = await db.from("members").select("email,member_id,name").eq("active", true);
  const e = (x: string) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  let sent = 0;
  for (const m of ms ?? []) {
    const list: any[] = (snap.members?.[m.member_id] ?? []).filter((t: any) => t.due < wk);
    const late = list.filter((t) => t.due < today), now = list.filter((t) => t.due === today), soon = list.filter((t) => t.due > today);
    const shows = (snap.shows ?? []).filter((x: any) => x.date >= today && x.date < wk);
    if (!list.length && !shows.length) continue;
    const sec = (h: string, l: any[], c = "#06142b") => l.length ? `<h3 style="margin:22px 0 6px;font:600 15px Arial;color:${c}">${h} · ${l.length}</h3>` + l.map((t) => `<div style="padding:8px 0;border-top:1px solid #e6eaf0;font:14px Arial;color:#06142b">${e(t.t)}<br><span style="color:#56657b;font-size:12px">${e(t.ev)}${t.due !== today ? " · " + e(t.due) : ""}</span></div>`).join("") : "";
    const html = `<div style="max-width:560px;margin:auto;padding:24px;background:#fff"><img src="${APP}/icons/email-logo.png" alt="SING" height="36"><h2 style="font:700 22px Arial;color:#06142b;margin:18px 0 4px">Good morning, ${e(m.name)}</h2><p style="font:14px Arial;color:#56657b;margin:0">Here is your day.</p>
      ${shows.map((x: any) => `<div style="margin-top:14px;background:#06142b;color:#fff;border-radius:12px;padding:12px 16px;font:14px Arial"><b>${e(x.name)}</b> · ${e(x.date)}</div>`).join("")}
      ${sec("Overdue", late, "#b3261e")}${sec("Today", now)}${sec("This week", soon)}
      <p style="margin-top:26px"><a href="${APP}/#today" style="background:#f4cd5e;color:#06142b;text-decoration:none;font:600 14px Arial;padding:11px 18px;border-radius:10px">Open My Day</a></p></div>`;
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RK, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [m.email], subject: `My Day: ${late.length ? late.length + " overdue, " : ""}${now.length} today`, html }) });
    if (r.ok) sent++;
  }
  return json({ ok: true, sent });
}

// ---- delivery tracker: drivers open d.html?t=TOKEN (token per truck, made by Claude, never in any page)
async function truckBy(t: unknown) {
  if (typeof t !== "string" || !/^[A-Za-z0-9_-]{32,64}$/.test(t)) throw new Fail("This link is not valid.", 404);
  const { data } = await db.from("dl_trucks").select("id,name").eq("token", t).maybeSingle();
  if (!data) throw new Fail("This link is not valid any more. Ask the office for a new one.", 404);
  return data as { id: number; name: string };
}
// pages send ?v=N; older pages (no v) get a "please reopen" message so every phone picks up the new page
const PAGE_V = 5;
const OLD_PAGE = "📲 NEW VERSION OF THIS PAGE — please CLOSE this page and OPEN YOUR LINK AGAIN (or pull down to refresh). Your deliveries are saved.";
async function drv(u: URL) {
  const tr = await truckBy(u.searchParams.get("t"));
  if (Number(u.searchParams.get("v") || 0) < PAGE_V) throw new Fail(OLD_PAGE, 409);
  await db.from("dl_trucks").update({ last_seen: iso() }).eq("id", tr.id);
  const { data } = await db.from("dl_stops").select("id,seq,party,host,addr,city,zip,phones,textto,eta,win,note,flag,status,drv_note,done_at,usb").eq("truck", tr.id).order("seq");
  const { data: tp } = await db.from("dl_trucks").select("pos_at").eq("id", tr.id).maybeSingle();
  const pa = tp?.pos_at ? Date.parse(tp.pos_at) : 0;
  const locOld = !pa || Date.now() - pa > 5 * 60000; // office can't see this truck: page shows the big share-location screen
  return json({ ok: true, truck: tr, stops: data ?? [], locOld });
}
async function drvset(req: Request) {
  const b = await req.json().catch(() => ({}));
  const tr = await truckBy(b.t);
  const st = String(b.status ?? "");
  if (!["open", "done", "problem"].includes(st)) throw new Fail("Bad status");
  const row: Record<string, unknown> = { status: st, updated_at: iso(), updated_by: "driver:" + tr.name, done_at: st === "done" ? (b.at && !isNaN(Date.parse(b.at)) ? b.at : iso()) : null };
  if (typeof b.note === "string") row.drv_note = b.note.slice(0, 500);
  const { data, error } = await db.from("dl_stops").update(row).eq("id", String(b.id ?? "")).eq("truck", tr.id).select("id");
  if (error || !data?.length) throw new Fail("Stop not found on this truck", 404);
  await db.from("dl_trucks").update({ last_seen: iso() }).eq("id", tr.id);
  return json({ ok: true });
}

async function drvusb(req: Request) {
  const b = await req.json().catch(() => ({}));
  const tr = await truckBy(b.t);
  const on = b.usb === true;
  const { data, error } = await db.from("dl_stops").update({ usb: on, usb_at: on ? iso() : null, updated_at: iso(), updated_by: "driver:" + tr.name }).eq("id", String(b.id ?? "")).eq("truck", tr.id).select("id");
  if (error || !data?.length) throw new Fail("Stop not found on this truck", 404);
  return json({ ok: true });
}

async function drvpos(req: Request) {
  const b = await req.json().catch(() => ({}));
  const tr = await truckBy(b.t);
  const lat = Number(b.lat), lon = Number(b.lon), acc = Number(b.acc);
  if (!(lat > 38 && lat < 42.5 && lon > -76 && lon < -73)) throw new Fail("Position out of range");
  await db.from("dl_trucks").update({ lat, lon, acc: isFinite(acc) ? Math.min(acc, 99999) : null, pos_at: iso(), last_seen: iso() }).eq("id", tr.id);
  return json({ ok: true });
}
// master screen (m.html?t=MASTER): all trucks, no sign-in, protected by its own long token
async function masterOk(t: unknown) {
  if (typeof t !== "string" || !/^[A-Za-z0-9_-]{32,64}$/.test(t)) throw new Fail("This link is not valid.", 404);
  const { data } = await db.from("dl_master").select("token").eq("token", t).maybeSingle();
  if (!data) throw new Fail("This link is not valid any more.", 404);
}
async function dlall(u: URL) {
  await masterOk(u.searchParams.get("t"));
  if (Number(u.searchParams.get("v") || 0) < PAGE_V) throw new Fail(OLD_PAGE, 409);
  const [{ data: tr }, { data: st }] = await Promise.all([
    db.from("dl_trucks").select("id,name,driver,last_seen,lat,lon,acc,pos_at").order("id"),
    db.from("dl_stops").select("id,truck,seq,party,host,addr,city,zip,phones,eta,win,note,flag,status,drv_note,done_at,updated_at,updated_by,lat,lon,usb,usb_at").order("truck").order("seq")]);
  return json({ ok: true, trucks: tr ?? [], stops: st ?? [], now: iso() });
}
async function dlset(req: Request) {
  const b = await req.json().catch(() => ({}));
  await masterOk(b.t);
  const st = String(b.status ?? "");
  if (!["open", "done", "problem"].includes(st)) throw new Fail("Bad status");
  const { data, error } = await db.from("dl_stops").update({ status: st, done_at: st === "done" ? iso() : null, updated_at: iso(), updated_by: "office" }).eq("id", String(b.id ?? "")).select("id");
  if (error || !data?.length) throw new Fail("Stop not found", 404);
  return json({ ok: true });
}

async function dlusb(req: Request) {
  const b = await req.json().catch(() => ({}));
  await masterOk(b.t);
  const on = b.usb === true;
  const { data, error } = await db.from("dl_stops").update({ usb: on, usb_at: on ? iso() : null, updated_at: iso(), updated_by: "office" }).eq("id", String(b.id ?? "")).select("id");
  if (error || !data?.length) throw new Fail("Stop not found", 404);
  return json({ ok: true });
}

// ---- SimpleTexting (texts). API v2: https://api-app2.simpletexting.com/v2, Authorization: Bearer <token>
const ST = "https://api-app2.simpletexting.com/v2/api";
const stKey = () => { const k = Deno.env.get("ST_API_KEY"); if (!k) throw new Fail("Texting is not connected yet.", 409); return k; };
// US numbers only: keep the 10 digits (drop a leading 1)
function phone10(x: unknown) {
  const d = String(x ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{9}$/.test(d) ? d : null;
}
async function sendText(to: string, text: string) {
  const p = phone10(to); if (!p) throw new Fail("That is not a valid US mobile number.");
  const t = String(text ?? "").trim(); if (!t || t.length > 1000) throw new Fail("Text must be 1 to 1000 characters.");
  const body: Record<string, unknown> = { contactPhone: p, text: t, mode: "AUTO" };
  const from = phone10(Deno.env.get("ST_FROM")); if (from) body.accountPhone = from;
  const r = await fetch(ST + "/messages", { method: "POST", headers: { Authorization: "Bearer " + stKey(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("simpletexting send", r.status, JSON.stringify(j).slice(0, 300)); throw new Fail(r.status === 401 ? "SimpleTexting refused the API key." : "SimpleTexting did not send the text (" + r.status + ").", 502); }
  return { id: j.id ?? null, credits: j.credits ?? null };
}
async function smsCheck(req: Request) {
  await member(req);
  if (!Deno.env.get("ST_API_KEY")) return json({ ok: true, connected: false });
  const r = await fetch(ST + "/messages?size=1", { headers: { Authorization: "Bearer " + stKey() } });
  await r.body?.cancel();
  return json({ ok: true, connected: r.ok, status: r.status, from: phone10(Deno.env.get("ST_FROM")) ? "set" : "primary number" });
}
async function smsTest(req: Request) {
  const who = await member(req);
  const b = await req.json().catch(() => ({}));
  const res = await sendText(b.to, b.text ?? "Test from the SING Desk: texting is connected.");
  console.log("sms-test by", who);
  return json({ ok: true, ...res });
}


// ---- First meeting -> proposal draft (Claude). The team reviews every field before anything is applied. ----
const str = { type: "string" }, int = { type: "integer" };
const obj = (props: Record<string, unknown>) => ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });
const DRAFT = obj({
  summary: str,
  event: obj({ name: str, type: str, date: str, guests: int, area: str, client: str, contact: str, email: str, phone: str, budget: int }),
  venueIdea: str, intro: str,
  lines: { type: "array", items: obj({ svc: str, desc: str, qty: int }) },
  tasks: { type: "array", items: obj({ t: str, role: { type: "string", enum: ["money", "venue", "prod", "talent", "mkt"] }, days: int }) },
  questions: { type: "array", items: str },
});
async function proposal(req: Request) {
  const who = await member(req);
  const key = Deno.env.get("ANTHROPIC_API_KEY"); if (!key) throw new Fail("The proposal writer is not switched on yet.", 409);
  const b = await req.json().catch(() => ({})), text = String(b.text ?? "").slice(0, 400000), pdf = typeof b.pdf === "string" ? b.pdf : "", c = b.ctx ?? {};
  if (!text.trim() && !pdf) throw new Fail("Add the notes or transcript first.");
  if (pdf.length > 28_000_000) throw new Fail("That PDF is too large.");
  const list = (x: unknown) => (Array.isArray(x) ? x : []).map(String).slice(0, 400).join("; ");
  const system = `You help SING Entertainment, an event production company in New York and New Jersey (concerts, dinners, fundraisers, weddings, corporate events), turn the notes or transcript of a first meeting with a client into a proposal draft. The team reviews every field before it is used.
Rules:
- Use only what the meeting says. Leave a field empty ("" or 0) when it was not said. Never invent names, emails, phone numbers, dates or numbers.
- event.date: YYYY-MM-DD only when a specific day was agreed; otherwise "". Today is ${String(c.today ?? "")}.
- event.type: one of: ${list(c.types)}; "" if unclear. event.area: one of: ${list(c.areas)}; "" if unclear.
- event.budget: the client's budget in whole dollars if they gave one, else 0.
- lines: every service the client needs. For svc, use the exact name from this list when one fits: ${list(c.services)}. Otherwise a short plain name. desc: one short line, written for the client, of what they get. qty: 1 unless a number was said.
- intro: the opening note of the proposal, to the client, 60 to 120 words, warm and professional, in plain language, mentioning what they told us matters to them. No prices. Signed by nobody.
- tasks: concrete follow-ups the team agreed to or will need, each with role (money: contract, payments; venue: venue and headcount; prod: production and vendors; talent: singers, run of show, security; mkt: marketing, photo, video) and days = how many days before the event it should be done (0 if it should be done this week).
- questions: what the team still needs to ask the client, short.
- summary: two or three sentences: who the client is and what they want.`;
  const content: any[] = [];
  if (pdf) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } });
  content.push({ type: "text", text: `Project as it stands: ${JSON.stringify({ name: c.name, type: c.type, date: c.date, guests: c.guests, client: c.client, area: c.area, people_at_meeting: c.who })}\n\n${text ? "Meeting notes or transcript:\n<transcript>\n" + text + "\n</transcript>" : "The meeting notes are in the attached PDF."}` });
  const ai = new Anthropic({ apiKey: key });
  let r: any;
  try {
    r = await (ai.beta.messages.create as any)({
      model: "claude-opus-5-5", max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: DRAFT } }, system, messages: [{ role: "user", content }],
    });
  } catch (e) {
    console.error("proposal", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    if (e instanceof Anthropic.RateLimitError) throw new Fail("The proposal writer is busy. Try again in a minute.", 429);
    if (e instanceof Anthropic.AuthenticationError) throw new Fail("The AI key on the server is not valid.", 502);
    if (e instanceof Anthropic.BadRequestError && /credit/i.test(e.message)) throw new Fail("The AI account is out of credit.", 402);
    throw new Fail("The proposal writer did not answer. Try again.", 502);
  }
  if (r.stop_reason === "refusal") throw new Fail("The proposal writer could not work with this transcript.", 422);
  if (r.stop_reason === "max_tokens") throw new Fail("The transcript is too long to draft in one go. Trim it and try again.", 422);
  const t = (r.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("");
  let d: any; try { d = JSON.parse(t); } catch { throw new Fail("The draft came back unreadable. Try again.", 502); }
  if (!d || typeof d !== "object" || !d.event || !Array.isArray(d.lines)) throw new Fail("The draft came back incomplete. Try again.", 502);
  console.log("proposal by", who, r.usage?.input_tokens, r.usage?.output_tokens);
  return json({ ok: true, draft: d });
}
// ---- Meeting recording (already uploaded to the private files bucket) -> text, via Deepgram ----
async function transcribe(req: Request) {
  await member(req);
  const key = Deno.env.get("DEEPGRAM_API_KEY"); if (!key) throw new Fail("Recordings are not switched on yet.", 409);
  const b = await req.json().catch(() => ({})), path = String(b.path ?? "");
  if (!/^events\/[\w-]+\/[\w.\- ]+$/.test(path)) throw new Fail("Not a project file");
  const { data: su, error } = await db.storage.from("files").createSignedUrl(path, 900);
  if (error || !su) throw new Fail("Could not open the recording", 404);
  const r = await fetch("https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&punctuate=true&paragraphs=true&diarize=true&language=en", {
    method: "POST", headers: { Authorization: "Token " + key, "Content-Type": "application/json" }, body: JSON.stringify({ url: su.signedUrl }) });
  if (!r.ok) { console.error("deepgram", r.status, (await r.text()).slice(0, 300)); throw new Fail("The recording could not be turned into text.", 502); }
  const j = await r.json(), alt = j?.results?.channels?.[0]?.alternatives?.[0] ?? {};
  const paras = alt.paragraphs?.paragraphs as any[] | undefined;
  const text = paras?.length ? paras.map((p) => `Speaker ${(p.speaker ?? 0) + 1}: ` + (p.sentences ?? []).map((s: any) => s.text).join(" ")).join("\n\n") : String(alt.transcript ?? "");
  if (!text.trim()) throw new Fail("No speech was found in that recording.", 422);
  return json({ ok: true, text });
}
// ---- Client approves the proposal (or asks for changes) from their private page ----
async function papprove(req: Request) {
  const b = await req.json().catch(() => ({})); if (!okTok(b.t)) throw new Fail("Not a valid link", 404);
  const name = String(b.name ?? "").trim().slice(0, 120), note = String(b.note ?? "").trim().slice(0, 1000), yes = b.ok === true;
  if (yes && name.length < 2) throw new Fail("Type your full name to approve.");
  if (!yes && !note) throw new Fail("Tell us what you would like changed.");
  for (let k = 0; k < 3; k++) {
    const r = await byToken("share", b.t), d = r.data, view = d.share?.view?.prop;
    if (!view) throw new Fail("There is no proposal on this page yet.", 404);
    d.prop ??= {};
    if (d.prop.approved) return json({ ok: true, already: true });
    if (yes) {
      d.prop.approved = { at: iso(), by: name, via: "link", note }; delete d.prop.changes;
      if (!d.stage || d.stage === "Inquiry") d.stage = "Contracted";
      if (!(+d.contract > 0) && +view.total > 0) d.contract = +view.total;
    } else d.prop.changes = { at: iso(), by: name, note };
    (d.notes ??= []).push({ id: crypto.randomUUID().slice(0, 6), t: yes ? `Proposal approved by ${name} through the client link${note ? ': ' + note : ''}` : `Client asked for changes${name ? ' (' + name + ')' : ''}: ${note}`, by: "Client" });
    d.share.view.prop = { ...view, approved: d.prop.approved ?? null, changes: d.prop.changes ?? null };
    try { await saveEvent(r, "client:" + name); return json({ ok: true }); } catch (e) { if (!(e instanceof Fail) || e.code !== 409) throw e; }
  }
  throw new Fail("Please try again in a moment.", 409);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const u = new URL(req.url), a = u.searchParams.get("action");
  try {
    if (a === "ping") return json({ ok: true, v: 1, tt: !!Deno.env.get("TT_API_KEY"), mail: !!Deno.env.get("RESEND_API_KEY"), sms: !!Deno.env.get("ST_API_KEY"), ai: !!Deno.env.get("ANTHROPIC_API_KEY"), stt: !!Deno.env.get("DEEPGRAM_API_KEY"), approve: true });
    if (a === "client" && req.method === "GET") return await client(u);
    if (a === "vendor" && req.method === "GET") return await vendor(u);
    if (a === "vconfirm" && req.method === "POST") return await vconfirm(req);
    if (a === "w9" && req.method === "POST") return await w9(req);
    if (a === "tt-events") return await tt(req);
    if (a === "sms-check" && req.method === "GET") return await smsCheck(req);
    if (a === "sms-test" && req.method === "POST") return await smsTest(req);
    if (a === "digest" && req.method === "POST") return await digest(req);
    if (a === "proposal" && req.method === "POST") return await proposal(req);
    if (a === "transcribe" && req.method === "POST") return await transcribe(req);
    if (a === "papprove" && req.method === "POST") return await papprove(req);
    if (a === "drv" && req.method === "GET") return await drv(u);
    if (a === "drvset" && req.method === "POST") return await drvset(req);
    if (a === "drvusb" && req.method === "POST") return await drvusb(req);
    if (a === "drvpos" && req.method === "POST") return await drvpos(req);
    if (a === "dlall" && req.method === "GET") return await dlall(u);
    if (a === "dlset" && req.method === "POST") return await dlset(req);
    if (a === "dlusb" && req.method === "POST") return await dlusb(req);
    return json({ ok: false, error: "Unknown action" }, 404);
  } catch (e) {
    const f = e instanceof Fail ? e : new Fail("Something went wrong", 500);
    if (!(e instanceof Fail)) console.error(e);
    return json({ ok: false, error: f.message }, f.code);
  }
});
