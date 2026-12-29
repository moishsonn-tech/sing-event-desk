/* ---- Project board: overview hub, project chat, contacts, run of show, project calendar, search ----
   Chat messages are stored one per record (D.inbox with kind:'chat') so two people typing at once never clash. */
const chatOf=e=>D.inbox.filter(m=>m.kind=='chat'&&m.ev==e.id).sort((a,b)=>a.at.localeCompare(b.at));
const ago=t=>{const s=(Date.now()-new Date(t))/1e3;return s<60?'just now':s<3600?Math.floor(s/60)+' min ago':s<86400?Math.floor(s/3600)+' h ago':new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'})};
const linkify=s=>esc(s).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length>48?u.slice(0,45)+'…':u}</a>`).replace(/@(\w+)/g,(m,n)=>(D.team||[]).some(x=>x.name.toLowerCase()==n.toLowerCase())?`<b class="ment">@${n}</b>`:m);
function chatBox(e,full){const ms=chatOf(e),me=ME&&ME.id;
 return`<div class="panel chat ${full?'full':''}"><div class="row" style="justify-content:space-between"><h3>Project chat</h3><span class="sm mut">${ms.length} message${ms.length==1?'':'s'}</span></div>
 <div class="msgs" id="msgs">${ms.map(m=>{const w=M(m.by);return`<div class="msg ${m.by==me?'me':''}">${m.by==me?'':av(m.by)}<div><div class="bub">${linkify(m.t)}</div><div class="sm mut">${w?esc(w.name)+' · ':''}${ago(m.at)}${m.by==me?` · <button class="linkbtn" data-chatrm="${m.id}">delete</button>`:''}</div></div></div>`}).join('')||'<p class="sm mut" style="text-align:center;margin:30px 0">No messages yet. Start the conversation: type @ and a name to get someone\'s attention.</p>'}</div>
 <form id="chatform" class="row" style="flex-wrap:nowrap;margin-top:10px"><input id="chat-t" placeholder="Message the team about ${esc(e.name)}…" autocomplete="off" aria-label="Message"><button class="pri" type="submit">Send</button></form></div>`}
function contactsOf(e){const out=[];if(e.client||e.contact)out.push({name:e.contact||e.client,role:'Client · '+e.client,email:e.email,phone:e.phone,auto:1});
 e.items.forEach(i=>{if(i.fee)return;const w=who(i);if(!w&&!i.vname)return;if(i.status!='booked'&&i.status!='quoted')return;out.push({name:w?w.name:i.vname,role:i.svc+(i.status=='booked'?' · booked':' · quoted'),email:mailOf(i),phone:phoneOf(i),auto:1})});
 const by=new Map();out.forEach(c=>{const k=normN(c.name),o=by.get(k);if(!o){by.set(k,{...c,roles:[c.role]});return}o.roles.push(c.role);o.email=o.email||c.email;o.phone=o.phone||c.phone});
 return[...by.values()].map(c=>({...c,role:c.roles.length>2?c.roles[0].split(' · ')[0]+' + '+(c.roles.length-1)+' more lines':c.roles.join(' / ')})).concat((e.people||[]).map(p=>({...p,own:1})))}
function personRow(c){const wa=waNum(c.phone);return`<div class="person"><div class="pav">${esc((c.name||'?')[0].toUpperCase())}</div><div style="flex:1;min-width:0"><b>${esc(c.name)}</b><div class="sm mut">${esc(c.role||'')}</div></div>
 <div class="row" style="flex-wrap:nowrap;gap:6px">${c.email?`<a class="ibtn" href="mailto:${esc(c.email)}" title="${esc(c.email)}" aria-label="Email ${esc(c.name)}">✉</a>`:''}${c.phone?`<a class="ibtn" href="tel:${esc(String(c.phone).replace(/[^\d+]/g,''))}" title="${esc(c.phone)}" aria-label="Call ${esc(c.name)}">☏</a>`:''}${wa?`<a class="ibtn wa" href="https://wa.me/${wa}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(c.name)}">WA</a>`:''}${c.own?`<button class="ibtn" data-pplrm="${c.id}" aria-label="Remove ${esc(c.name)}">✕</button>`:''}</div></div>`}
function overviewTab(e,f){const v=V(e.venue),p=plan(e).list,next=p.filter(x=>!x.done).slice(0,4),fs=(e.files||[]).slice(0,4),ppl=contactsOf(e),ed=S.infoEdit==e.id;
 const fld=(k,l,type='text',extra='')=>`<div><label for="ef-${k}">${l}</label><input id="ef-${k}" type="${type}" data-einfo="${k}" value="${esc(e[k]??'')}" ${extra}></div>`;
 const dv=(l,x,w)=>x?`<div${w?' class="w"':''}><dt>${l}</dt><dd>${x}</dd></div>`:'',fmtT=t=>{if(!t)return'';const[h,m]=t.split(':');return((+h)%12||12)+':'+m+(+h<12?' AM':' PM')};
 const read=`<dl class="dl2">${dv('Client',esc(e.client))}${dv('Contact',esc(e.contact||''))}${dv('Email',e.email?`<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>`:'')}${dv('Phone',e.phone?`<a href="tel:${esc(String(e.phone).replace(/[^\d+]/g,''))}">${esc(e.phone)}</a>`:'')}
  ${dv('Date',esc(fmtD(e.date).full)+(e.dateTbc?' <span class="chip amb">to confirm</span>':''))}${dv('Doors',esc(fmtT(e.doors)))}${dv('Venue',v?`<a href="#venues" data-vgo="${esc(v.id)}">${esc(v.name)}</a>`:'')}${dv('Area',esc(e.area))}
  ${dv('Guests',e.guests?esc(String(e.guests)):'')}${dv('Type',esc(e.type))}${dv('Tickets',okUrl(e.tix)?`<a href="${esc(e.tix)}" target="_blank" rel="noopener noreferrer">Ticket page ↗</a>${e.tixSold?` · ${e.tixSold} sold`:''}`:'')}</dl>
  <div class="about">${e.about?esc(e.about).replace(/\n/g,'<br>'):'<span class="none">No brief yet. Click Edit to add what the client wants, the vibe and the must-haves.</span>'}</div>`;
 const form=`<div class="form">${fld('name','Project name')}${fld('client','Client')}${fld('contact','Client contact')}${fld('email','Client email','email')}${fld('phone','Client phone','tel')}<div><label for="ef-type">Type</label><select id="ef-type" data-einfo="type">${TYPES.map(t=>`<option ${t==e.type?'selected':''}>${t}</option>`).join('')}</select></div>
 ${fld('date','Show date','date')}<div><label class="sw" style="margin-top:30px"><input type="checkbox" data-edtbc ${e.dateTbc?'checked':''}> Date not confirmed</label></div>${fld('doors','Doors / start time','time')}${fld('guests','Guests / capacity','number')}
 <div><label for="ef-venue">Venue</label><select id="ef-venue" data-einfo="venue"><option value="">Not picked</option>${D.venues.map(x=>`<option value="${x.id}" ${x.id==e.venue?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div><div><label for="ef-area">Area</label><select id="ef-area" data-einfo="area">${AREAS.map(a=>`<option ${a==e.area?'selected':''}>${esc(a)}</option>`).join('')}</select></div>
 ${fld('tix','Ticket link (Ticket Tailor)','url','placeholder="https://www.tickettailor.com/events/…"')}</div>
 <label for="ef-about" style="margin-top:14px">About this project</label><textarea id="ef-about" data-einfo="about" rows="4" placeholder="The brief: what the client wants, the vibe, must-haves, sensitivities…">${esc(e.about||'')}</textarea>`;
 return`<div class="board2"><div class="bcol">
 <section class="card"><div class="card-h"><h3>Details</h3><button class="sm ${ed?'pri':'ghost'}" data-act="info-edit">${ed?'Done':'Edit'}</button></div>${ed?form:read}</section>
 <section class="card"><div class="card-h"><h3>People <span class="cnt">${ppl.length}</span></h3><span class="row" style="gap:2px"><button class="sm ghost" data-tab="team">Roles ›</button><button class="sm ghost" data-act="ppl-add">${S.pplAdd?'Cancel':'+ Add'}</button></span></div>${ppl.map(personRow).join('')||'<p class="sm mut">No one yet.</p>'}
 ${S.pplAdd?`<form id="pplform" class="form" style="margin-top:12px"><div><label for="pp-name">Name</label><input id="pp-name" required></div><div><label for="pp-role">Role</label><input id="pp-role" placeholder="e.g. Venue manager"></div><div><label for="pp-phone">Phone</label><input id="pp-phone" type="tel"></div><div><label for="pp-email">Email</label><input id="pp-email" type="email"></div><div style="align-self:end"><button class="pri" type="submit">Add person</button></div></form>`:''}</section>
 <section class="card"><div class="card-h"><h3>Files &amp; links <span class="cnt">${(e.files||[]).length}</span></h3><button class="sm ghost" data-tab="files">Open ›</button></div>
 ${fs.length?`<div class="mini-files">${fs.map(x=>{const K=FKINDS.find(k=>k[0]==x.kind)||FKINDS[6];return`<div class="mf"><span class="fi" style="--fc:${K[1]}">${K[2]}</span><span style="flex:1;min-width:0"><b>${esc(x.name)}</b><br><span class="sm mut">${esc(x.kind)}</span></span>${x.path?`<button class="sm" data-fopen="${esc(x.path)}">Open</button>`:okUrl(x.url)?`<a class="sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`:''}</div>`}).join('')}</div>`:'<p class="sm mut" style="margin:0">Contracts, riders, photos and links live here.</p>'}</section>
 </div><div class="bcol">
 <section class="card"><div class="card-h"><h3>Up next</h3><button class="sm ghost" data-tab="plan">Timeline ›</button></div>${next.map(x=>`<div class="tline" data-tab="plan"><span>${esc(x.t)}<br><span class="sm mut">${M(x.owner)?esc(M(x.owner).name):'Unassigned'}</span></span><span class="sm" style="white-space:nowrap;${x.state=='late'?'color:var(--red);font-weight:600':''}">${x.state=='late'?'Late · ':''}${fmtS(x.due)}</span></div>`).join('')||'<p class="sm mut">Every task is done.</p>'}</section>
 ${chatBox(e)}
 <section class="card"><div class="card-h"><h3>Notes <span class="cnt">${e.notes.length}</span></h3><button class="sm ghost" data-tab="notes">All ›</button></div>${e.notes.slice(-3).reverse().map(n=>`<div class="note1"><p>${esc(n.t)}</p><span class="sm mut">${esc(n.by)}</span></div>`).join('')||'<p class="sm mut" style="margin:0">No notes yet.</p>'}</section></div></div>`}

/* run of show: the day-of schedule, load-in to load-out */
const ROSK=['Load-in','Sound check','Doors','Show','Break','Speech','Meal','Load-out','Other'];
function rosTab(e){const r=(e.ros||[]).slice().sort((a,b)=>(a.time||'').localeCompare(b.time||'')),fmtT=t=>{if(!t)return'';const[h,m]=t.split(':');const H=+h;return(H%12||12)+':'+m+(H<12?' AM':' PM')};
 return`<div class="row" style="justify-content:space-between;margin-bottom:14px"><p class="mut" style="margin:0">Show day, minute by minute: load-in, sound check, doors, every cue, load-out. Send it to every booked vendor in one go.</p>
 <div class="row"><button data-act="ros-mail">Email to vendors</button><button data-act="ros-wa">Copy for WhatsApp</button><button data-act="ros-print">Print</button></div></div>
 <div class="ros">${r.map(x=>`<div class="rosrow ${x.done?'done':''}"><input type="time" data-ros="${x.id}|time" value="${esc(x.time||'')}" aria-label="Time"><div><input data-ros="${x.id}|what" value="${esc(x.what||'')}" aria-label="What happens" class="ros-what"><input data-ros="${x.id}|note" value="${esc(x.note||'')}" placeholder="Notes, cue, mic, video…" aria-label="Notes" class="ros-note"></div>
 <select data-ros="${x.id}|kind" aria-label="Kind">${ROSK.map(k=>`<option ${k==x.kind?'selected':''}>${k}</option>`).join('')}</select><input data-ros="${x.id}|who" value="${esc(x.who||'')}" placeholder="Who" aria-label="Who" style="width:130px"><button class="sm ghost" data-rosrm="${x.id}" aria-label="Remove">✕</button></div>`).join('')||'<p class="mut">No run of show yet. Add the first line below, e.g. 2:00 PM Load-in.</p>'}</div>
 <form id="rosform" class="form" style="margin-top:14px"><div><label for="ro-time">Time</label><input id="ro-time" type="time" required></div><div style="grid-column:span 2"><label for="ro-what">What happens</label><input id="ro-what" placeholder="e.g. Band sound check" required></div><div><label for="ro-kind">Kind</label><select id="ro-kind">${ROSK.map(k=>`<option>${k}</option>`).join('')}</select></div><div><label for="ro-who">Who</label><input id="ro-who" placeholder="e.g. Pulse, Chaim"></div><div style="align-self:end"><button class="pri" type="submit">Add</button></div></form>
 ${r.length?`<p class="sm mut">${r.length} lines · ${fmtT(r[0].time)} to ${fmtT(r[r.length-1].time)}</p>`:''}`}
function rosText(e){const r=(e.ros||[]).slice().sort((a,b)=>(a.time||'').localeCompare(b.time||'')),fmtT=t=>{if(!t)return'--';const[h,m]=t.split(':');const H=+h;return(H%12||12)+':'+m+(H<12?' AM':' PM')};
 return`RUN OF SHOW: ${e.name}\n${fmtD(e.date).full}${V(e.venue)?' · '+V(e.venue).name:''}\n\n`+r.map(x=>`${fmtT(x.time)}  ${x.what}${x.who?' ('+x.who+')':''}${x.note?'\n        '+x.note:''}`).join('\n')+`\n\nQuestions: ${cfg().mailbox}`}

/* search across everything: press / or Ctrl/Cmd+K */
function searchModal(){document.getElementById('layer').innerHTML=`<div class="modal top" data-close><div class="srch"><input id="srch" placeholder="Search projects, vendors, venues, people, notes…" autocomplete="off" aria-label="Search"><div id="srch-r"></div><p class="sm mut" style="margin:10px 2px 0">Tip: press / anywhere to search</p></div></div>`;const i=document.getElementById('srch');i.focus();i.oninput=()=>searchRun(i.value)}
function searchRun(q){q=normN(q);const box=document.getElementById('srch-r');if(!box)return;if(q.length<2){box.innerHTML='';return}const hit=s=>normN(s).includes(q),R=[];
 D.events.forEach(e=>{if(hit(e.name)||hit(e.client)||hit(e.contact))R.push([`ev-${e.id}`,'Project',e.name,fmtD(e.date).full]);
  e.items.forEach(i=>{const w=who(i);if(hit(i.svc)&&q.length>3||w&&hit(w.name)||hit(i.vname))R.push([`ev-${e.id}`,'Line',i.svc+(w?' · '+w.name:i.vname?' · '+i.vname:''),e.name])});
  (e.notes||[]).forEach(n=>{if(hit(n.t))R.push([`ev-${e.id}`,'Note',n.t.slice(0,80),e.name])});(e.people||[]).forEach(p=>{if(hit(p.name))R.push([`ev-${e.id}`,'Person',p.name,(p.role||'')+' · '+e.name])})});
 D.vendors.forEach(v=>{if(hit(v.name)||hit(v.email))R.push(['contacts:'+v.svc,'Contact',v.name,v.svc])});D.venues.forEach(v=>{if(hit(v.name)||hit(v.ct))R.push(['venues:'+v.area,'Venue',v.name,v.area])});
 chatSearch(q,hit,R);
 box.innerHTML=R.slice(0,30).map(([go,k,t,s])=>`<button class="sres" data-sgo="${esc(go)}"><span class="stamp">${k}</span><span style="flex:1;min-width:0;text-align:left"><b>${esc(t)}</b><br><span class="sm mut">${esc(s)}</span></span></button>`).join('')||'<p class="sm mut" style="margin:12px 4px">Nothing found.</p>'}
function chatSearch(q,hit,R){D.inbox.filter(m=>m.kind=='chat'&&hit(m.t)).slice(-10).forEach(m=>{const e=E(m.ev);if(e)R.push([`ev-${e.id}`,'Chat',m.t.slice(0,80),e.name+' · '+(M(m.by)?M(m.by).name:'')])})}
addEventListener('keydown',ev=>{if((ev.key=='/'&&!editing())||(ev.key=='k'&&(ev.metaKey||ev.ctrlKey))){if(document.getElementById('srch'))return;ev.preventDefault();searchModal()}if(ev.key=='Escape'&&document.querySelector('#layer .modal'))document.getElementById('layer').innerHTML=''});

/* Venue options: the side-by-side cost comparison for picking a venue (e.vcmp). Cells: [value, flag] where
   flag 'cat' = the caterer's job, 'chk' = still to confirm with the venue. Numbers add up per venue. */
function vcmpTab(e){const c=e.vcmp;if(!c)return'<div class="panel mut">No venue comparison on this project.</div>';
 const vs=c.venues.filter(id=>V(id)),num=x=>typeof x=='number'?x:null,tot=id=>c.rows.reduce((a,[,cl])=>a+(num((cl[id]||[])[0])||0),0);
 const cell=(cl,id)=>{const[x,f]=cl[id]||[''];const t=x===''||x==null?'':typeof x=='number'?$(x):esc(x);return`<td class="vx ${f||''}" data-l="${esc(V(id).name)}"><input data-vcell="${esc(id)}" value="${esc(typeof x=='number'?String(x):x??'')}" aria-label="${esc(V(id).name)}" ${f=='cat'?'title="Caterer\'s responsibility"':f=='chk'?'title="To confirm with the venue"':''}>${t&&typeof x!='number'?'':''}</td>`};
 return`<div class="panel" style="margin-bottom:14px"><h3 style="margin:0 0 4px">${esc(c.title||'Venue options')}</h3><p class="sm mut" style="margin:0">${esc(c.legend||'')}</p>
  <div class="row sm" style="margin-top:8px;gap:14px"><span><i class="vk cat"></i>Caterer's responsibility</span><span><i class="vk chk"></i>To confirm with the venue</span><span class="mut">Type in any cell to update it.</span></div></div>
 <div class="scroll vcmp"><table><thead><tr><th>Line</th>${vs.map(id=>`<th><a href="#venues" data-vgo="${esc(id)}">${esc(V(id).name)}</a>${c.notes&&c.notes[id]?`<div class="sm mut" style="font-weight:400">${esc(c.notes[id])}</div>`:''}<div style="margin-top:6px">${e.venue==id?'<span class="stamp s-booked">Chosen</span>':`<button class="sm" data-vpick="${esc(id)}">Use this venue</button>`}</div></th>`).join('')}</tr></thead>
 <tbody>${c.rows.map(([l,cl],k)=>`<tr data-vrow="${k}"><th scope="row">${esc(l)}</th>${vs.map(id=>cell(cl,id)).join('')}</tr>`).join('')}
 <tr class="vtot"><th scope="row">Total of priced lines</th>${vs.map(id=>`<td class="n"><b>${$(tot(id))}</b></td>`).join('')}</tr></tbody></table></div>
 <form id="vcform" class="row" style="margin-top:12px"><input id="vc-line" placeholder="Add a line (e.g. Lighting rental)" style="flex:1;min-width:200px"><select id="vc-ven"><option value="">or add a venue column…</option>${D.venues.filter(v=>!vs.includes(v.id)).map(v=>`<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select><button class="pri" type="submit">Add</button></form>`}
function vcmpSet(e,k,id,raw){const r=e.vcmp.rows[k];if(!r)return;const v=String(raw).trim(),n=v.replace(/[$,\s]/g,''),f=(r[1][id]||[])[1];
 const x=/^-?\d+(\.\d+)?$/.test(n)?+n:v;if(x===''&&!f)delete r[1][id];else r[1][id]=f?[x,f]:[x];save();render()}
/* venues: edit any field in place, so the app (not the spreadsheet) is the venue master list */
function venueEdit(v){return`<details><summary>Edit venue</summary><div class="form" style="margin-top:10px">${[['name','Name'],['addr','Address'],['ct','Contact person'],['em','Email'],['ph','Phone']].concat(VF).map(([k,l])=>`<div${['other','li','eq','food'].includes(k)?' style="grid-column:1/-1"':''}><label>${l}</label>${['other','li','eq','food','pr','cap'].includes(k)?`<textarea rows="2" data-vf="${esc(v.id)}|${k}">${esc(v[k]||'')}</textarea>`:`<input data-vf="${esc(v.id)}|${k}" value="${esc(v[k]||'')}">`}</div>`).join('')}
 <div><label>Area</label><select data-vf="${esc(v.id)}|area">${AREAS.map(a=>`<option ${a==v.area?'selected':''}>${esc(a)}</option>`).join('')}</select></div></div></details>`}

/* drag-and-drop: drop files or links anywhere on a project page; they land in its Files tab */
const fGuess = n => { n = (n || '').toLowerCase();
  return /\.(jpe?g|png|heic|gif|webp)\b/.test(n) || /photo|pics?\b/.test(n) ? 'Photos'
    : /\.(mov|mp4|m4v|avi)\b/.test(n) || /video|vimeo|youtu/.test(n) ? 'Video'
    : /w-?9|1099/.test(n) ? 'W-9 / 1099'
    : /contract|agreement|signed/.test(n) ? 'Contract'
    : /rider|tech|stage.?plot|input.?list/.test(n) ? 'Rider / tech pack'
    : /promo|flyer|poster|graphic|logo|\.(ai|psd|svg)\b/.test(n) ? 'Promo / graphics' : 'Other'; };
const linkName = u => { try { const x = new URL(u), p = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || '');
  return p && !/^[\w-]{14,}$/.test(p) && !/^(view|edit|s|d|file)$/i.test(p) ? p.replace(/[_+]/g, ' ') : x.hostname.replace(/^www\./, '') + ' link'; } catch (_) { return u; } };
function addLinks(e, urls) {
  const ok = urls.filter(okUrl); e.files = e.files || []; let n = 0;
  ok.forEach(u => { if (e.files.some(f => f.url == u)) return; const nm = linkName(u); n++;
    e.files.unshift({id: uid(), name: nm, url: u, kind: fGuess(nm + ' ' + u), by: (ME && ME.id) || '', at: new Date().toISOString().slice(0, 10)}); });
  if (n) save(); return n;
}
async function addDropped(e, files, text) {
  if (files.length) {
    if (!LIVE || !ME) { toast('Dropped files are stored once you are signed in. Links work right now.'); return; }
    S.tab = 'files'; for (const f of files) await uploadFile(e, f, f.name, fGuess(f.name), ''); return;
  }
  const urls = (text || '').split(/\s+/).filter(x => /^https?:\/\//i.test(x)), n = addLinks(e, urls);
  if (n) { S.tab = 'files'; S.fkind = 'All'; render(); toast(n == 1 ? 'Link added to Files' : n + ' links added to Files'); }
  else if (urls.length) toast('That link is already in Files'); else toast('Drop a file or a link');
}
let dragN = 0;
const dragOk = ev => cur() && ev.dataTransfer && [...ev.dataTransfer.types].some(t => t == 'Files' || t == 'text/uri-list');
const dropOff = () => { dragN = 0; document.body.classList.remove('dropping'); };
document.addEventListener('dragenter', ev => { if (!dragOk(ev)) return; ev.preventDefault(); dragN++; document.body.classList.add('dropping'); });
document.addEventListener('dragleave', () => { if (!dragN) return; if (--dragN <= 0) dropOff(); });
document.addEventListener('dragover', ev => { if (dragOk(ev)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
document.addEventListener('drop', ev => { const e = cur(), on = document.body.classList.contains('dropping'); dropOff(); if (!e || !ev.dataTransfer) return;
  if (!on && ev.target.closest && ev.target.closest('input,textarea')) return;
  ev.preventDefault(); addDropped(e, [...(ev.dataTransfer.files || [])], ev.dataTransfer.getData('text/uri-list') || ev.dataTransfer.getData('text/plain')); });
document.addEventListener('paste', ev => { const e = cur(); if (!e || S.tab != 'files' || (ev.target.closest && ev.target.closest('input,textarea'))) return;
  const t = ev.clipboardData && ev.clipboardData.getData('text/plain'), fs = [...((ev.clipboardData && ev.clipboardData.files) || [])];
  if (fs.length || /https?:\/\//i.test(t || '')) { ev.preventDefault(); addDropped(e, fs, t); } });
document.addEventListener('change', ev => { const t = ev.target, e = cur(); if (!e) return;
  if (t.id == 'u-pick') { addDropped(e, [...t.files], ''); t.value = ''; }
  else if (t.dataset && t.dataset.fkset) { const f = (e.files || []).find(x => x.id == t.dataset.fkset); if (f) { f.kind = t.value; save(); render(); } } });

/* My Day: the home screen. My own overdue, today and this-week tasks across every project; "Everyone" shows the whole team's */
const meId = () => (ME && ME.id) || (() => { try { return localStorage.getItem('singdesk-me') || ''; } catch (_) { return ''; } })();
function dayTasks(mine) {
  const me = meId(), out = [];
  D.events.forEach(e => plan(e).list.forEach(x => { if (!x.done && (!mine || x.owner == me)) out.push({kind: 'x', e, x, due: x.due}); }));
  (D.tasks || []).forEach(g => { if (!g.done && (!mine || g.owner == me)) out.push({kind: 'g', g, due: dt(g.date)}); });
  return out.sort((a, b) => a.due - b.due);
}
function myDay() {
  const me = meId(), M0 = (D.team || []).find(m => m.id == me), mine = S.dayAll ? false : true, wk = TODAY + 7 * DAY;
  if (!me) return `<div class="md"><div class="md-h"><div><small>${fmtD(iso(TODAY)).full}</small><h1>My Day</h1></div></div>
   <div class="card md-who"><h3>Who are you?</h3><p class="mut sm">Pick your name once and My Day shows your own tasks first.</p><div class="row">${(D.team || []).map(m => `<button data-meset="${m.id}">${esc(m.name)}</button>`).join('')}</div></div></div>`;
  const all = dayTasks(mine), late = all.filter(t => t.due < TODAY), today = all.filter(t => t.due == TODAY), soon = all.filter(t => t.due > TODAY && t.due < wk);
  const free = mine ? dayTasks(false).filter(t => t.due < wk && !(t.kind == 'g' ? t.g.owner : t.x.owner) && !(t.x && t.x.auto)) : [];
  const shows = D.events.filter(e => { const d = dt(e.date); return d >= TODAY && d < TODAY + 14 * DAY; }).sort((a, b) => dt(a.date) - dt(b.date));
  const chase = mine ? workOf(me).items.filter(({e}) => dt(e.date) >= TODAY && dt(e.date) < TODAY + 45 * DAY) : [];
  const hr = new Date().getHours(), hi = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + (M0 && mine ? ', ' + esc(M0.name) : '');
  const row = t => { const c = t.kind == 'g' ? '#56657b' : evCol(t.e), when = t.due < TODAY ? `<em>${Math.round((TODAY - t.due) / DAY)}d late</em>` : t.due == TODAY ? '' : fmtS(t.due);
    return t.kind == 'g' ? `<label class="ag"><input type="checkbox" data-gtask="${t.g.id}"><div class="ag-t"><b>${esc(t.g.t)}</b><span><i style="--c:${c}"></i>General${when ? ' · ' + when : ''}</span></div>${mine ? '' : ownSel(`data-gown="${t.g.id}"`, t.g.owner)}</label>`
      : `<label class="ag"><input type="checkbox" data-task="${t.x.id}" data-ev="${t.e.id}" ${t.x.auto ? 'disabled' : ''}><div class="ag-t"><b>${esc(t.x.t)}</b><span><i style="--c:${c}"></i><a href="#ev-${t.e.id}">${esc(t.e.name)}</a>${when ? ' · ' + when : ''}${t.x.auto ? ' · ticks itself' : ''}</span></div>${mine ? '' : ownSel(`data-town="${t.x.id}" data-ev="${t.e.id}"`, t.x.owner)}</label>`; };
  const sec = (title, list, empty, cls) => list.length || empty ? `<section class="card md-sec ${cls || ''}"><div class="md-st"><h3>${title}</h3>${list.length ? `<span>${list.length}</span>` : ''}</div>${list.map(row).join('') || `<p class="ag-empty">${empty}</p>`}</section>` : '';
  return `<div class="md"><div class="md-h"><div><small>${fmtD(iso(TODAY)).full}</small><h1>${hi}</h1></div>
   <div class="seg"><button class="${mine ? 'on' : ''}" data-dayall="0">My tasks</button><button class="${mine ? '' : 'on'}" data-dayall="1">Everyone</button></div></div>
   <div class="md-sum"><div class="${late.length ? 'bad' : ''}"><b>${late.length}</b><span>Overdue</span></div><div><b>${today.length}</b><span>Today</span></div><div><b>${soon.length}</b><span>This week</span></div>${mine ? `<div><b>${chase.length}</b><span>Vendors to chase</span></div>` : `<div><b>${shows.length}</b><span>Shows in 2 weeks</span></div>`}</div>
   ${shows.length ? `<div class="md-shows">${shows.map(e => { const n = Math.round((dt(e.date) - TODAY) / DAY); return `<a class="md-show" href="#${n <= 1 ? 'show' : 'ev'}-${e.id}"><span class="ag-tag">${n == 0 ? 'Today' : n == 1 ? 'Tomorrow' : 'In ' + n + ' days'}</span><b>${esc(e.name)}</b><span>${fmtD(e.date).dow}, ${fmtD(e.date).mon} ${fmtD(e.date).day}${V(e.venue) ? ' · ' + esc(V(e.venue).name) : ''}</span></a>`; }).join('')}</div>` : ''}
   <form id="mdform" class="md-add"><input id="md-text" placeholder="Add a task for today…" aria-label="New task for today" required><button class="pri" type="submit">Add</button></form>
   <div class="md-cols"><div>${sec('Overdue', late, '', 'late')}${sec('Today', today, late.length ? 'Nothing else due today.' : 'Nothing due today. Nice.')}${sec('This week', soon, '')}${free.length ? `<section class="card md-sec md-free"><div class="md-st"><h3>Nobody assigned yet</h3><span>${free.length}</span></div><p class="md-note">Due this week with no one on them. Pick a name to hand one out, or take it yourself.</p>${free.slice(0, 8).map(t => { const c = t.kind == 'g' ? '#56657b' : evCol(t.e), when = t.due < TODAY ? `<em>${Math.round((TODAY - t.due) / DAY)}d late</em>` : t.due == TODAY ? 'today' : fmtD(iso(t.due)).dow;
      return `<div class="ag"><div class="ag-t"><b>${esc(t.kind == 'g' ? t.g.t : t.x.t)}</b><span><i style="--c:${c}"></i>${t.kind == 'g' ? 'General' : `<a href="#ev-${t.e.id}">${esc(t.e.name)}</a>`} · ${when}</span></div>${t.kind == 'g' ? ownSel(`data-gown="${t.g.id}"`, '', 'Assign') : ownSel(`data-town="${t.x.id}" data-ev="${t.e.id}"`, '', 'Assign')}</div>`; }).join('')}${free.length > 8 ? `<p class="ag-empty"><a href="#" data-dayall="1">See all ${free.length} under Everyone ›</a></p>` : ''}</section>` : ''}</div>
   ${mine && chase.length ? `<div>${`<section class="card md-sec"><div class="md-st"><h3>Vendors to chase</h3><span>${chase.length}</span></div>${chase.slice(0, 12).map(({e, i}) => `<a class="ag ag-link" href="#ev-${e.id}"><div class="ag-t"><b>${esc(i.svc)}${who(i) ? ' · ' + esc(who(i).name) : i.vname ? ' · ' + esc(i.vname) : ''}</b><span><i style="--c:${evCol(e)}"></i>${esc(e.name)}</span></div>${stamp(i.status)}</a>`).join('')}${chase.length > 12 ? `<p class="ag-empty">+ ${chase.length - 12} more</p>` : ''}</section>`}</div>` : ''}</div>
   ${mine ? `<p class="md-foot">Showing tasks assigned to ${M0 ? esc(M0.name) : 'you'}. ${ME && ME.id ? '' : `<a href="#" data-meset="">Not ${M0 ? esc(M0.name) : 'you'}?</a>`}</p>` : ''}</div>`;
}
document.addEventListener('submit', ev => { if (ev.target.id != 'mdform') return; ev.preventDefault(); ev.stopImmediatePropagation();
  const t = document.getElementById('md-text').value.trim(); if (!t) return;
  (D.tasks = D.tasks || []).push({id: 'g' + uid(), t, date: iso(TODAY), done: false, owner: S.dayAll ? '' : meId()}); save(); render(); toast('Added to today');
  setTimeout(() => { const i = document.getElementById('md-text'); if (i) i.focus(); }, 30); }, true);
document.addEventListener('click', ev => { const b = ev.target.closest('[data-dayall],[data-meset]'); if (!b) return; ev.preventDefault();
  if (b.dataset.dayall !== undefined) S.dayAll = b.dataset.dayall == '1';
  else { try { b.dataset.meset ? localStorage.setItem('singdesk-me', b.dataset.meset) : localStorage.removeItem('singdesk-me'); } catch (_) {} }
  render(); });

/* bottom sheet: slides up, drag it down (or tap outside) to close */
function closeSheet() { const s = document.querySelector('.modal.sheet'); if (!s) return; const p = s.firstElementChild;
  p.style.transition = 'transform .22s cubic-bezier(.3,.6,.4,1)'; p.style.transform = 'translateY(105%)'; s.classList.add('closing');
  setTimeout(() => { if (s.isConnected) document.getElementById('layer').innerHTML = ''; }, 220); }
(() => { let y0 = null, dy = 0, p = null;
  document.addEventListener('touchstart', ev => { const s = ev.target.closest('.modal.sheet>div'); if (!s) return; if (s.scrollTop > 0 && !ev.target.closest('.grab')) return; p = s; y0 = ev.touches[0].clientY; dy = 0; p.style.transition = 'none'; }, {passive: true});
  document.addEventListener('touchmove', ev => { if (y0 == null) return; dy = Math.max(0, ev.touches[0].clientY - y0); p.style.transform = `translateY(${dy}px)`; }, {passive: true});
  document.addEventListener('touchend', () => { if (y0 == null) return; y0 = null; if (dy > 70) closeSheet(); else { p.style.transition = 'transform .2s'; p.style.transform = ''; } });
})();

/* Show-day mode: one phone screen for the day itself. Now / next on the run of show, everyone's number, who has arrived */
const t12 = t => { if (!t) return ''; const [h, m] = t.split(':'); const H = +h; return (H % 12 || 12) + ':' + m + (H < 12 ? ' AM' : ' PM'); };
const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function arriveOf(e, i) { const r = (e.ros || []).slice().sort((a, b) => (a.time || '').localeCompare(b.time || '')), n = normN(nameOf(i)), s = normN(i.svc);
  const hit = r.find(x => { const w = normN((x.who || '') + ' ' + (x.what || '')); return n && w.includes(n) || s && w.includes(s); }) || r.find(x => x.kind == 'Load-in'); return hit ? hit.time : ''; }
function confirmText(e, i) { const v = V(e.venue), a = arriveOf(e, i);
  return `Hi ${nameOf(i) || ''}, this is ${(M(meId()) || {}).name || 'SING'} from SING Entertainment. Confirming ${i.svc} for ${e.name} on ${fmtD(e.date).full}${v ? ' at ' + v.name + (v.addr ? ', ' + v.addr : '') : ''}.${a ? ' Please arrive by ' + t12(a) + '.' : ''} ${S.pub ? ' Please confirm here: ' + vendorLink(e, i) : ' Reply here to confirm.'} Thank you!`; }
function showDay(id) { const e = E(id); if (!e) return '<p class="mut">Project not found.</p>';
  const r = (e.ros || []).slice().sort((a, b) => (a.time || '').localeCompare(b.time || '')), v = V(e.venue), isToday = dt(e.date) == TODAY, nw = nowHM();
  const nowI = isToday ? r.reduce((k, x, j) => x.time && x.time <= nw ? j : k, -1) : -1, nxt = r[nowI + 1], ci = e.checkin || {};
  const booked = e.items.filter(i => i.status == 'booked' && !i.fee && (who(i) || i.vname)), inn = booked.filter(i => ci[i.id]).length;
  const tasks = plan(e).list.filter(x => !x.done && x.due <= TODAY + DAY), days = Math.round((dt(e.date) - TODAY) / DAY);
  const call = p => { const d = String(p || '').replace(/[^\d+]/g, ''); return d ? `<a class="sd-ib" href="tel:${esc(d)}" aria-label="Call"><svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg></a>` : ''; };
  return `<div class="sd"><a class="crumb" href="#ev-${e.id}">← ${esc(e.name)}</a>
  <div class="sd-hero"><div><span class="ag-tag">${isToday ? 'Show day' : days > 0 ? 'In ' + days + (days == 1 ? ' day' : ' days') : 'Past show'}</span><h1>${esc(e.name)}</h1><p>${fmtD(e.date).full}</p>
   ${v ? `<a class="sd-addr" href="https://maps.apple.com/?q=${encodeURIComponent((v.name || '') + ' ' + (v.addr || ''))}" target="_blank" rel="noopener">${esc(v.name)}${v.addr ? ' · ' + esc(v.addr) : ''} ↗</a>` : '<p class="sd-warn">No venue set</p>'}</div>
   <div class="sd-now">${isToday && nowI >= 0 ? `<small>Now</small><b>${esc(r[nowI].what)}</b><span>since ${t12(r[nowI].time)}</span>` : `<small>${r.length ? 'First' : 'Run of show'}</small><b>${r.length ? esc(r[0].what) : 'Not written yet'}</b><span>${r.length ? t12(r[0].time) : ''}</span>`}
   ${nxt && nowI >= 0 ? `<div class="sd-next"><small>Next</small> ${t12(nxt.time)} · ${esc(nxt.what)}</div>` : ''}</div></div>
  <div class="sd-cols"><section class="card md-sec"><div class="md-st"><h3>Run of show</h3><span>${r.length}</span><a class="sm sd-edit" href="#ev-${e.id}">Edit</a></div>
   ${r.map((x, j) => `<label class="sd-r ${x.done ? 'done' : ''} ${j == nowI ? 'now' : ''}"><input type="checkbox" data-rosdone="${x.id}" ${x.done ? 'checked' : ''}><time>${t12(x.time)}</time><div class="ag-t"><b>${esc(x.what)}</b>${x.who || x.note ? `<span>${esc([x.who, x.note].filter(Boolean).join(' · '))}</span>` : ''}</div></label>`).join('') || '<p class="ag-empty">No run of show yet. Add it on the project\'s Schedule tab.</p>'}</section>
  <div class="sd-side"><section class="card md-sec"><div class="md-st"><h3>Vendors</h3><span>${inn} of ${booked.length} here</span></div>
   ${booked.map(i => { const w = who(i), ph = phoneOf(i), a = arriveOf(e, i), here = ci[i.id]; return `<div class="sd-v ${here ? 'here' : ''}"><div class="ag-t"><b>${esc(nameOf(i) || i.svc)}</b><span>${normN(i.svc) == normN(nameOf(i)) ? '' : esc(i.svc)}${a ? (normN(i.svc) == normN(nameOf(i)) ? '' : ' · ') + 'arrive ' + t12(a) : ''}${here ? ' · <em class="ok">here ' + esc(here) + '</em>' : i.vconf ? ' · <em class="ok">confirmed</em>' : ''}${i.w9file ? ' · W-9 in' : ''}</span></div>
    ${call(ph)}${waNum(ph) ? `<button class="sd-ib wa" data-sdwa="${i.id}" aria-label="WhatsApp ${esc(nameOf(i))}"><svg viewBox="0 0 24 24"><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19.1z"/></svg></button>` : ''}${S.pub && !here ? `<button class="sd-ib" data-vlink="${i.id}" aria-label="Copy confirm link" title="Copy confirm link"><svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></button>` : ''}<button class="sm ${here ? '' : 'pri'}" data-checkin="${i.id}">${here ? 'Undo' : 'Arrived'}</button></div>`; }).join('') || '<p class="ag-empty">No booked vendors yet.</p>'}
   ${booked.some(i => waNum(phoneOf(i))) ? `<p class="md-note" style="margin-top:8px">The WhatsApp button sends a ready confirmation with the date, address and arrival time.</p>` : ''}</section>
   <section class="card md-sec"><div class="md-st"><h3>Client and venue</h3></div>
    <div class="sd-v"><div class="ag-t"><b>${esc(e.contact || e.client || 'Client')}</b><span>${esc(e.client || '')}${e.email ? ' · ' + esc(e.email) : ''}</span></div>${call(e.phone)}${e.email ? `<a class="sd-ib" href="mailto:${esc(e.email)}" aria-label="Email">✉</a>` : ''}</div>
    ${v ? `<div class="sd-v"><div class="ag-t"><b>${esc(v.name)}</b><span>${esc(String(v.ct || '').split(';')[0])}</span></div>${call(String(v.ph || '').split(/[;(]/)[0])}</div>` : ''}</section>
   ${tasks.length ? `<section class="card md-sec"><div class="md-st"><h3>Still open</h3><span>${tasks.length}</span></div>${tasks.map(x => `<label class="ag"><input type="checkbox" data-task="${x.id}" data-ev="${e.id}" ${x.auto ? 'disabled' : ''}><div class="ag-t"><b>${esc(x.t)}</b><span>${M(x.owner) ? esc(M(x.owner).name) : 'Unassigned'}${x.due < TODAY ? ' · <em>late</em>' : ''}</span></div></label>`).join('')}</section>` : ''}
  </div></div></div>`;
}
document.addEventListener('click', ev => { const b = ev.target.closest('[data-checkin],[data-sdwa]'); if (!b) return; const e = E(route().slice(5)); if (!e) return; ev.preventDefault();
  if (b.dataset.checkin) { const c = e.checkin = e.checkin || {}; if (c[b.dataset.checkin]) delete c[b.dataset.checkin]; else c[b.dataset.checkin] = t12(nowHM()); save(); render(); }
  else { const i = e.items.find(x => x.id == b.dataset.sdwa); if (i) { whatsapp(phoneOf(i), confirmText(e, i)); logMail(e, 'wa', phoneOf(i), 'Show-day confirmation'); } } });
document.addEventListener('change', ev => { const t = ev.target; if (!t.dataset || t.dataset.rosdone === undefined) return; const e = E(route().slice(5)); if (!e) return;
  const x = (e.ros || []).find(r => r.id == t.dataset.rosdone); if (x) { x.done = t.checked; save(); render(); } });

/* Links for people outside the team (client page, vendor confirm) + the morning-email snapshot + Ticket Tailor.
   They need the `desk` server function; the app pings it and switches these buttons on by itself once it answers. */
S.pub = null;
const tok = () => { const a = new Uint8Array(18); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const pubUrl = q => location.origin + '/p.html?' + q;
async function pubPing() { if (!LIVE || !CFG.url) return; try { const r = await fetch(CFG.url + '/functions/v1/desk?action=ping'); const j = await r.json(); if (j && j.ok) { S.pub = j; render(); } } catch (_) {} }
setTimeout(pubPing, 1500);
function clientView(e) { const f = fin(e), v = V(e.venue), c = cfg();
  return {name: e.name, date: fmtD(e.date).full, venue: v ? v.name : '', addr: v ? v.addr || '' : '', guests: e.guests || 0, client: e.contact || e.client || '',
    total: TIX(e) ? 0 : f.price, paid: f.inn, balance: TIX(e) ? 0 : f.due,
    invoices: (e.invoices || []).filter(x => !x.void).map(x => ({no: x.no, date: x.date, due: x.due, amt: invTot(x), state: invState(e, x), paid: paidOn(e, x), link: x.qbo && x.qbo.link || ''})).filter(x => x.state != 'draft'),
    items: e.items.filter(i => !i.fee).map(i => ({svc: i.svc, ok: i.status == 'booked'})), prop: propView(e),
    co: {name: c.co.name, email: c.co.email, phone: c.co.phone, pay: c.pay || ''}};
}
function vendorView(e, i) { const v = V(e.venue), c = cfg();
  return {name: nameOf(i) || '', svc: i.svc, event: e.name, date: fmtD(e.date).full, venue: v ? v.name : '', addr: v ? v.addr || '' : '', amount: icost(i) || 0, arrive: t12(arriveOf(e, i)),
    contact: (M(itemOwner(e, i)) || {}).name || c.co.name, email: c.co.email, phone: c.co.phone || ''};
}
function shareClient(e) { e.share = e.share || {token: tok(), at: iso(TODAY)}; e.share.view = clientView(e); save(); return pubUrl('c=' + e.share.token); }
function vendorLink(e, i) { e.vshare = e.vshare || {token: tok(), items: {}}; e.vshare.items = e.vshare.items || {}; e.vshare.items[i.id] = vendorView(e, i); save(); return pubUrl('v=' + e.vshare.token + '&i=' + i.id); }
function digestSnap() { const m = {}, add = (k, x) => (m[k] = m[k] || []).push(x), wk = TODAY + 8 * DAY;
  D.events.forEach(e => plan(e).list.forEach(x => { if (!x.done && x.owner && x.due < wk) add(x.owner, {t: x.t, ev: e.name, due: iso(x.due)}); }));
  (D.tasks || []).forEach(g => { if (!g.done && g.owner && dt(g.date) < wk) add(g.owner, {t: g.t, ev: 'General', due: g.date}); });
  return {members: m, shows: D.events.filter(e => dt(e.date) >= TODAY && dt(e.date) < wk).map(e => ({name: e.name, date: e.date}))}; }
// keep what outsiders see (and the morning email) in step with the desk, checked once a minute
function pubRefresh() { if (!LIVE || !ME) return; let ch = false;
  D.events.forEach(e => { if (e.share) { const v = clientView(e); if (JSON.stringify(v) != JSON.stringify(e.share.view)) { e.share.view = v; ch = true; } }
    if (e.vshare && e.vshare.items) Object.keys(e.vshare.items).forEach(id => { const i = e.items.find(x => x.id == id); if (!i) return; const v = vendorView(e, i); if (JSON.stringify(v) != JSON.stringify(e.vshare.items[id])) { e.vshare.items[id] = v; ch = true; } }); });
  const d = digestSnap(), g = D.digest || {}; if (JSON.stringify(d) != JSON.stringify({members: g.members, shows: g.shows})) { D.digest = {...d, at: new Date().toISOString()}; ch = true; }
  if (ch) save(); }
setInterval(pubRefresh, 60000); setTimeout(pubRefresh, 8000);
async function copyText(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg || 'Link copied'); } catch (_) { prompt('Copy this link', t); } }
function shareBar(e) {
  if (!S.pub) return `<div class="shr off"><b>Private client link</b><span>Turns on once the server piece is installed. Until then this page is a preview for the team.</span></div>`;
  const on = !!e.share;
  return `<div class="shr"><div><b>${on ? 'Client link is live' : 'Share this page with the client'}</b><span>${on ? 'They see what you see here: totals, invoices with a Pay button, what is confirmed. It updates by itself.' : 'Creates a private link only the client has. No sign-in needed.'}</span></div>
   <div class="row"><button class="sm pri" data-shr="copy">${on ? 'Copy link' : 'Create link'}</button>${on ? `<button class="sm" data-shr="text">Text it</button><button class="sm" data-shr="mail">Email it</button><button class="sm ghost" data-shr="off">Turn off</button>` : ''}</div></div>`; }
document.addEventListener('click', ev => { const b = ev.target.closest('[data-shr],[data-vlink],[data-ttsync],[data-ttpick]'); if (!b) return; ev.preventDefault();
  const e = cur() || E(route().replace(/^client-/, '')); if (!e) return; const d = b.dataset;
  if (d.shr == 'off') { delete e.share; save(); render(); toast('Client link turned off'); return; }
  if (d.shr) { const u = shareClient(e); render();
    if (d.shr == 'copy') copyText(u, 'Client link copied');
    if (d.shr == 'text') location.href = 'sms:' + (e.phone ? String(e.phone).replace(/[^\d+]/g, '') : '') + '?&body=' + encodeURIComponent(`Here is your event page for ${e.name}: ${u}`);
    if (d.shr == 'mail') compose(e.email || '', 'Your event page: ' + e.name, `Hi ${evars(e).client},\n\nHere is your private page for ${e.name}. It shows what is confirmed, your invoices and how to pay:\n${u}\n\nThank you,\n${cfg().co.name}`);
    return; }
  if (d.vlink) { const i = e.items.find(x => x.id == d.vlink); if (i) copyText(vendorLink(e, i), 'Confirm link copied: send it to ' + (nameOf(i) || 'the vendor')); return; }
  if (d.ttsync !== undefined) { ttSync(e); return; }
  if (d.ttpick !== undefined) { e.tt = d.ttpick; render(); ttSync(e); } });
document.addEventListener('change', ev => { if (ev.target.id != 'tt-pick') return; const e = cur(); if (!e) return; e.tt = ev.target.value; save(); if (e.tt) ttSync(e); else render(); });
async function ttList() { const s = (await SB.auth.getSession()).data.session; const r = await fetch(CFG.url + '/functions/v1/desk?action=tt-events', {headers: {Authorization: 'Bearer ' + (s ? s.access_token : ''), apikey: CFG.key}});
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Ticket Tailor did not answer'); S.ttEvents = j.events; S.ttAt = j.at; return j.events; }
async function ttSync(e) { try { setStatus('Syncing tickets…', 'busy'); const l = await ttList(), x = e.tt && l.find(v => v.id == e.tt);
    if (x) { e.tixSold = x.sold; e.pay = e.pay || []; let p = e.pay.find(q => q.id == 'tt-' + x.id); if (!p) { p = {id: 'tt-' + x.id, dir: 'in', who: 'Ticket Tailor', cat: 'Tickets', method: 'Card'}; e.pay.push(p); }
      Object.assign(p, {amt: x.money, memo: `Ticket Tailor: ${x.sold} tickets (synced ${fmtS(TODAY)})`, date: iso(TODAY)}); e.ttAt = new Date().toISOString(); save(); toast(`${x.sold} tickets · ${$(x.money)} from Ticket Tailor`); }
    setStatus('Saved', 'ok'); render(); } catch (err) { setStatus('Sync failed', 'err'); toast(err.message); } }
function ttPanel(e) { if (!S.pub || !S.pub.tt) return `<div class="shr off"><b>Ticket Tailor</b><span>${S.pub ? 'Add the Ticket Tailor API key on the server to pull ticket sales in here.' : 'Ticket sales sync turns on once the server piece is installed.'}</span></div>`;
  const l = S.ttEvents || [];
  return `<div class="shr"><div><b>Ticket Tailor</b><span>${e.tt ? `${e.tixSold || 0} tickets sold${e.ttAt ? ' · synced ' + new Date(e.ttAt).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : ''}. Sales count as money in.` : 'Link this show to its Ticket Tailor event to pull in ticket sales.'}</span></div>
   <div class="row">${l.length ? `<select id="tt-pick" class="pill-sel" aria-label="Ticket Tailor event"><option value="">Pick the event…</option>${l.map(x => `<option value="${x.id}" ${x.id == e.tt ? 'selected' : ''}>${esc(x.name)} · ${esc(x.date)}</option>`).join('')}</select>` : ''}<button class="sm ${e.tt ? 'pri' : ''}" data-ttsync>${e.tt ? 'Sync now' : l.length ? 'Refresh list' : 'Load events'}</button></div></div>`; }
