/* ---- Steps: every project runs as one guided process ----
   1 First meeting (notes, transcript or recording -> AI proposal draft) · 2 Proposal · 3 Client approval
   4 Venue · 5 Vendors · 6 Invoice plan · 7 Final confirmations · 8 Show day · 9 Wrap-up.
   Each step shows what is done, the next button to press, and its own tasks (add, re-date, re-assign, remove).
   Tasks feed My Day and the morning email, so the team is reminded without anyone chasing. */
const PH = [
  ['meet', 'First meeting', 'Notes from the first call or meeting. Drop the transcript and the proposal writes itself.'],
  ['prop', 'Proposal', 'What we will do and what it costs, ready to send.'],
  ['ok', 'Client approval', 'The client approves the proposal; contract signed.'],
  ['venue', 'Venue', 'Ask about the date, hold it, book it.'],
  ['vend', 'Book vendors', 'Start from the standard list, pick a vendor for each line, put in what it costs, then ask and book.'],
  ['bill', 'Invoice plan', 'Deposit, payments and balance, each on a date.'],
  ['final', 'Final confirmations', 'Headcount, run of show, every vendor confirmed.'],
  ['show', 'Show day', 'Everything for the day itself.'],
  ['wrap', 'Wrap-up', 'Pay vendors, thank-yous, close the project.']];
const PHS = PH;
const PHT = {contract: 'ok', venue: 'venue', build: 'vend', ask: 'vend', prod: 'vend', food: 'vend', photo: 'vend', promo: 'vend', w9: 'vend', half: 'bill', bal: 'bill',
  walk: 'final', vidc: 'final', ros: 'final', sec: 'final', sched: 'final', vid: 'final', count: 'final', conf: 'final', payv: 'wrap', wrap: 'wrap'};
const phOf = x => x.ph || PHT[x.id] || ({money: 'bill', venue: 'venue', talent: 'final', mkt: 'vend', prod: 'vend'})[catOfTask(x.id, x.t)] || 'vend';
/* a project's steps: the standard ones it kept (e.pxhide removes), plus its own (e.pxc: {id, t, d, note, after}) */
function phL(e) { const h = e.pxhide || [], out = PH.filter(([k]) => !h.includes(k)).map(x => [...x, 0]);
  (e.pxc || []).forEach(c => { let a = c.after, i = out.findIndex(([k]) => k == a);
    for (let j = PH.findIndex(([k]) => k == a) - 1; i < 0 && j >= 0; j--) i = out.findIndex(([k]) => k == PH[j][0]);
    if (!a) i = -1; else if (i < 0) i = out.length - 1; i++; while (i < out.length && out[i][3]) i++; out.splice(i, 0, [c.id, c.t || 'New step', c.d || '', 1]); });
  return out; }
const stIx = e => Math.max(0, STAGES.indexOf(e.stage));
const propTotal = e => Math.round(fin(e).price);
const ppDue = (e, r) => r.due ? dt(r.due) : e.prop && e.prop.approved ? dt(e.prop.approved.at.slice(0, 10)) : TODAY;
/* the invoice plan: saved once anyone touches it; until then the standard plan from Settings */
function pp(e) { if (e.payplan) return e.payplan; const d = +cfg().dep || 50, ex = (e.invoices || []).filter(x => !x.void);
  if (ex.length) { const rows = ex.map(x => ({id: 'i' + x.id, label: x.kind == 'deposit' ? 'Deposit' : 'Invoice ' + x.no, amt: r2(invTot(x)), due: x.due || '', inv: x.id})), left = Math.round(propTotal(e) - rows.reduce((a, r) => a + r.amt, 0));
    return left > 1 ? [...rows, {id: 'bal', label: 'Balance', amt: left, due: iso(Math.max(TODAY, dt(e.date) - 14 * DAY))}] : rows; }
  return [{id: 'dep', label: 'Deposit', pct: d, due: ''}, ...(d < 100 ? [{id: 'bal', label: 'Balance', pct: 100 - d, due: iso(dt(e.date) - 14 * DAY)}] : [])]; }
const ppSave = e => { e.payplan = pp(e).map(r => ({...r})); return e.payplan; };
const ppAmt = (e, r) => r.amt != null && r.amt !== '' ? +r.amt : Math.round(propTotal(e) * (+r.pct || 0) / 100);
/* tasks the process adds by itself (they tick themselves); plan() merges them into every task list */
function planExtra(e) { const out = [], p = e.prop || {}, own = e.lead || roleOwner(e, 'money'), early = stIx(e) == 0;
  if (early || p.sent) out.push({id: 'x-prop', t: 'Send the proposal to the client', ph: 'prop', auto: 1, done: !!(p.sent || p.approved) || !early, due: dt(e.meet && e.meet.date || e.created || iso(TODAY)) + 2 * DAY, owner: own, autoOwn: true});
  if (p.sent && !p.approved && early) out.push({id: 'x-propfu', t: 'Follow up on the proposal', ph: 'ok', auto: 1, done: false, due: dt(p.sent) + 4 * DAY, owner: own, autoOwn: true});
  if (!TIX(e) && (p.approved || !early)) pp(e).forEach(r => { const inv = r.inv && (e.invoices || []).find(x => x.id == r.inv), a = ppAmt(e, r);
    if (a > 0) out.push({id: 'x-inv-' + r.id, t: `Invoice the client: ${r.label} (${$(a)})`, ph: 'bill', auto: 1, done: !!(inv && (inv.sent || invState(e, inv) == 'paid')), due: ppDue(e, r) - 3 * DAY, owner: roleOwner(e, 'money'), autoOwn: true}); });
  return out; }
function phState(e) { const f = fin(e), L = plan(e).list, it = e.items.filter(i => !i.fee && i.svc != 'Venue'), vi = e.items.find(i => i.svc == 'Venue'), v = V(e.venue), p = e.prop || {}, x = e.phx || {}, ix = stIx(e), days = Math.round((dt(e.date) - TODAY) / DAY);
  const open = k => L.filter(t => phOf(t) == k && !t.done), late = k => open(k).filter(t => t.state == 'late').length, nb = it.filter(i => i.status == 'booked').length;
  const base = {
    meet: [!!(e.meet && e.meet.done) || !!p.sent || ix >= 1, e.meet && e.meet.date ? 'Met ' + fmtS(dt(e.meet.date)) : e.meet && e.meet.text ? 'Notes added' : ix >= 1 || p.sent ? 'No notes saved' : 'Add notes or drop the transcript'],
    prop: [!!(p.sent || p.approved) || ix >= 1, p.sent ? 'Sent ' + fmtS(dt(p.sent)) + ' · ' + $(propTotal(e)) : e.items.length ? e.items.length + ' lines · ' + $(propTotal(e)) : 'Not started'],
    ok: [!!p.approved || ix >= 1, p.approved ? 'Approved' + (p.approved.by ? ' by ' + p.approved.by : '') + ' · ' + fmtS(dt(p.approved.at.slice(0, 10))) : ix >= 1 ? 'Contracted' : p.changes ? 'Client asked for changes' : p.sent ? 'Waiting for the client' : 'After the proposal goes out'],
    venue: [booked(e, 'Venue') === true, v ? v.name + (vi ? ' · ' + ({needed: 'not asked yet', requested: 'asked', quoted: 'quoted', booked: 'booked'})[vi.status] : '') : 'No venue yet'],
    vend: [it.length > 0 && nb == it.length, it.length ? `${nb} of ${it.length} booked` + (it.filter(i => i.status == 'requested').length ? ` · ${it.filter(i => i.status == 'requested').length} asked` : '') : 'No vendors on the list yet'],
    bill: [TIX(e) ? f.inn > 0 && days < 0 : f.price > 0 && f.due <= 0, TIX(e) ? 'Ticketed show · ' + $(f.inn) + ' in' : f.price ? `${$(f.inn)} of ${$(f.price)} paid` : 'No price yet'],
    final: [open('final').length == 0 && L.some(t => phOf(t) == 'final'), open('final').length ? open('final').length + ' to do' : 'Nothing yet'],
    show: [days < 0, days > 1 ? days + ' days to go' : days == 1 ? 'Tomorrow' : days == 0 ? 'Today' : 'Done'],
    wrap: [e.stage == 'Wrapped', f.owe > 0 ? $(f.owe) + ' still owed to vendors' : 'Pay vendors, thank-yous, close']};
  let now = ''; const out = {}, W = e.stage == 'Wrapped';
  phL(e).forEach(([k, , , c]) => { if (c) { const n = open(k).length, all = L.filter(t => phOf(t) == k).length, cc = (e.pxc || []).find(y => y.id == k) || {}; base[k] = [all > 0 && n == 0, n ? n + ' to do' : all ? 'All done' : cc.note ? 'Notes added' : 'Add tasks or notes']; }
    const [d, sum] = base[k], st = x[k] || (d || W ? 'done' : ''); out[k] = {st: st || (!now ? (now = k, 'now') : 'todo'), sum, late: late(k), open: open(k).length}; });
  return out; }
/* ---------- the Steps tab ---------- */
function procTab(e, f) { const s = phState(e), PH = phL(e), done = PH.filter(([k]) => ['done', 'skip'].includes(s[k].st)).length, nowK = (PH.find(([k]) => s[k].st == 'now') || [])[0];
  S.pxo = S.pxo || {}; const op = S.pxo[e.id] !== undefined ? S.pxo[e.id] : nowK, days = Math.round((dt(e.date) - TODAY) / DAY), gone = PHS.filter(([k]) => (e.pxhide || []).includes(k));
  const ban = e.stage == 'Wrapped' ? `<div class="px-over"><b>The show is over</b><span>Nothing left to do. The project stays here for the record; it has no open tasks and sends no reminders.</span><button class="sm ghost" data-pxreopen="${e.id}">Reopen</button></div>`
    : days < 0 ? `<div class="px-over due"><b>This show was ${fmtS(dt(e.date))}</b><span>If nothing is left to do, close it. Its tasks and reminders stop and it moves to the bottom of Projects.</span><button class="sm pri" data-pxwrap="${e.id}">The show is over</button></div>` : '';
  const addAfter = (PH.find(([k]) => k == (op || nowK)) || PH[PH.length - 2] || PH[0] || [''])[0];
  return `${ban}<div class="px-top"><div><b>${done == PH.length ? 'Every step is done' : 'Step ' + (PH.findIndex(([k]) => k == nowK) + 1) + ' of ' + PH.length + ' · ' + esc((PH.find(([k]) => k == nowK) || [, ''])[1])}</b><span>${done} done${PH.some(([k]) => s[k].late) ? ` · <em>${PH.reduce((a, [k]) => a + s[k].late, 0)} overdue</em>` : ''}</span></div>
   <div class="px-bar">${PH.map(([k, l]) => `<i class="${s[k].st}" title="${esc(l)}"></i>`).join('')}</div></div>
   ${PH.map(([k, l, d], n) => { const st = s[k], o = op == k;
    return `<section class="px ${st.st}${o ? ' open' : ''}" id="px-${k}"><button class="px-h" data-pxo="${k}" aria-expanded="${o}"><span class="px-n">${st.st == 'done' ? '✓' : st.st == 'skip' ? '–' : n + 1}</span>
     <span class="px-t"><b>${l}</b><span>${st.st == 'skip' ? 'Not needed for this project' : esc(st.sum)}${st.late ? ` · <em>${st.late} overdue</em>` : ''}</span></span>${st.open && !o ? `<span class="px-cnt">${st.open}</span>` : ''}<span class="px-chev" aria-hidden="true">›</span></button>
     ${o ? `<div class="px-b">${d ? `<p class="px-d">${esc(d)}</p>` : ''}${PXP[k] ? PXP[k](e, f) : pxOwn(e, k)}${pxTasks(e, k)}<div class="px-ft">${st.st == 'done' || st.st == 'skip' ? `<button class="sm ghost" data-pxst="${k}|">${(e.phx || {})[k] ? 'Reopen this step' : 'Done'}</button>` : `<button class="sm" data-pxst="${k}|done">Mark this step done</button><button class="sm ghost" data-pxst="${k}|skip">Not needed</button>`}${n < PH.length - 1 ? `<button class="sm ghost" data-pxo="${PH[n + 1][0]}">Next step ›</button>` : ''}<button class="sm ghost px-srm" data-pxsrm="${k}">Remove this step</button></div></div>` : ''}</section>`; }).join('')}
   <div class="px-steps"><form class="pxadd" data-pxsadd="1"><input name="t" placeholder="Add a step, e.g. Rehearsal or Site visit" required aria-label="New step name"><select name="a" aria-label="Where the step goes">${PH.map(([k, l]) => `<option value="${k}" ${k == addAfter ? 'selected' : ''}>after ${esc(l)}</option>`).join('')}<option value="">at the start</option></select><button class="sm" type="submit">Add step</button></form>
   ${gone.length ? `<div class="px-gone">Removed steps:${gone.map(([k, l]) => `<button class="sm ghost" data-pxsback="${k}">${esc(l)} · put back</button>`).join('')}</div>` : ''}</div>`; }
/* a step the team added: rename it, describe it, keep notes; its tasks sit under it like any step */
function pxOwn(e, k) { const c = (e.pxc || []).find(x => x.id == k) || {};
  return `<div class="px-g2"><div><label for="pc-t-${k}">Step name</label><input id="pc-t-${k}" data-pxcf="${k}|t" value="${esc(c.t || '')}"></div><div><label for="pc-d-${k}">What happens in this step</label><input id="pc-d-${k}" data-pxcf="${k}|d" value="${esc(c.d || '')}" placeholder="Optional"></div></div>
   <label for="pc-n-${k}">Notes</label><textarea id="pc-n-${k}" rows="3" data-pxcf="${k}|note" placeholder="Anything the team should know">${esc(c.note || '')}</textarea>`; }
function pxTasks(e, k) { const all = plan(e).list.filter(t => phOf(t) == k), hid = PLAN.filter(p => (e.thide || []).includes(p.id) && (PHT[p.id] || 'vend') == k);
  return `<div class="px-tasks"><div class="px-sh">Tasks<span>${all.filter(t => !t.done).length} open</span></div>
   ${all.map(t => `<div class="pxt ${t.done ? 'done' : ''} ${t.state}"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''} ${t.auto ? 'disabled' : ''} aria-label="Done: ${esc(t.t)}"><div class="pxt-t">${t.id == 'build' ? `<button type="button" class="pxt-go" data-pxbuild="${e.id}">${esc(t.t)} ›</button>` : `<b>${esc(t.t)}</b>`}<span>${t.auto ? 'Ticks itself · ' : ''}${t.state == 'late' ? '<em>was due</em> ' : ''}<input type="date" class="pxd" data-tdue="${t.id}" value="${iso(t.due)}" ${t.auto ? 'disabled' : ''} aria-label="Due date"></span></div>${ownSel(`data-town="${t.id}"`, t.owner)}${t.auto ? '<span class="pxt-x"></span>' : `<button class="ibtn pxt-x" data-pxtrm="${t.id}" aria-label="Remove task">✕</button>`}</div>`).join('') || '<p class="sm mut" style="margin:4px 0">No tasks in this step.</p>'}
   <form class="pxadd" data-pxadd="${k}"><input name="t" placeholder="Add a task to this step" required aria-label="New task"><input name="d" type="date" value="${iso(Math.min(dt(e.date), TODAY + 7 * DAY))}" aria-label="Due date">${ownSel('name="w"', '', 'Auto')}<button class="sm" type="submit">Add</button></form>
   ${hid.length ? `<button class="sm ghost" data-pxunhide="${k}">Show ${hid.length} removed standard task${hid.length > 1 ? 's' : ''}</button>` : ''}</div>`; }
function pxBuild(e) { const types = Object.keys(D.templates || {}), t = S.pxbt && D.templates[S.pxbt] ? S.pxbt : D.templates[e.type] ? e.type : types[0], rows = D.templates[t] || [], have = new Set(e.items.map(i => String(i.svc).toLowerCase())); let g0 = null;
  return `<form class="pxb" data-pxbuildf="${e.id}"><div class="pxb-h"><div><b>Standard list</b><span>Tick what this show needs and add it. You can change any line after.</span></div>
    <select data-pxbt aria-label="Which standard list">${types.map(x => `<option ${x == t ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
   ${rows.length ? `<div class="pxb-l">${rows.map(([sv, q, ct, nt, g], n) => { const on = have.has(String(sv).toLowerCase()), head = g && g !== g0 ? `<div class="pxb-g">${esc(g)}</div>` : ''; g0 = g;
     return head + `<label class="pxb-r ${on ? 'on' : ''}"><input type="checkbox" name="b" value="${n}" ${on ? 'disabled' : 'checked'}><span><b>${esc(sv)}</b>${q === 'guests' ? ' <em>per guest</em>' : ''}${nt ? `<small>${esc(nt)}</small>` : ''}</span><i>${on ? 'On this show' : ct ? esc(ct) : 'No price yet'}</i></label>`; }).join('')}</div>` : '<p class="mut">This list is empty. Add lines to it under Standard lists.</p>'}
   <div class="row px-act"><button class="sm pri" type="submit">Add ticked lines to this show</button><button class="sm" type="button" data-pxbedit="${esc(t)}">Edit this list</button>${e.items.filter(i => !i.fee).length ? `<button class="sm ghost" type="button" data-pxbuild="${e.id}">Close</button>` : ''}</div></form>`; }
const pub = k => !!(S.pub && S.pub[k]);
const PXP = {
  meet(e) { const m = e.meet || {}, ai = m.ai, busy = S.pxBusy == e.id;
    return `<div class="px-g2"><div><label for="pm-date">Meeting date</label><input id="pm-date" type="date" data-pxf="meet.date" value="${esc(m.date || '')}"></div><div><label for="pm-who">Who was there</label><input id="pm-who" data-pxf="meet.who" value="${esc(m.who || '')}" placeholder="e.g. Client, Moshe, Ilan"></div></div>
     <div class="tdrop" data-tdrop="${e.id}"><label for="pm-text">Notes or transcript</label><textarea id="pm-text" rows="6" data-pxf="meet.text" placeholder="Paste the notes or transcript here, or drop a file on this box: a transcript (.txt, .docx, .vtt), a PDF, or a recording.">${esc(m.text || '')}</textarea>
      <div class="row px-act"><button class="sm" type="button" data-pxpick="${e.id}">Choose a file</button><input type="file" id="pm-file" hidden accept=".txt,.vtt,.srt,.md,.docx,.pdf,audio/*,video/*,.m4a,.mp3,.wav,.mp4,.mov">
      <button class="sm pri" type="button" data-pxai="${e.id}" ${busy || !(m.text || m.pdf) ? 'disabled' : ''}>${busy ? 'Writing the proposal…' : '✦ Write the proposal from this'}</button>${m.pdf ? `<span class="chip">${esc(m.pdf.name)} <button class="ibtn" data-pxpdfrm aria-label="Remove PDF">✕</button></span>` : ''}</div>
      ${S.pub && !pub('ai') ? '<p class="sm mut" style="margin:6px 0 0">The proposal writer switches on once the AI key is added on the server. You can still build the proposal by hand in step 2.</p>' : ''}</div>
     ${ai ? aiReview(e, ai) : ''}`; },
  prop(e, f) { const p = e.prop || {}, lines = e.items.filter(i => !i.hide), tot = propTotal(e), sh = p.prices !== false;
    return `<label for="pp-intro">Opening note to the client</label><textarea id="pp-intro" rows="4" data-pxf="prop.intro" placeholder="Thank you for meeting with us. Here is what we have planned for your event…">${esc(p.intro || '')}</textarea>
     <div class="px-sh" style="margin-top:14px">What's included<span>${lines.length} lines</span></div>
     ${lines.map(i => `<div class="pl"><div class="pl-t"><input data-pxi="label|${i.id}" value="${esc(i.label || i.svc)}" aria-label="Line name"><input data-pxi="desc|${i.id}" value="${esc(i.desc || '')}" placeholder="What the client gets (optional)" class="pl-d" aria-label="Description"></div>
       <input type="text" inputmode="decimal" data-price="${i.id}" value="${i.price != null && i.price !== '' ? moneyIn(i.price) : ''}" placeholder="${moneyIn(Math.round(sell(e, i))) || 'Price'}" class="pl-p" aria-label="Client price"><button class="ibtn" data-rm="${i.id}" aria-label="Remove line">✕</button></div>`).join('') || '<p class="sm mut">Nothing on the proposal yet.</p>'}
     <div class="row px-act"><select id="pp-svc" aria-label="Add a line">${['Venue', ...services()].filter((x, i, a) => a.indexOf(x) == i).map(s => `<option>${esc(s)}</option>`).join('')}</select><input id="pp-new" placeholder="or type any line" style="width:170px" aria-label="New line"><button class="sm" data-pxline="${e.id}">Add line</button>${e.items.length ? '' : `<button class="sm" data-act="fill">Start from the ${esc(e.type)} standard list</button>`}</div>
     <div class="pl-tot"><div><span>Total for the client</span><b>${$(tot)}</b>${+e.contract > 0 && Math.round(f.lines) != Math.round(+e.contract) ? `<small>Package price · the lines add up to ${$(f.lines)}</small>` : ''}</div>
      <div><label for="pp-pkg">Package price (optional)</label><input id="pp-pkg" type="text" inputmode="decimal" data-pxf="contract" value="${+e.contract > 0 ? moneyIn(e.contract) : ''}" placeholder="Use the lines"></div></div>
     <label class="chk" style="font-weight:500"><input type="checkbox" data-pxb="prop.prices" ${sh ? 'checked' : ''}> Show the price of each line to the client</label>
     <div class="row px-act"><button class="pri" data-pxsend="${e.id}" ${lines.length ? '' : 'disabled'}>${p.sent ? 'Send it again' : 'Email the proposal to the client'}</button><button class="sm" data-go="client-${e.id}">Preview what the client sees</button></div>
     <p class="sm mut">${p.sent ? `Sent ${fmtS(dt(p.sent))}${p.sentTo ? ' to ' + esc(p.sentTo) : ''}.` : e.email ? 'Goes to ' + esc(e.email) + '.' : '<span style="color:var(--amb);font-weight:600">No client email yet: add it on the Details tab.</span>'} ${pub('approve') ? 'The email has a private link where the client can approve with one tap.' : 'The email lists every line and the total; the client replies to approve.'}</p>`; },
  ok(e) { const p = e.prop || {}, ctr = (e.files || []).filter(x => x.kind == 'Contract');
    return `${p.approved ? `<div class="px-ok"><b>Approved${p.approved.by ? ' by ' + esc(p.approved.by) : ''}</b><span>${fmtS(dt(p.approved.at.slice(0, 10)))} · ${p.approved.via == 'link' ? 'through the client link' : 'marked by the team'}${p.approved.note ? ' · “' + esc(p.approved.note) + '”' : ''}</span><button class="sm ghost" data-pxunok="${e.id}">Undo</button></div>`
      : p.sent ? `<p>Sent ${fmtS(dt(p.sent))}. Waiting for ${esc(evars(e).client)}.</p>` : '<p class="mut">Send the proposal first (step 2).</p>'}
     ${p.changes && !p.approved ? `<div class="px-warn"><b>The client asked for changes</b><span>${esc(p.changes.note || '')}${p.changes.by ? ' · ' + esc(p.changes.by) : ''}, ${fmtS(dt(p.changes.at.slice(0, 10)))}</span></div>` : ''}
     ${p.approved ? '' : `<form class="row px-act" data-pxokf="${e.id}"><input name="by" value="${esc(e.contact || '')}" placeholder="Who approved" aria-label="Who approved" style="width:180px"><button class="sm pri" type="submit">Mark approved</button>${p.sent ? `<button class="sm" type="button" data-pxnudge="${e.id}">Email a reminder</button>` : ''}</form>`}
     <div class="px-sh" style="margin-top:12px">Signed contract</div>${ctr.length ? ctr.map(x => `<div class="sm">✓ ${esc(x.name)}</div>`).join('') : '<p class="sm mut" style="margin:0">Drop the signed contract anywhere on this page and it is filed here.</p>'}
     ${p.approved || stIx(e) >= 1 ? '' : '<p class="sm mut">Approving moves the project to Contracted, locks the total, and starts the invoice plan.</p>'}`; },
  venue(e) { const vi = e.items.find(i => i.svc == 'Venue'), v = V(e.venue), ph = vi && phoneOf(vi), mail = vi && mailOf(vi);
    const near = D.venues.filter(x => x.id != e.venue && (x.area == e.area || !AREAS.includes(e.area) || e.area == 'Location to confirm') && !/Ruled out/.test(x.st || '')).slice(0, 4);
    return `${vi ? `<div class="pv"><div><b>${v ? esc(v.name) : 'Pick a venue'}</b><span>${v ? esc([v.area, v.cap && v.cap.length < 30 ? v.cap : '', v.ct && !/unknown/i.test(v.ct) ? v.ct : ''].filter(Boolean).join(' · ')) : ''}</span></div>${stamp(vi.status)}</div>
      <div class="row px-act"><select data-vend="${vi.id}" aria-label="Venue"><option value="">Choose a venue</option>${D.venues.slice().sort((a, b) => (b.area == e.area) - (a.area == e.area)).map(x => `<option value="${x.id}" ${x.id == vi.vendor ? 'selected' : ''}>${esc(x.name)}${x.area == e.area ? ' ★' : ' · ' + esc(x.area)}</option>`).join('')}</select>
      ${v && vi.status == 'needed' && mail ? `<button class="sm" data-ask="${vi.id}">Email to ask about the date</button>` : ''}${v && ph && vi.status != 'booked' ? `<button class="sm" data-wa="${vi.id}">WhatsApp</button>` : ''}${v && vi.status != 'booked' ? `<button class="sm pri" data-book="${vi.id}">Book the venue</button>` : ''}</div>
      ${v && !mail && !ph ? '<p class="sm mut">No email or phone for this venue yet: add it in the Directory.</p>' : ''}`
      : `<p class="mut">This project has no venue line.</p><button class="sm" data-pxvenue="${e.id}">Add a venue</button>`}
     ${vi && !v && near.length ? `<div class="px-sh" style="margin-top:12px">Venues in ${esc(e.area)}</div>${near.map(x => `<div class="pv sm"><div><b>${esc(x.name)}</b><span>${esc([x.cap && x.cap.length < 30 ? x.cap : '', x.pr && x.pr.length < 30 ? x.pr : ''].filter(Boolean).join(' · '))}</span></div><button class="sm" data-vpick="${x.id}">Use</button></div>`).join('')}` : ''}
     ${e.vcmp ? '<button class="sm ghost" data-tab="vopts">Compare venue options ›</button>' : ''}`; },
  vend(e) { const it = e.items.filter(i => !i.fee && i.svc != 'Venue'), nb = it.filter(i => i.status == 'booked').length, need = it.filter(i => i.vendor && i.status == 'needed').length,
     tot = it.reduce((a, i) => a + icost(i), 0), nop = it.filter(i => !icost(i)).length;
    return `${S.pxbuild == e.id || !e.items.filter(i => !i.fee).length ? pxBuild(e) : `<div class="px-tot"><span>Vendor costs <b>${$(tot)}</b>${nop ? ` · <em>${nop} line${nop > 1 ? 's' : ''} without a price</em>` : ''}</span><button class="sm" data-pxbuild="${e.id}">Standard list</button></div>`}
     ${it.length ? `<div class="px-prog"><i style="width:${Math.round(nb / it.length * 100)}%"></i></div>` : ''}
     ${need > 1 ? `<div class="askbar" style="margin:0 0 10px"><span>${need} vendors picked but not asked yet</span><button class="sm pri" data-act="askall">Send requests</button></div>` : ''}
     ${it.filter(i => i.status != 'booked').map(i => { const pool = D.vendors.filter(v => v.svc == catOf(i.svc) || v.id == i.vendor).sort((a, b) => (b.area == e.area) - (a.area == e.area)), ph = phoneOf(i), w = C(i.vendor);
      return `<div class="pvr"><div class="pvr-t"><b>${esc(i.svc)}${i.qty > 1 ? ' ×' + i.qty : ''}</b><select data-vend="${i.id}" class="${i.vendor || i.vname ? '' : 'empty'}" aria-label="Vendor for ${esc(i.svc)}"><option value="">${i.vname && !i.vendor ? esc(i.vname) : 'Pick a vendor'}</option>${pool.map(v => `<option value="${v.id}" ${v.id == i.vendor ? 'selected' : ''}>${esc(v.name)}${v.area == e.area ? ' ★' : ''}</option>`).join('')}</select></div>
       <div class="pvr-s"><input type="text" inputmode="decimal" class="pvr-c" data-cost="${i.id}" value="${i.cost ? moneyIn(i.cost) : ''}" placeholder="${i.est ? '~' + moneyIn(i.est) : 'Cost $'}" aria-label="Cost for ${esc(i.svc)}">${stamp(i.status)}${i.status == 'booked' ? `${i.vconf ? '<span class="sm ok">confirmed</span>' : ''}${w && !w.w9 ? '<span class="sm amb">no W-9</span>' : ''}` : ''}</div>
       <div class="pvr-a">${i.vendor && i.status == 'needed' && mailOf(i) ? `<button class="sm" data-ask="${i.id}">Ask</button>` : ''}${ph && i.status != 'booked' ? `<button class="sm" data-wa="${i.id}">WhatsApp</button>` : ''}${(i.vendor || i.vname) && i.status != 'booked' ? `<button class="sm pri" data-book="${i.id}">Book</button>` : ''}${i.status == 'booked' && S.pub ? `<button class="sm" data-vlink="${i.id}" title="Link where the vendor confirms and uploads a W-9">Confirm link</button>` : ''}<button class="ibtn" data-rm="${i.id}" aria-label="Remove ${esc(i.svc)}">✕</button></div></div>`; }).join('') || (it.length ? '<p class="sm" style="color:var(--grn);font-weight:600">Every vendor is booked.</p>' : '<p class="mut">No vendors on the list yet.</p>')}
     ${nb ? `<details class="pvb"><summary>${nb} booked</summary>${it.filter(i => i.status == 'booked').map(i => { const w = C(i.vendor); return `<div class="pv sm"><div><b>${esc(i.svc)}</b><span>${esc(w ? w.name : i.vname || '')}${i.vconf ? ' · confirmed' : ''}${w && !w.w9 ? ' · no W-9 yet' : ''}</span></div><div class="row" style="gap:6px"><input type="text" inputmode="decimal" class="pvr-c" data-cost="${i.id}" value="${i.cost ? moneyIn(i.cost) : ''}" placeholder="${i.est ? '~' + moneyIn(i.est) : 'Cost $'}" aria-label="Cost for ${esc(i.svc)}">${S.pub ? `<button class="sm" data-vlink="${i.id}">Confirm link</button>` : ''}<button class="ibtn" data-rm="${i.id}" aria-label="Remove ${esc(i.svc)}">✕</button></div></div>`; }).join('')}</details>` : ''}
     <div class="row px-act"><select id="pv-svc" aria-label="Add a vendor line">${services().map(s => `<option>${esc(s)}</option>`).join('')}</select><button class="sm" data-pxsvc="${e.id}">Add</button><button class="sm ghost" data-tab="items">Full vendor table ›</button></div>`; },
  bill(e, f) { if (TIX(e)) return `<p>Ticketed show: money comes in through ticket sales. ${$(f.inn)} in so far.</p><button class="sm ghost" data-tab="money">Money ›</button>`;
    const rows = pp(e), tot = propTotal(e), sum = rows.reduce((a, r) => a + ppAmt(e, r), 0);
    return `<div class="pb-s"><div><small>Total</small><b>${$(tot)}</b></div><div><small>Paid</small><b>${$(f.inn)}</b></div><div><small>Balance</small><b class="${f.due > 0 ? 'owe' : ''}">${$(f.due)}</b></div></div>
     ${rows.map(r => { const inv = r.inv && (e.invoices || []).find(x => x.id == r.inv), st = inv && invState(e, inv), a = ppAmt(e, r);
      return `<div class="pbr"><div class="pbr-t"><input data-ppf="label|${r.id}" value="${esc(r.label)}" aria-label="Payment name"><span class="sm mut">${r.amt != null && r.amt !== '' ? '' : (+r.pct || 0) + '% · '}${$(a)}</span></div>
       <input class="pbr-a" data-ppf="amt|${r.id}" value="${r.amt != null && r.amt !== '' ? moneyIn(r.amt) : (+r.pct || 0) + '%'}" aria-label="Amount or percent" title="An amount, or a percent of the total like 50%">
       <div class="pbr-d"><input type="date" data-ppf="due|${r.id}" value="${esc(r.due || '')}" aria-label="Due date"><span class="sm mut">${r.due ? '' : 'when approved'}</span></div>
       <div class="pbr-x">${inv ? `<span class="stamp ${INVST[st][1]}">${esc(inv.no)} · ${INVST[st][0]}</span>${st == 'draft' ? `<button class="sm pri" data-invmail="${inv.id}">Send</button>` : st != 'paid' && st != 'void' ? `<button class="sm" data-pxpay="${inv.id}">Record payment</button>` : ''}<button class="sm ghost" data-invpdf="${inv.id}">PDF</button>`
        : `<button class="sm ${a > 0 ? 'pri' : ''}" data-ppinv="${r.id}" ${a > 0 ? '' : 'disabled'}>Create invoice</button><button class="ibtn" data-pprm="${r.id}" aria-label="Remove payment">✕</button>`}</div></div>`; }).join('')}
     <div class="row px-act"><button class="sm" data-ppadd="${e.id}">Add a payment</button><button class="sm ghost" data-tab="billing">All invoices ›</button></div>
     ${tot && Math.abs(sum - tot) > 1 ? `<p class="sm" style="color:var(--amb);font-weight:600">The plan adds up to ${$(sum)}, the total is ${$(tot)}.</p>` : ''}
     <p class="sm mut">Each payment becomes a task three days before it is due, for ${esc((M(roleOwner(e, 'money')) || {name: 'the money person'}).name)}. Unpaid invoices get reminders by themselves (Inbox).</p>`; },
  final(e) { const nb = e.items.filter(i => i.status == 'booked' && mailOf(i)).length;
    return `<div class="row px-act" style="margin-top:0"><button class="sm" data-pxfinal="${e.id}">Email final details to the client</button><button class="sm" data-tab="ros">Run of show ›</button>${nb ? `<button class="sm" data-act="ros-mail">Send the schedule to ${nb} vendor${nb > 1 ? 's' : ''}</button>` : ''}</div>`; },
  show(e) { const n = Object.keys(e.checkin || {}).length, b = e.items.filter(i => i.status == 'booked' && !i.fee).length;
    return `<div class="row px-act" style="margin-top:0"><button class="sm pri" data-go="show-${e.id}">Open show day</button>${n ? `<span class="sm mut">${n} of ${b} vendors checked in</span>` : ''}</div>`; },
  wrap(e, f) { const owe = e.items.filter(i => !i.fee && icost(i) - paidTo(e, i) > .5);
    return `${owe.length ? `<div class="px-sh">Still to pay<span>${$(f.owe)}</span></div>${owe.map(i => `<div class="pv sm"><div><b>${esc(who(i) ? who(i).name : i.vname || i.svc)}</b><span>${esc(i.svc)}</span></div><b>${$(icost(i) - paidTo(e, i))}</b></div>`).join('')}<button class="sm ghost" data-tab="money">Record payments ›</button>` : '<p class="mut">Every vendor is paid.</p>'}
     ${e.stage != 'Wrapped' ? `<div class="row px-act"><button class="sm pri" data-pxwrap="${e.id}">Close the project</button></div>` : '<p class="sm mut">This project is wrapped.</p>'}`; }};
/* ---------- AI proposal draft: review before anything changes ---------- */
const aiEmpty = (e, k) => !e[k] || (k == 'guests' && !+e.guests) || (k == 'date' && e.dateTbc) || (k == 'area' && e.area == 'Location to confirm');
const AIF = [['date', 'Date'], ['guests', 'Guests'], ['contact', 'Contact'], ['email', 'Email'], ['phone', 'Phone'], ['client', 'Client'], ['area', 'Area'], ['type', 'Event type']];
function aiReview(e, a) { const ev = a.event || {}, have = new Set(e.items.map(i => i.svc.toLowerCase())), S0 = S.aiPick || (S.aiPick = {});
  const flds = AIF.filter(([k]) => ev[k] && String(ev[k]) != String(e[k] || '') && !(k == 'guests' && !+ev[k]) && !(k == 'area' && !AREAS.includes(ev[k])) && !(k == 'type' && !TYPES.includes(ev[k])));
  const ck = (id, def) => `<input type="checkbox" data-aip="${id}" ${(S0[id] !== undefined ? S0[id] : def) ? 'checked' : ''}>`;
  return `<div class="air"><div class="air-h"><b>✦ Proposal draft from the meeting</b><span>Tick what to keep, then add it to the project. Nothing changes until you do.</span></div>
   ${a.summary ? `<p>${esc(a.summary)}</p>` : ''}
   ${flds.length ? `<div class="px-sh">Details we heard</div>${flds.map(([k, l]) => `<label class="air-r">${ck('f.' + k, aiEmpty(e, k))}<span><b>${l}</b> ${esc(k == 'date' ? fmtD(ev[k]).full : ev[k])}${e[k] && !(k == 'guests' && !+e.guests) ? ` <em>· now ${esc(k == 'date' ? fmtD(e.date).full + (e.dateTbc ? ' (to confirm)' : '') : e[k])}</em>` : ''}</span></label>`).join('')}` : ''}
   ${(a.lines || []).length ? `<div class="px-sh">Proposal lines</div>${a.lines.map((x, n) => `<label class="air-r">${ck('l.' + n, !have.has(String(x.svc).toLowerCase()))}<span><b>${esc(x.svc)}${x.qty > 1 ? ' ×' + x.qty : ''}</b> ${esc(x.desc || '')}${avgCost(x.svc, +ev.guests || e.guests, x.qty) ? ` <em>· about ${$(avgCost(x.svc, +ev.guests || e.guests, x.qty))}</em>` : ''}${have.has(String(x.svc).toLowerCase()) ? ' <em>· already on the list</em>' : ''}</span></label>`).join('')}` : ''}
   ${a.intro ? `<div class="px-sh">Opening note</div><label class="air-r">${ck('intro', !(e.prop && e.prop.intro))}<span>${esc(a.intro)}</span></label>` : ''}
   ${(a.tasks || []).length ? `<div class="px-sh">Tasks</div>${a.tasks.map((x, n) => `<label class="air-r">${ck('t.' + n, true)}<span><b>${esc(x.t)}</b>${M(roleOwnerFor(e, x.role)) ? ' <em>· ' + esc(M(roleOwnerFor(e, x.role)).name) + '</em>' : ''}</span></label>`).join('')}` : ''}
   ${(a.questions || []).length ? `<div class="px-sh">Still to ask the client</div><label class="air-r">${ck('q', true)}<span>${a.questions.map(esc).join('<br>')}<br><em>Saved as a note and a task</em></span></label>` : ''}
   <div class="row px-act"><button class="pri sm" data-aiuse="${e.id}">Add to the project</button><button class="sm ghost" data-aino="${e.id}">Discard the draft</button></div></div>`; }
const roleOwnerFor = (e, r) => roleOwner(e, ['money', 'venue', 'prod', 'talent', 'mkt'].includes(r) ? r : 'prod');
function avgCost(svc, guests, qty) { const k = String(svc || '').toLowerCase(); let best = 0;
  Object.keys(D.templates || {}).some(t => (D.templates[t] || []).some(([s, q, ct]) => { if (String(s).toLowerCase() != k || !ct || !rng(ct).has) return false; best = rng(ct).mid * (q === 'guests' ? +guests || 0 : +qty || 1); return true; }));
  if (!best) { const pool = D.vendors.filter(v => String(catOf(svc)).toLowerCase() == String(v.svc).toLowerCase() && v.price); if (pool.length) best = pool.reduce((a, v) => a + v.price, 0) / pool.length * (+qty || 1); }
  return Math.round(best); }
function aiUse(e) { const a = e.meet && e.meet.ai; if (!a) return; const P = S.aiPick || {}, on = (id, def) => P[id] !== undefined ? P[id] : def, ev = a.event || {}, have = new Set(e.items.map(i => i.svc.toLowerCase())); let n = 0;
  AIF.forEach(([k]) => { if (!ev[k] || !on('f.' + k, aiEmpty(e, k))) return; if (k == 'area' && !AREAS.includes(ev[k])) return; if (k == 'type' && !TYPES.includes(ev[k])) return; if (k == 'date' && !/^\d{4}-\d\d-\d\d$/.test(ev[k])) return; e[k] = k == 'guests' ? +ev[k] : ev[k]; if (k == 'date') delete e.dateTbc; });
  (a.lines || []).forEach((x, i) => { if (!x.svc || !on('l.' + i, !have.has(String(x.svc).toLowerCase()))) return;
    const ex = e.items.find(y => y.svc.toLowerCase() == String(x.svc).toLowerCase()); if (ex) { if (x.desc && !ex.desc) ex.desc = x.desc; return; }
    e.items.push({id: uid(), svc: x.svc, desc: x.desc || '', qty: Math.max(1, +x.qty || 1), vendor: '', cost: 0, est: avgCost(x.svc, e.guests, x.qty) || 0, status: 'needed'}); n++; });
  if (a.intro && on('intro', !(e.prop && e.prop.intro))) (e.prop = e.prop || {}).intro = a.intro;
  (a.tasks || []).forEach((x, i) => { if (!x.t || !on('t.' + i, true)) return; const id = 'c' + uid(), d = +x.days > 0 ? Math.max(TODAY + DAY, dt(e.date) - x.days * DAY) : TODAY + 3 * DAY;
    (e.custom = e.custom || []).push({id, t: x.t, date: iso(Math.min(d, dt(e.date))), ph: ['money'].includes(x.role) ? 'bill' : x.role == 'venue' ? 'venue' : ''}); const o = roleOwnerFor(e, x.role); if (o) (e.towners = e.towners || {})[id] = o; });
  if ((a.questions || []).length && on('q', true)) { e.notes.push({id: uid(), t: 'Still to ask the client:\n' + a.questions.map(q => '• ' + q).join('\n'), by: 'Meeting draft'});
    const id = 'c' + uid(); (e.custom = e.custom || []).push({id, t: 'Ask the client the open questions (see Notes)', date: iso(Math.min(TODAY + 2 * DAY, dt(e.date))), ph: 'prop'}); }
  if (a.venueIdea && !e.venue) e.notes.push({id: uid(), t: 'Venue idea from the meeting: ' + a.venueIdea, by: 'Meeting draft'});
  e.meet.done = true; e.meet.used = new Date().toISOString(); delete e.meet.ai; S.aiPick = {}; (S.pxo = S.pxo || {})[e.id] = 'prop'; save(); render(); toast(n ? n + ' lines added. The proposal is ready to look over.' : 'Added to the project'); }
/* ---------- reading what was dropped: text, Word, PDF, or a recording ---------- */
async function docxText(file) { const b = new Uint8Array(await file.arrayBuffer()), dv = new DataView(b.buffer); let p = b.length - 22;
  while (p > 0 && dv.getUint32(p, true) != 0x06054b50) p--; let c = dv.getUint32(p + 16, true); const n = dv.getUint16(p + 10, true);
  for (let k = 0; k < n; k++) { const m = dv.getUint16(c + 10, true), sz = dv.getUint32(c + 20, true), nl = dv.getUint16(c + 28, true), el = dv.getUint16(c + 30, true), cl = dv.getUint16(c + 32, true), off = dv.getUint32(c + 42, true), name = new TextDecoder().decode(b.slice(c + 46, c + 46 + nl));
    if (name == 'word/document.xml') { const s = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = b.slice(s, s + sz);
      const xml = m == 0 ? new TextDecoder().decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/\n{3,}/g, '\n\n').trim(); }
    c += 46 + nl + el + cl; }
  throw new Error('no text'); }
const vttClean = t => /^WEBVTT|-->/.test(t) ? t.replace(/^WEBVTT.*$/m, '').replace(/^\d+\s*$/gm, '').replace(/^[\d:.,]+ --> [\d:.,]+.*$/gm, '').replace(/\n{2,}/g, '\n').trim() : t;
async function deskCall(action, body) { const s = LIVE && SB ? (await SB.auth.getSession()).data.session : null;
  const r = await fetch(CFG.url + '/functions/v1/desk?action=' + action, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + (s ? s.access_token : ''), apikey: CFG.key}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({})); if (!j.ok) throw new Error(j.error || 'The server did not answer'); return j; }
async function meetFile(e, file) { const n = file.name.toLowerCase(), m = e.meet = e.meet || {};
  try {
    if (/^(audio|video)\//.test(file.type) || /\.(m4a|mp3|wav|aac|mp4|mov|webm|ogg)$/.test(n)) {
      if (!LIVE || !ME) return toast('Recordings work in the signed-in app');
      if (!pub('stt')) return toast('Recordings switch on once the transcription key is added. For now, use the transcript from Zoom, Otter or your phone recorder.');
      if (file.size > 200 * 1024 * 1024) return toast('That recording is over 200 MB');
      S.pxBusy = e.id; render(); setStatus('Uploading the recording…', 'busy');
      const path = 'events/' + e.id + '/' + uid() + '-' + file.name.replace(/[^\w.\- ]+/g, '_').slice(-80), up = await SB.storage.from('files').upload(path, file, {contentType: file.type || 'application/octet-stream'});
      if (up.error) throw new Error('Upload failed');
      (e.files = e.files || []).unshift({id: uid(), name: 'Meeting recording · ' + file.name, path, size: file.size, kind: 'Other', by: ME.id, at: iso(TODAY)});
      setStatus('Turning the recording into text…', 'busy'); const j = await deskCall('transcribe', {path});
      m.text = (m.text ? m.text + '\n\n' : '') + j.text; m.date = m.date || iso(TODAY); save(); setStatus('', ''); toast('Transcript ready'); return;
    }
    if (/\.pdf$/.test(n) || file.type == 'application/pdf') { if (file.size > 20 * 1024 * 1024) return toast('That PDF is over 20 MB');
      const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
      S.pdf = S.pdf || {}; S.pdf[e.id] = b64; m.pdf = {name: file.name}; save(); toast('PDF ready: press Write the proposal'); return; }
    const t = /\.docx$/.test(n) ? await docxText(file) : vttClean(await file.text());
    if (!t.trim()) return toast('That file has no text in it');
    m.text = (m.text ? m.text + '\n\n' : '') + t.trim(); m.date = m.date || iso(TODAY); save(); toast('Transcript added');
  } catch (x) { toast(/\.doc$/.test(n) ? 'Save old Word files as .docx or PDF first' : (x && x.message) || 'Could not read that file'); setStatus('', ''); }
  finally { if (S.pxBusy == e.id) S.pxBusy = ''; render(); } }
async function aiDraft(e) { const m = e.meet || {}; if (!LIVE || !ME) return toast('The proposal writer works in the signed-in app');
  if (!pub('ai')) return toast('The proposal writer switches on once the AI key is added on the server');
  const pdf = m.pdf && S.pdf && S.pdf[e.id]; if (m.pdf && !pdf && !m.text) return toast('Drop the PDF again (it is not kept after a reload)');
  S.pxBusy = e.id; render();
  try { const j = await deskCall('proposal', {text: String(m.text || '').slice(0, 400000), pdf: pdf || '', ctx: {today: iso(TODAY), name: e.name, type: e.type, date: e.date, guests: e.guests || 0, client: e.client, area: e.area,
      types: TYPES, areas: AREAS, services: ['Venue', ...services(), ...Object.values(D.templates || {}).flat().map(r => r[0])].filter((x, i, a) => x && a.indexOf(x) == i), who: m.who || ''}});
    m.ai = j.draft; m.aiAt = new Date().toISOString(); S.aiPick = {}; save(); toast('Draft ready: look it over below');
  } catch (x) { toast((x && x.message) || 'The proposal writer did not answer'); }
  finally { S.pxBusy = ''; render(); } }
/* ---------- proposal: email, approval ---------- */
function propText(e) { const sh = (e.prop || {}).prices !== false;
  return e.items.filter(i => !i.hide).map(i => '• ' + (i.label || i.svc) + (i.desc ? ': ' + i.desc : '') + (sh && sell(e, i) > 0 ? ' · ' + $(sell(e, i)) : '')).join('\n'); }
function propView(e) { const p = e.prop; if (!p || !(p.sent || p.approved)) return null; const sh = p.prices !== false;
  return {intro: p.intro || '', prices: sh, total: propTotal(e), sent: p.sent || '', approved: p.approved || null, changes: p.changes || null,
    lines: e.items.filter(i => !i.hide).map(i => ({t: i.label || i.svc, desc: i.desc || '', amt: sh ? Math.round(sell(e, i)) : 0}))}; }
function sendProp(e) { const p = e.prop = e.prop || {}, wasSent = p.sent; p.sent = iso(TODAY); p.sentTo = e.email || ''; delete p.changes;
  const link = pub('approve') ? shareClient(e) : '', t = cfg().tpl.prop;
  const v = {...evars(e), total: $(propTotal(e)), intro: (p.intro || '').trim(),
    details: link ? 'You can see everything and approve it on your private page:\n' + link : 'What is included:\n' + propText(e) + '\n\nReply to this email to approve, or tell us what you would like changed.'};
  compose(e.email || '', fill(t.su, v), fill(t.body, v)); logMail(e, 'prop', e.email || '', fill(t.su, v)); save(); render(); if (!wasSent) toast('Proposal marked as sent'); }
function approve(e, by, via) { const p = e.prop = e.prop || {}; p.approved = {at: new Date().toISOString(), by: by || '', via: via || 'team'}; delete p.changes;
  if (stIx(e) == 0) e.stage = 'Contracted'; if (!(+e.contract > 0)) e.contract = propTotal(e); if (!e.payplan) ppSave(e);
  e.notes.push({id: uid(), t: 'Proposal approved' + (by ? ' by ' + by : '') + ' · total ' + $(+e.contract), by: (ME && ME.name) || 'Team'}); (S.pxo = S.pxo || {})[e.id] = 'venue'; }
/* ---------- events ---------- */
document.addEventListener('click', ev => { const b = ev.target.closest('[data-pxo],[data-pxst],[data-pxtrm],[data-pxunhide],[data-pxpick],[data-pxai],[data-pxpdfrm],[data-aiuse],[data-aino],[data-pxline],[data-pxsend],[data-pxunok],[data-pxnudge],[data-pxvenue],[data-pxsvc],[data-ppinv],[data-pprm],[data-ppadd],[data-pxpay],[data-pxfinal],[data-pxwrap],[data-pxreopen],[data-pxsrm],[data-pxsback],[data-act="askall"]'); if (!b) return;
  const e = cur(); if (!e) return; const d = b.dataset; ev.preventDefault(); ev.stopPropagation();
  if (d.pxo !== undefined) { S.pxo = S.pxo || {}; const was = S.pxo[e.id] !== undefined ? S.pxo[e.id] : (phL(e).find(([k]) => phState(e)[k].st == 'now') || [])[0]; S.pxo[e.id] = was == d.pxo && b.classList.contains('px-h') ? '' : d.pxo; render();
    const el = document.getElementById('px-' + d.pxo); if (el && !b.classList.contains('px-h')) el.scrollIntoView({behavior: 'smooth', block: 'start'}); return; }
  if (d.pxst !== undefined) { const [k, v] = d.pxst.split('|'); e.phx = e.phx || {}; if (v) e.phx[k] = v; else delete e.phx[k];
    if (v == 'done' && k == 'meet') (e.meet = e.meet || {}).done = true; if (!v && k == 'meet' && e.meet) e.meet.done = false;
    if (v) { const L = phL(e), i = L.findIndex(([x]) => x == k); (S.pxo = S.pxo || {})[e.id] = (L[i + 1] || [])[0] || ''; } save(); render(); return; }
  if (d.pxtrm) { if (S.pxAsk != d.pxtrm) { S.pxAsk = d.pxtrm; setTimeout(() => S.pxAsk = '', 4000); return toast('Press ✕ again to remove this task'); }
    if (PLAN.some(p => p.id == d.pxtrm)) e.thide = [...new Set([...(e.thide || []), d.pxtrm])]; else e.custom = (e.custom || []).filter(c => c.id != d.pxtrm);
    S.pxAsk = ''; save(); render(); toast('Task removed'); return; }
  if (d.pxunhide) { e.thide = (e.thide || []).filter(id => (PHT[id] || 'vend') != d.pxunhide); save(); render(); return; }
  if (d.pxpick) { const f = document.getElementById('pm-file'); if (f) f.click(); return; }
  if (d.pxpdfrm !== undefined) { if (e.meet) delete e.meet.pdf; save(); render(); return; }
  if (d.pxai) { aiDraft(e); return; }
  if (d.aiuse) { aiUse(e); return; }
  if (d.aino) { if (e.meet) delete e.meet.ai; save(); render(); return; }
  if (d.pxline) { const s = document.getElementById('pp-new').value.trim() || document.getElementById('pp-svc').value; if (!s) return;
    e.items.push({id: uid(), svc: s, qty: 1, vendor: '', cost: 0, est: avgCost(s, e.guests, 1) || 0, status: 'needed'}); if (s == 'Venue' && !e.venue) e.venue = ''; save(); render(); return; }
  if (d.pxsvc) { const s = document.getElementById('pv-svc').value; e.items.push({id: uid(), svc: s, qty: 1, vendor: '', cost: 0, est: avgCost(s, e.guests, 1) || 0, status: 'needed'}); save(); render(); return; }
  if (d.pxvenue) { e.items.unshift({id: uid(), svc: 'Venue', qty: 1, vendor: e.venue || '', cost: 0, status: 'needed'}); save(); render(); return; }
  if (d.pxsend) { if (!e.items.length) return toast('Add what is included first'); sendProp(e); return; }
  if (d.pxunok) { if (e.prop) delete e.prop.approved; save(); render(); toast('Approval undone. The stage and price stay as they are.'); return; }
  if (d.pxnudge) { const v = {...evars(e), link: e.share ? pubUrl('c=' + e.share.token) : ''}; compose(e.email || '', 'Following up: your proposal for ' + e.name, fill(`Hi {client},\n\nJust checking in on the proposal we sent for {event} on {date}. Happy to go over anything or make changes.${v.link ? '\n\nYou can review and approve it here:\n{link}' : ''}\n\nThank you,\n{sender}\nSING Entertainment`, v)); logMail(e, 'propfu', e.email || '', 'Proposal follow-up'); save(); return; }
  if (d.ppadd) { ppSave(e).push({id: uid(), label: 'Payment', pct: 0, amt: 0, due: iso(Math.max(TODAY, dt(e.date) - 30 * DAY))}); save(); render(); return; }
  if (d.pprm) { e.payplan = ppSave(e).filter(r => r.id != d.pprm); save(); render(); return; }
  if (d.ppinv) { const r = ppSave(e).find(x => x.id == d.ppinv); if (!r) return; const due = r.due && dt(r.due) > TODAY ? r.due : iso(TODAY + cfg().terms * DAY);
    const inv = newInvoice(e, 'custom', {desc: `${r.label} for ${e.name}, ${longD(e.date)}`, amt: ppAmt(e, r), due}); if (!inv) return; inv.kind = /deposit/i.test(r.label) ? 'deposit' : 'custom'; r.inv = inv.id; save(); render(); toast(inv.no + ' created. Press Send to email it.'); return; }
  if (d.pxpay) { S.payInv = d.pxpay; S.tab = 'billing'; render(); return; }
  if (d.pxfinal) { const v = evars(e), t = cfg().tpl.final, f = fin(e); compose(e.email || '', fill(t.su, v), fill(t.body, {...v, guests: e.guests || 'to be confirmed', balance: $(f.due)})); logMail(e, 'final', e.email || '', fill(t.su, v)); save(); return; }
  if (d.pxwrap) { if (e.stage != 'Wrapped') e.preStage = e.stage; e.stage = 'Wrapped'; (e.phx = e.phx || {}).wrap = 'done'; save(); render(); toast('Show marked as over. Nothing left to do on it.'); return; }
  if (d.pxreopen) { e.stage = e.preStage && e.preStage != 'Wrapped' ? e.preStage : 'Show week'; delete e.preStage; if (e.phx) delete e.phx.wrap; save(); render(); toast('Project reopened'); return; }
  if (d.pxsrm) { const k = d.pxsrm, c = (e.pxc || []).find(x => x.id == k), l = (phL(e).find(([x]) => x == k) || [, 'this step'])[1];
    if (S.pxAsk != 's' + k) { S.pxAsk = 's' + k; setTimeout(() => S.pxAsk = '', 4000); return toast(`Press Remove again to take "${l}" off this project${c ? '' : ' (you can put it back)'}`); }
    if (c) { e.pxc = e.pxc.filter(x => x.id != k); e.custom = (e.custom || []).filter(t => t.ph != k); (e.pxc || []).forEach(x => { if (x.after == k) x.after = c.after; }); }
    else e.pxhide = [...new Set([...(e.pxhide || []), k])];
    if (e.phx) delete e.phx[k]; S.pxAsk = ''; if (S.pxo) delete S.pxo[e.id]; save(); render(); toast('Step removed'); return; }
  if (d.pxsback) { e.pxhide = (e.pxhide || []).filter(k => k != d.pxsback); (S.pxo = S.pxo || {})[e.id] = d.pxsback; save(); render(); toast('Step put back'); return; }
  if (d.act == 'askall') { askList(e); return; } }, true);
document.addEventListener('change', ev => { const t = ev.target, d = t.dataset; if (!(d.pxf || d.pxb || d.pxi || d.ppf || d.tdue || d.aip || d.pxcf || t.id == 'pm-file')) return; const e = cur(); if (!e) return; ev.stopPropagation();
  if (t.id == 'pm-file') { const f = t.files && t.files[0]; t.value = ''; if (f) meetFile(e, f); return; }
  if (d.pxcf) { const [k, f] = d.pxcf.split('|'), c = (e.pxc || []).find(x => x.id == k); if (!c) return; c[f] = f == 't' ? t.value.trim() || c.t : t.value.trim(); save(); render(); return; }
  if (d.aip) { (S.aiPick = S.aiPick || {})[d.aip] = t.checked; return; }
  if (d.pxf) { const [a, b] = d.pxf.split('.'); if (a == 'contract') { e.contract = numIn(t.value) || 0; } else { (e[a] = e[a] || {})[b] = t.value; } save(); render(); return; }
  if (d.pxb) { const [a, b] = d.pxb.split('.'); (e[a] = e[a] || {})[b] = t.checked; save(); render(); return; }
  if (d.pxi) { const [k, id] = d.pxi.split('|'), i = e.items.find(x => x.id == id); if (!i) return; if (k == 'label') { const v = t.value.trim(); if (v && v != i.svc) i.label = v; else delete i.label; } else i.desc = t.value.trim(); save(); return; }
  if (d.ppf) { const [k, id] = d.ppf.split('|'), r = ppSave(e).find(x => x.id == id); if (!r) return;
    if (k == 'amt') { const v = t.value.trim(); if (/%\s*$/.test(v)) { r.pct = parseFloat(v) || 0; r.amt = ''; } else { r.amt = numIn(v) || 0; r.pct = 0; } } else r[k] = t.value; save(); render(); return; }
  if (d.tdue) { const x = plan(e).list.find(y => y.id == d.tdue); if (!x || !t.value) return; const c = (e.custom || []).find(y => y.id == x.id); if (c) c.date = t.value; else (e.tdue = e.tdue || {})[x.id] = t.value; save(); render(); } }, true);
document.addEventListener('submit', ev => { const f = ev.target, e = cur(); if (!f.dataset || !(f.dataset.pxadd || f.dataset.pxokf || f.dataset.pxsadd) || !e) return; ev.preventDefault(); ev.stopPropagation();
  if (f.dataset.pxsadd) { const t = f.t.value.trim(); if (!t) return; const id = 's' + uid(); (e.pxc = e.pxc || []).push({id, t, after: f.a.value}); (S.pxo = S.pxo || {})[e.id] = id; save(); render(); toast('Step added. Add its tasks below.'); return; }
  if (f.dataset.pxokf) { approve(e, f.by.value.trim(), 'team'); save(); render(); toast('Approved. The invoice plan is ready in step 6.'); return; }
  const k = f.dataset.pxadd, t = f.t.value.trim(); if (!t) return; const id = 'c' + uid();
  (e.custom = e.custom || []).push({id, t, date: f.d.value || iso(TODAY + 7 * DAY), ph: k}); if (f.w.value) (e.towners = e.towners || {})[id] = f.w.value; save(); render(); toast('Task added'); }, true);
/* transcript drop box: catches the drop before the page-wide one files it */
document.addEventListener('drop', ev => { const z = ev.target.closest && ev.target.closest('[data-tdrop]'); if (!z) return; const e = cur(); if (!e) return;
  ev.preventDefault(); ev.stopPropagation(); if (typeof dropOff == 'function') dropOff(); document.body.classList.remove('dropping'); z.classList.remove('over');
  const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]; if (f) { meetFile(e, f); return; }
  const tx = ev.dataTransfer && ev.dataTransfer.getData('text'); if (tx) { const m = e.meet = e.meet || {}; m.text = (m.text ? m.text + '\n\n' : '') + tx; save(); render(); } }, true);
document.addEventListener('dragover', ev => { const z = ev.target.closest && ev.target.closest('[data-tdrop]'); document.querySelectorAll('.tdrop.over').forEach(x => x != z && x.classList.remove('over')); if (z) z.classList.add('over'); });

/* the proposal on the client page (the in-app preview; p.html draws the same thing for the client) */
function propSection(e) { const p = propView(e) || (e.prop || e.items.length ? {...propView({...e, prop: {...(e.prop || {}), sent: 'preview'}}), preview: 1} : null); if (!p) return '';
  return `<section class="cprop"><h2>Your proposal</h2>${p.intro ? `<p>${esc(p.intro).replace(/\n/g, '<br>')}</p>` : ''}
   ${p.lines.map(l => `<div class="cpl"><div><b>${esc(l.t)}</b>${l.desc ? `<span>${esc(l.desc)}</span>` : ''}</div>${p.prices && l.amt ? `<b>${$(l.amt)}</b>` : ''}</div>`).join('')}
   <div class="cpl tot"><div><b>Total</b></div><b>${$(p.total)}</b></div>
   ${p.approved ? `<div class="px-ok"><b>Approved${p.approved.by ? ' by ' + esc(p.approved.by) : ''}</b><span>${fmtS(dt(p.approved.at.slice(0, 10)))}</span></div>` : `<p class="sm mut">${p.preview ? 'Preview: the client sees this once the proposal is sent, with an Approve button.' : 'The client sees an Approve button here.'}</p>`}</section>`; }
/* Standard list inside the Book vendors step: open it, pick a list, add the ticked lines. */
document.addEventListener('click', ev => { const b = ev.target.closest('[data-pxbuild],[data-pxbedit]'); if (!b) return; ev.preventDefault(); ev.stopImmediatePropagation();
  if (b.dataset.pxbedit !== undefined) { S.tpl = b.dataset.pxbedit; location.hash = '#templates'; return; }
  const e = E(b.dataset.pxbuild); if (!e) return; S.pxbuild = S.pxbuild == e.id ? '' : e.id; S.pxbt = ''; S.tab = 'steps'; S.pxo = S.pxo || {}; S.pxo[e.id] = 'vend'; render();
  setTimeout(() => { const f = document.querySelector('.pxb, .px-tot'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); }, 30); }, true);
document.addEventListener('change', ev => { if (ev.target.dataset && ev.target.dataset.pxbt !== undefined) { ev.stopImmediatePropagation(); S.pxbt = ev.target.value; render(); } }, true);
document.addEventListener('submit', ev => { const f = ev.target; if (!f.dataset || !f.dataset.pxbuildf) return; ev.preventDefault(); ev.stopImmediatePropagation(); const e = E(f.dataset.pxbuildf); if (!e) return;
  const t = f.querySelector('[data-pxbt]').value, rows = D.templates[t] || [], pick = [...f.querySelectorAll('input[name=b]:checked')].map(x => rows[+x.value]).filter(Boolean);
  if (!pick.length) { toast('Tick at least one line'); return; }
  pick.forEach(([sv, q, ct]) => { const qty = q === 'guests' ? (+e.guests || 0) : (+q || 1), r = rng(ct || ''), est = r.has ? Math.round(r.mid * (q === 'guests' ? qty : 1)) : (avgCost(sv, e.guests, qty) || 0);
    e.items.push({id: uid(), svc: sv, qty: q === 'guests' ? qty : (+q || 1), vendor: sv == 'Venue' ? (e.venue || '') : '', cost: 0, est, status: 'needed'}); });
  if (!(e.steps || []).includes(4)) e.steps = [...(e.steps || []), 4];
  S.pxbuild = ''; save(); render(); toast(`${pick.length} line${pick.length > 1 ? 's' : ''} added. Now pick a vendor and put in the cost for each.`); }, true);
/* Standard lists screen: edit a line's average cost or note in place; start a new list. */
document.addEventListener('change', ev => { const d = ev.target.dataset || {}, k = d.tcost || d.tnote; if (!k) return; ev.stopImmediatePropagation();
  const i = k.lastIndexOf('|'), t = k.slice(0, i), n = +k.slice(i + 1), r = (D.templates[t] || [])[n]; if (!r) return; while (r.length < 5) r.push('');
  r[d.tcost ? 2 : 3] = ev.target.value.trim(); save(); render(); }, true);
document.addEventListener('submit', ev => { if (ev.target.id != 'tnewform') return; ev.preventDefault(); ev.stopImmediatePropagation();
  const n = document.getElementById('tnew-name').value.trim(); if (!n) return; if (D.templates[n]) { toast('There is already a list called ' + n); return; }
  D.templates[n] = [['Venue', 1, '', '', '']]; S.tpl = n; save(); render(); toast('New list started. Add its lines below.'); }, true);
