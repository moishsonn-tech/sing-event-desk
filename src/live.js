/* ---- LIVE MODE: Supabase sign-in, shared data, live updates, private files ----
   Off when CFG.url is blank (the Claude artifact and local tests run exactly as before). */
const LIVE = !!(CFG.url && CFG.key && window.supabase);
let SB = null, ME = null, REV = {}, SNAP = {}, syncing = false, pend = false, pushT = null, needRender = false;
const ARR = {venues: 'venue', vendors: 'vendor', events: 'event', inbox: 'inbox', tasks: 'task'};
const INV = Object.fromEntries(Object.entries(ARR).map(([k, v]) => [v, k]));
const kid = (kind, id) => kind + '|' + id;
const split = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };

function toDocs(d) {
  const out = {};
  for (const [k, kind] of Object.entries(ARR)) (d[k] || []).forEach(x => { if (x && x.id) out[kid(kind, x.id)] = x; });
  Object.entries(d.templates || {}).forEach(([t, rows]) => out[kid('template', t)] = {rows});
  Object.keys(d).forEach(k => { if (!ARR[k] && k !== 'templates') out[kid('settings', k)] = {v: d[k]}; });
  return out;
}
function fromDocs(rows) {
  const d = {templates: {}};
  Object.keys(ARR).forEach(k => d[k] = []);
  rows.forEach(r => {
    if (INV[r.kind]) d[INV[r.kind]].push(r.data);
    else if (r.kind === 'template') d.templates[r.id] = r.data.rows;
    else if (r.kind === 'settings') d[r.id] = r.data.v;
  });
  const n = x => String(x.id || '');
  Object.keys(ARR).forEach(k => d[k].sort((a, b) => n(a).localeCompare(n(b), undefined, {numeric: true})));
  if (!d.team) d.team = [];
  return d;
}
function setStatus(t, cls) { const el = document.getElementById('sync'); if (el) { el.textContent = t; el.className = 'sync ' + (cls || ''); } }
const editing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox'; };
function softRender() { if (editing()) { needRender = true; return; } needRender = false; render(); }
document.addEventListener('focusout', () => setTimeout(() => { if (needRender && !editing()) softRender(); }, 50));

function applyRemote(kind, id, data) {
  const k = kid(kind, id);
  if (INV[kind]) {
    const arr = D[INV[kind]] = D[INV[kind]] || [], i = arr.findIndex(x => x.id === id);
    if (data == null) { if (i > -1) arr.splice(i, 1); }
    else if (i > -1) arr[i] = data; else arr.push(data);
  } else if (kind === 'template') { if (data == null) delete D.templates[id]; else D.templates[id] = data.rows; }
  else if (kind === 'settings') { if (data == null) delete D[id]; else D[id] = data.v; }
  if (data == null) delete SNAP[k]; else SNAP[k] = JSON.stringify(kind === 'template' ? {rows: data.rows} : data);
  softRender();
}

async function push() {
  if (syncing) { pend = true; return; }
  syncing = true; setStatus('Saving…', 'busy');
  const now = toDocs(D), jobs = [];
  for (const [k, v] of Object.entries(now)) { const j = JSON.stringify(v); if (SNAP[k] !== j) jobs.push([k, v, j]); }
  for (const k of Object.keys(SNAP)) if (!(k in now)) jobs.push([k, null, null]);
  let failed = false;
  for (const [k, v, j] of jobs) {
    const [kind, id] = split(k);
    const {data, error} = v
      ? await SB.rpc('save_doc', {p_kind: kind, p_id: id, p_data: v, p_base_rev: REV[k] || 0})
      : await SB.rpc('delete_doc', {p_kind: kind, p_id: id, p_base_rev: REV[k] || 0});
    if (error) { failed = true; break; }
    if (data.ok) { REV[k] = data.rev; if (v) SNAP[k] = j; else delete SNAP[k]; }
    else { REV[k] = data.rev; applyRemote(kind, id, data.data); toast('Someone else just changed this. Showing the latest version.'); }
  }
  syncing = false;
  if (failed) { setStatus('Not saved, retrying', 'err'); clearTimeout(pushT); pushT = setTimeout(push, 5000); return; }
  setStatus('Saved', 'ok');
  if (pend) { pend = false; push(); }
}
function schedulePush() { if (!LIVE || !ME) return; clearTimeout(pushT); setStatus('Saving…', 'busy'); pushT = setTimeout(push, 500); }
addEventListener('beforeunload', ev => { if (LIVE && ME && (syncing || pushT && document.getElementById('sync')?.classList.contains('busy'))) { ev.preventDefault(); ev.returnValue = ''; } });

async function loadAll() {
  setStatus('Loading…', 'busy');
  const rows = []; let from = 0;
  for (;;) {
    const {data, error} = await SB.from('docs').select('kind,id,data,rev').eq('deleted', false).range(from, from + 999);
    if (error) throw error;
    rows.push(...data); if (data.length < 1000) break; from += 1000;
  }
  REV = {}; SNAP = {};
  rows.forEach(r => { const k = kid(r.kind, r.id); REV[k] = r.rev; SNAP[k] = JSON.stringify(r.data); });
  D = fromDocs(rows);
  setStatus('Saved', 'ok');
}
function listen() {
  SB.channel('docs-live').on('postgres_changes', {event: '*', schema: 'public', table: 'docs'}, p => {
    const r = p.new; if (!r || !r.kind) return;
    const k = kid(r.kind, r.id); if ((REV[k] || 0) >= r.rev) return;
    REV[k] = r.rev; applyRemote(r.kind, r.id, r.deleted ? null : r.data);
  }).subscribe();
}

/* sign-in screen: a 6-digit code by email (works inside the installed app, no passwords) */
function loginScreen(msg) {
  const el = document.getElementById('login') || Object.assign(document.createElement('div'), {id: 'login'});
  document.body.append(el);
  const step = S.login || 'email';
  el.innerHTML = `<div class="lg-card">${LOGO}<h1>Event Desk</h1>
   ${step === 'email' ? `<p>Sign in with your Sing Entertainment email.</p>
   <form id="lg-email"><label for="lg-e">Email</label><input id="lg-e" type="email" autocomplete="email" required placeholder="name@singentertainment.net" value="${esc(S.loginEmail || '')}"><button class="gold" type="submit">Email me a code</button></form>`
   : `<p>We emailed a sign-in code to <b>${esc(S.loginEmail)}</b>. Enter it here.</p>
   <form id="lg-code"><label for="lg-c">Code</label><input id="lg-c" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6,8}" maxlength="8"><button class="gold" type="submit">Sign in</button></form>
   <button class="ghost" id="lg-back" type="button">Use a different email</button>`}
   <p class="lg-msg" role="status">${esc(msg || '')}</p></div>`;
  const f = el.querySelector('form'); setTimeout(() => el.querySelector('input')?.focus(), 30);
  el.querySelector('#lg-back')?.addEventListener('click', () => { S.login = 'email'; loginScreen(); });
  f.addEventListener('submit', async ev => {
    ev.preventDefault(); ev.stopPropagation();
    const b = f.querySelector('button'); b.disabled = true;
    if (step === 'email') {
      S.loginEmail = f.querySelector('input').value.trim().toLowerCase();
      const {error} = await SB.auth.signInWithOtp({email: S.loginEmail, options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
      if (error) { b.disabled = false; return loginScreen(/rate|seconds/i.test(error.message) ? 'Please wait a minute before asking for another code.' : 'That email is not on the team list. Check the spelling, or ask Moshe to add you.'); }
      S.login = 'code'; loginScreen();
    } else {
      const {error} = await SB.auth.verifyOtp({email: S.loginEmail, token: f.querySelector('input').value.trim(), type: 'email'});
      if (error) { b.disabled = false; return loginScreen('That code did not work. Check it, or go back and ask for a new one.'); }
    }
  }, true);
}

async function startLive() {
  SB = window.supabase.createClient(CFG.url, CFG.key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}});
  const go = async session => {
    if (!session) { ME = null; document.body.classList.add('locked'); loginScreen(); return; }
    if (ME && ME.email === session.user.email) return;
    ME = {email: session.user.email};
    try {
      await loadAll();
      const m = await SB.from('members').select('member_id,name').eq('email', ME.email.toLowerCase()).maybeSingle();
      if (!m.data) { await SB.auth.signOut(); S.login = 'email'; return loginScreen('This email is not on the team list.'); }
      ME.id = m.data.member_id; ME.name = m.data.name;
      document.getElementById('login')?.remove(); document.body.classList.remove('locked');
      listen(); render();
    } catch (e) { setStatus('Offline', 'err'); loginScreen('Could not reach the server. Check your connection and reload.'); }
  };
  SB.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT') { location.reload(); return; } setTimeout(() => go(session), 0); });
  const {data} = await SB.auth.getSession(); go(data.session);
}
async function signOut() { if (SB) await SB.auth.signOut(); }

/* private files (PDFs, contracts): stored in the protected bucket, opened through a link that expires in 5 minutes */
async function uploadFile(e, file, name, kind, by) {
  if (!LIVE || !ME) return toast('Uploads work in the signed-in app');
  if (file.size > 50 * 1024 * 1024) return toast('That file is over 50 MB. Put it in Dropbox and add the link instead.');
  const path = 'events/' + e.id + '/' + uid() + '-' + file.name.replace(/[^\w.\- ]+/g, '_').slice(-80);
  setStatus('Uploading…', 'busy');
  const {error} = await SB.storage.from('files').upload(path, file, {contentType: file.type || 'application/octet-stream', upsert: false});
  if (error) { setStatus('Upload failed', 'err'); return toast('Upload failed. Try again.'); }
  (e.files = e.files || []).unshift({id: uid(), name: name || file.name, path, size: file.size, kind, by: by || ME.id, at: new Date().toISOString().slice(0, 10)});
  save(); render(); toast('File uploaded');
}
async function openFile(path) {
  const w = window.open('', '_blank');
  const {data, error} = await SB.storage.from('files').createSignedUrl(path, 300);
  if (error || !data) { if (w) w.close(); return toast('Could not open that file'); }
  if (w) { w.opener = null; w.location = data.signedUrl; } else location.href = data.signedUrl;
}
