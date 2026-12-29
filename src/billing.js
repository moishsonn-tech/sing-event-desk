/* ---- Invoices, emails from the office mailbox, follow-up reminders ----
   Emails open ready to send in Gmail as the office mailbox (nothing is sent without a person pressing Send).
   Reminders come due on the schedule in Settings; each one can be stopped, skipped or re-timed on its own. */
const CFGD={co:{name:'SING Entertainment',addr:'',phone:'',email:'office@singentertainment.net',web:'singentertainment.net'},
 pay:'',terms:14,dep:50,mailbox:'office@singentertainment.net',
 rem:{inv:{on:true,every:7,max:3},vend:{on:true,every:3,max:2},w9:{on:true,every:7,max:3}},
 tpl:{
  ask:{su:'Availability for {date}: {service}',body:'Hi {vendor},\n\nWe are producing {event} on {date} at {venue} for about {guests} guests. Are you available for {service}, and what would your price be?\n\nThank you,\n{sender}\nSING Entertainment'},
  vend:{su:'Following up: {service} on {date}',body:'Hi {vendor},\n\nJust following up on our note about {service} for {event} on {date}. Could you let us know your availability and price?\n\nThank you,\n{sender}\nSING Entertainment'},
  inv:{su:'Invoice {invoice} from SING Entertainment: {event}',body:'Hi {client},\n\nAttached is invoice {invoice} for {event} on {date}. Amount due: {amount}, by {due}.\n\n{pay}\n\nThank you,\n{sender}\nSING Entertainment'},
  invrem:{su:'Reminder: invoice {invoice}, {balance} due',body:'Hi {client},\n\nA friendly reminder that invoice {invoice} for {event} has {balance} outstanding. It was due {due}. If you have already sent payment, thank you, and please ignore this note.\n\n{pay}\n\nThank you,\n{sender}\nSING Entertainment'},
  book:{su:'Booking confirmed: {service} for {event}, {date}',body:'Hi {vendor},\n\nThis confirms SING Entertainment is booking you for {service} at {event} on {date} at {venue}, for {amount}.\n\nPlease send your invoice and a signed W-9 to this email. We will follow up with the schedule and day-of details.\n\nThank you,\n{sender}\nSING Entertainment'},
  prop:{su:'Your proposal from SING Entertainment: {event}',body:'Hi {client},\n\n{intro}\n\n{details}\n\nTotal: {total}\n\nThank you,\n{sender}\nSING Entertainment'},
  final:{su:'Final details for {event}, {date}',body:'Hi {client},\n\nWe are almost there. Here are the final details for {event} on {date} at {venue}:\n\n• Guests: {guests}\n• Balance due: {balance}\n\n{pay}\n\nPlease confirm the final headcount and let us know about any last changes.\n\nThank you,\n{sender}\nSING Entertainment'},
  w9:{su:'W-9 needed: {event}',body:'Hi {vendor},\n\nThanks for working with us on {event}. Before we can send payment we need a signed W-9 on file. Please reply with it attached.\n\nThank you,\n{sender}\nSING Entertainment'}}};
const TPLN={prop:['Proposal email','When you send the proposal (step 2). {intro} is the opening note, {details} the link or the list of lines'],final:['Final details to the client','From step 7, a few days before the show'],ask:['Availability request','To a vendor or venue, from the Ask button'],vend:['Vendor follow-up','When a vendor has not answered'],inv:['Invoice email','Goes with the invoice PDF'],invrem:['Payment reminder','When an invoice is past due'],book:['Booking confirmation','When you press Book on an item'],w9:['W-9 request','To a booked vendor with no W-9 on file']};
const REMN={inv:['Payment reminders','To the client once an invoice is past due. Stops by itself when the invoice is paid.','invrem'],vend:['Vendor follow-ups','When a vendor has not answered an availability request. Stops by itself once their price is entered or the status changes.','vend'],w9:['W-9 requests','To booked vendors with no W-9 on file. Stops by itself once the W-9 is marked received.','w9']};
function cfg(){const c=D.cfg||{},m=(a,b)=>({...a,...(b||{})});
 return{...CFGD,...c,co:m(CFGD.co,c.co),rem:Object.fromEntries(Object.keys(CFGD.rem).map(k=>[k,m(CFGD.rem[k],(c.rem||{})[k])])),tpl:Object.fromEntries(Object.keys(CFGD.tpl).map(k=>[k,m(CFGD.tpl[k],(c.tpl||{})[k])]))}}
function setCfg(path,v){D.cfg=JSON.parse(JSON.stringify(D.cfg||{}));const p=path.split('.');let o=D.cfg;p.slice(0,-1).forEach(k=>o=o[k]=o[k]||{});o[p[p.length-1]]=v}
const $2=n=>(n<-.004?'-':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const r2=n=>Math.round(n*100)/100;
const emails=s=>String(s||'').match(/[\w.+'-]+@[\w-]+(\.[\w-]+)+/g)||[];
const mailOf=i=>{const w=who(i);return w?emails(i.svc=='Venue'?w.em:w.email)[0]||'':''};
const nameOf=i=>{const w=who(i);if(!w)return'';if(i.svc=='Venue'){const n=String(w.ct||'').split(/[;,]/)[0].trim();return n&&!/^(unknown|tbd|hidden)/i.test(n)&&!/office|department/i.test(n)?n.split(' ')[0]:'there'}return w.name};
const longD=x=>fmtD(x).full.replace(/^\w+, /,'');
function fill(t,v){return String(t||'').replace(/\{(\w+)\}/g,(m,k)=>v[k]!=null?String(v[k]):m).replace(/\n{3,}/g,'\n\n')}
function evars(e){const v=V(e.venue);return{client:(e.contact||e.client||'').split(' ')[0]||'there',event:e.name,date:fmtD(e.date).full,venue:v?v.name:'the venue (to be confirmed)',guests:e.guests,sender:(ME&&ME.name)||'The SING team',pay:cfg().pay}}
/* Branded email: Gmail's compose link takes plain text only, so the designed SING email (logo, gold rule, footer)
   is put on the clipboard as rich HTML and Gmail opens with To and Subject filled: one paste and it's ready. */
const EMAIL_LOGO='https://desk.singentertainment.net/icons/email-logo.png';
function emailHtml(body){const c=cfg(),paras=String(body||'').split(/\n{2,}/).map(p=>`<p style="margin:0 0 14px">${esc(p).replace(/\n/g,'<br>').replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" style="color:#1f5fbf">${u}</a>`)}</p>`).join('');
 return`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef5;padding:24px 10px;font-family:Helvetica,Arial,sans-serif"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden">
 <tr><td style="background:#06142b;padding:22px 28px;border-bottom:4px solid #f4cd5e"><img src="${EMAIL_LOGO}" width="96" alt="SING Entertainment" style="display:block;border:0;width:96px;height:auto"></td></tr>
 <tr><td style="padding:28px 28px 14px;color:#0b1b33;font-size:15px;line-height:1.6">${paras}</td></tr>
 <tr><td style="padding:16px 28px;background:#f3f6fa;color:#45536a;font-size:12px;line-height:1.5;border-top:1px solid #e3e8f0"><b style="color:#06142b">${esc(c.co.name)}</b>${c.co.phone?' &middot; '+esc(c.co.phone):''} &middot; <a href="mailto:${esc(c.mailbox)}" style="color:#45536a">${esc(c.mailbox)}</a> &middot; <a href="https://${esc(c.co.web)}" style="color:#45536a">${esc(c.co.web)}</a></td></tr></table></td></tr></table>`}
function compose(to,su,body){const c=cfg(),rich=c.rich!==false&&window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write;
 if(rich){try{navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([emailHtml(body)],{type:'text/html'}),'text/plain':new Blob([body],{type:'text/plain'})})]).catch(()=>plainCopy(body))}catch(x){plainCopy(body)}}
 const u='https://mail.google.com/mail/?authuser='+encodeURIComponent(c.mailbox)+'&view=cm&fs=1&tf=1&to='+encodeURIComponent(to||'')+'&su='+encodeURIComponent(su)+(rich?'':'&body='+encodeURIComponent(body));
 const w=window.open(u,'_blank');if(w){try{w.opener=null}catch(x){}}else{plainCopy(body);toast('Pop-up blocked. The email text is copied: paste it into Gmail.')}
 if(rich&&w)pasteHint();
 if(!to)toast('No email address on file. Fill in the To line in Gmail.')}
function plainCopy(body){try{navigator.clipboard.writeText(body)}catch(x){}}
function pasteHint(){const mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);let seen=0;try{seen=localStorage.getItem('singdesk_paste_hint')}catch(x){}
 if(seen)return toast('Branded email copied: paste it into Gmail ('+(mac?'⌘V':'Ctrl+V')+')');try{localStorage.setItem('singdesk_paste_hint','1')}catch(x){}
 setTimeout(()=>{document.getElementById('layer').innerHTML=`<div class="modal" data-close><div style="max-width:440px;text-align:center"><div class="pk-ico" aria-hidden="true">✉</div><h2>Your branded email is copied</h2><p class="mut">In the Gmail window, click into the message and press <b>${mac?'⌘ V':'Ctrl V'}</b>. The SING logo, text and footer drop in, ready to send.</p><div class="row" style="justify-content:center;margin-top:14px"><button class="pri" data-close>Got it</button></div><p class="sm mut" style="margin-top:12px">Prefer plain emails? Turn this off in Settings.</p></div></div>`},60)}
function logMail(e,kind,to,su){(e.mail=e.mail||[]).unshift({id:uid(),at:new Date().toISOString(),kind,to,su,by:(ME&&ME.id)||''});if(e.mail.length>200)e.mail.length=200}

/* availability requests (the Ask button) */
function ask(e,i){const w=who(i);if(!w)return false;const v={...evars(e),vendor:nameOf(i),service:i.svc},t=cfg().tpl.ask,to=mailOf(i),su=fill(t.su,v);
 compose(to,su,fill(t.body,v));i.status='requested';i.asked=iso(TODAY);delete i.rem;logMail(e,'ask',to,su);return true}
function askList(e){const l=e.items.filter(i=>i.vendor&&i.status=='needed'),done=e.items.filter(i=>i.vendor&&i.status=='requested'&&i.asked==iso(TODAY));
 document.getElementById('layer').innerHTML=`<div class="modal" data-close><div class="askl"><h2>Send booking requests</h2><p class="mut">One tap per vendor: email opens in Gmail from ${esc(cfg().mailbox)}, WhatsApp opens the chat with the message written. Send it, then come back for the next.</p>
 ${l.map(i=>{const m=mailOf(i),ph=waNum(phoneOf(i));return`<div class="ask-r"><div class="ag-t"><b>${esc(who(i)?who(i).name:'')}</b><span>${esc(i.svc)}${!m&&!ph?' · <em>no email or phone on file</em>':''}</span></div>${m?`<button class="sm" data-askone="${i.id}">Email</button>`:''}${ph?`<button class="sm wa" data-wa="${i.id}" data-wakeep="1">WhatsApp</button>`:''}</div>`}).join('')||'<p class="ag-empty">Nobody left to ask. Pick a vendor on an item first.</p>'}
 ${done.length?`<p class="md-note" style="margin-top:12px">Asked today: ${done.map(i=>esc(who(i)?who(i).name:i.svc)).join(', ')}</p>`:''}
 <div class="row" style="margin-top:16px"><button data-close>Done</button></div></div></div>`}

/* invoices: kept on the event (e.invoices); payments in e.pay can point at one with p.inv */
const invTot=inv=>r2(inv.lines.reduce((a,l)=>a+(+l.amt||0),0));
const paidOn=(e,inv)=>r2(e.pay.filter(p=>p.dir=='in'&&p.inv==inv.id).reduce((a,p)=>a+p.amt,0));
function invState(e,inv){if(inv.void)return'void';if(invTot(inv)-paidOn(e,inv)<=.004)return'paid';if(!inv.sent)return'draft';return dt(inv.due)<TODAY?'overdue':'sent'}
const INVST={draft:['Not sent',''],sent:['Sent','s-quoted'],overdue:['Overdue','s-needed'],paid:['Paid','s-booked'],void:['Void','']};
function invNo(){const y=new Date().getFullYear(),n=D.events.flatMap(e=>e.invoices||[]).map(x=>String(x.no||'')).filter(x=>x.startsWith(y+'-')).map(x=>+x.split('-')[1]||0);return y+'-'+String(Math.max(0,...n)+1).padStart(3,'0')}
function newInvoice(e,kind,o){const f=fin(e),c=cfg();let lines;
 if(kind=='deposit'){const p=+o.pct||c.dep;lines=[{d:`Deposit (${p}%) for ${e.name}, ${longD(e.date)}`,amt:r2(f.price*p/100)}]}
 else if(kind=='itemized'){lines=e.items.filter(i=>sell(e,i)>0).map(i=>({d:i.svc+(i.qty>1?' x'+i.qty:''),amt:r2(sell(e,i))}));if(f.inn)lines.push({d:'Less payments received',amt:-r2(f.inn)})}
 else lines=[{d:o.desc||e.name,amt:r2(+o.amt||0)}];
 const inv={id:'v'+uid(),no:invNo(),kind,date:iso(TODAY),due:o.due||iso(TODAY+c.terms*DAY),lines,sent:'',void:false};
 if(invTot(inv)<=0)return toast(kind=='custom'?'Enter an amount':'Nothing to invoice yet: add prices to the items first'),null;
 (e.invoices=e.invoices||[]).push(inv);return inv}

let PDFLIB=null;
function loadPdf(){return PDFLIB||(PDFLIB=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
 s.integrity='sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/';s.crossOrigin='anonymous';s.onload=()=>ok(window.jspdf.jsPDF);s.onerror=()=>{PDFLIB=null;s.remove();no(new Error('pdf'))};document.head.append(s)}))}
function logoPng(){return new Promise(ok=>{const svg=LOGO.replace(/class="logo"/,'').replace('<svg','<svg width="364" height="216"'),im=new Image();
 im.onload=()=>{const c=document.createElement('canvas');c.width=364;c.height=216;c.getContext('2d').drawImage(im,0,0,364,216);try{ok(c.toDataURL('image/png'))}catch(x){ok(null)}};im.onerror=()=>ok(null);
 im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}
const pdfTxt=s=>String(s??'').replace(/[‒-―−]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...').replace(/[^\x00-\xff]/g,'');
async function invoicePdf(e,inv){let J;try{J=await loadPdf()}catch(x){toast('Could not load the PDF maker. Check the connection and try again.');return null}
 const c=cfg(),d=new J({unit:'pt',format:'letter'}),W=612,L=48,R=W-48,navy=[6,20,43],gold=[244,205,94],mut=[69,83,106],ink=[7,18,38],T=(s,x,y,o)=>d.text(pdfTxt(s),x,y,o);
 const st=invState(e,inv),tot=invTot(inv),paid=paidOn(e,inv),v=V(e.venue);
 d.setFillColor(...navy);d.rect(0,0,W,104,'F');d.setFillColor(...gold);d.rect(0,104,W,4,'F');
 const lg=await logoPng();if(lg)d.addImage(lg,'PNG',L,26,78,46);else{d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(22);T('SING',L,60)}
 d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(26);T('INVOICE',R,56,{align:'right'});d.setFont('helvetica','normal');d.setFontSize(11);d.setTextColor(...gold);T('No. '+inv.no,R,76,{align:'right'});
 let y=146;d.setTextColor(...ink);d.setFont('helvetica','bold');d.setFontSize(11);T(c.co.name,L,y);d.setFont('helvetica','normal');d.setFontSize(10);d.setTextColor(...mut);
 [...String(c.co.addr||'').split('\n'),c.co.phone,c.co.email,c.co.web].filter(Boolean).forEach(s=>{y+=14;T(s,L,y)});
 let ry=146;const kv=(k,val)=>{d.setTextColor(...mut);d.setFont('helvetica','normal');T(k,R-150,ry);d.setTextColor(...ink);d.setFont('helvetica','bold');T(val,R,ry,{align:'right'});ry+=16};
 d.setFontSize(10);kv('Invoice date',longD(inv.date));kv('Due date',longD(inv.due));kv('Event date',longD(e.date));if(st=='paid')kv('Status','PAID');
 y=Math.max(y,ry)+26;d.setDrawColor(211,219,230);d.line(L,y,R,y);y+=24;
 d.setFontSize(9);d.setTextColor(...mut);d.setFont('helvetica','bold');T('BILL TO',L,y);T('EVENT',W/2+10,y);y+=16;d.setFontSize(11);d.setTextColor(...ink);T(e.client,L,y);T(e.name,W/2+10,y);d.setFont('helvetica','normal');d.setFontSize(10);d.setTextColor(...mut);
 const bl=[e.contact&&e.contact!=e.client?'Attn: '+e.contact:'',...String(e.baddr||'').split('\n'),e.email].filter(Boolean),el=[fmtD(e.date).full,v?v.name:'',e.guests?e.guests+' guests':''].filter(Boolean);
 for(let k=0;k<Math.max(bl.length,el.length);k++){y+=14;if(bl[k])T(bl[k],L,y);if(el[k])T(el[k],W/2+10,y)}
 y+=30;d.setFillColor(238,242,247);d.roundedRect(L,y-14,R-L,24,4,4,'F');d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(44,58,80);T('DESCRIPTION',L+12,y+2);T('AMOUNT',R-12,y+2,{align:'right'});y+=28;
 d.setFont('helvetica','normal');d.setFontSize(10.5);
 inv.lines.forEach(l=>{const ls=d.splitTextToSize(pdfTxt(l.d),R-L-140);if(y+ls.length*14>700){d.addPage();y=60}d.setTextColor(...ink);d.text(ls,L+12,y);d.text(pdfTxt($2(+l.amt||0)),R-12,y,{align:'right'});y+=ls.length*14+6;d.setDrawColor(230,235,242);d.line(L,y-8,R,y-8);y+=6});
 if(y>620){d.addPage();y=60}y+=6;const tl=(k,val,b)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(b?12:10.5);d.setTextColor(...(b?ink:mut));T(k,R-200,y);d.setTextColor(...ink);T(val,R-12,y,{align:'right'});y+=b?22:18};
 tl('Total',$2(tot));if(paid)tl('Paid',$2(-paid));d.setFillColor(...navy);d.roundedRect(R-212,y-6,212,32,6,6,'F');d.setTextColor(255,255,255);d.setFont('helvetica','bold');d.setFontSize(12);T('Balance due',R-200,y+14);T($2(tot-paid),R-12,y+14,{align:'right'});y+=56;
 if(c.pay){if(y>660){d.addPage();y=60}d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(...mut);T('HOW TO PAY',L,y);y+=14;d.setFont('helvetica','normal');d.setFontSize(10);d.setTextColor(...ink);const ps=d.splitTextToSize(pdfTxt(c.pay),R-L);d.text(ps,L,y);y+=ps.length*13}
 if(inv.note){y+=12;const ns=d.splitTextToSize(pdfTxt(inv.note),R-L);d.setTextColor(...mut);d.text(ns,L,y)}
 const n=d.getNumberOfPages();for(let p=1;p<=n;p++){d.setPage(p);d.setFillColor(...gold);d.rect(0,780,W,12,'F');d.setFontSize(8.5);d.setTextColor(...mut);d.setFont('helvetica','normal');T('Thank you for working with '+c.co.name+'.',L,768);if(n>1)T('Page '+p+' of '+n,R,768,{align:'right'})}
 return{doc:d,name:pdfTxt('SING Invoice '+inv.no+' - '+e.name).replace(/[\\/:*?"<>|]+/g,'')+'.pdf'}}
async function downloadInvoice(e,inv){const p=await invoicePdf(e,inv);if(!p)return false;p.doc.save(p.name);return true}
async function emailInvoice(e,inv){if(!e.email)return toast('Add the client email under Bill to first');const ok=await downloadInvoice(e,inv);if(!ok)return;
 const tot=invTot(inv),v={...evars(e),invoice:inv.no,amount:$2(tot),balance:$2(tot-paidOn(e,inv)),due:longD(inv.due)},t=cfg().tpl.inv,su=fill(t.su,v);
 compose(e.email,su,fill(t.body,v));if(!inv.sent)inv.sent=iso(TODAY);logMail(e,'inv',e.email,su);save();render();toast('PDF downloaded: attach it in Gmail, then Send')}

/* follow-ups: nothing here sends by itself; due ones wait for a person to press Send */
function followups(){const c=cfg(),out=[];
 const add=(k,e,o,start,to,who,label)=>{const r=o.rem||{n:0,last:''},R=c.rem[k],every=Math.max(1,+(r.every||R.every)||7),max=Math.max(1,+(r.max||R.max)||1),next=r.last?dt(r.last)+every*DAY:start;
  const why=!R.on?'Turned off in Settings':e.rpause?'Paused for this project':r.off?'Stopped':r.n>=max?'All '+max+' sent':'';
  out.push({k,e,o,r,every,max,next,to,who,label,why,due:!why&&next<=TODAY})};
 D.events.forEach(e=>{if(e.stage=='Wrapped')return;
  (e.invoices||[]).forEach(inv=>{if(invState(e,inv)=='overdue')add('inv',e,inv,dt(inv.due)+DAY,e.email,e.client,'Invoice '+inv.no+' · '+$2(invTot(inv)-paidOn(e,inv))+' past due')});
  e.items.forEach(i=>{if(i.status=='requested'&&i.asked&&who(i))add('vend',e,i,dt(i.asked)+Math.max(1,+((i.rem||{}).every||c.rem.vend.every))*DAY,mailOf(i),who(i).name,i.svc+' · no answer yet')})});
 const seen=new Set();D.events.forEach(e=>e.items.forEach(i=>{if(e.stage=='Wrapped'||i.status!='booked'||i.svc=='Venue')return;const v=C(i.vendor);if(!v||v.w9||seen.has(v.id))return;seen.add(v.id);add('w9',e,v,dt(i.bookedAt||iso(TODAY)),emails(v.email)[0]||'',v.name,'W-9 missing')}));
 return out.sort((a,b)=>a.next-b.next)}
function fuObj(key){const[k,eid,oid]=key.split('|'),e=E(eid);if(!e)return{};return{k,e,o:k=='inv'?(e.invoices||[]).find(x=>x.id==oid):k=='vend'?e.items.find(x=>x.id==oid):C(oid)}}
function sendFollowup(key){const{k,e,o}=fuObj(key);if(!o)return;const c=cfg(),t=c.tpl[REMN[k][2]];let v=evars(e),to='';
 if(k=='inv'){const tot=invTot(o);v={...v,invoice:o.no,amount:$2(tot),balance:$2(tot-paidOn(e,o)),due:longD(o.due)};to=e.email}
 else if(k=='vend'){v={...v,vendor:nameOf(o),service:o.svc};to=mailOf(o)}
 else{v={...v,vendor:o.name};to=emails(o.email)[0]||''}
 const su=fill(t.su,v);compose(to,su,fill(t.body,v));const r=o.rem={...(o.rem||{n:0,last:''})};r.n=(r.n||0)+1;r.last=iso(TODAY);logMail(e,k=='inv'?'invrem':k,to,su)}
const fuKey=x=>x.k+'|'+x.e.id+'|'+x.o.id;
function fuRow(x){const K={inv:['Payment','s-needed'],vend:['Vendor','s-requested'],w9:['W-9','s-gold']}[x.k],key=fuKey(x),late=x.due&&x.next<TODAY,open=S.fuOpen==key;
 const when=x.why?esc(x.why):(x.due?(late?'Due since '+fmtS(x.next):'Due today'):'Next '+fmtS(x.next));
 return`<div class="fu2 ${x.due?'due':''}"><div class="fu2-m"><span class="stamp ${K[1]}">${K[0]}</span><div style="min-width:0"><div class="fu2-t"><b>${esc(x.who)}</b><span>${esc(x.e.name)}</span></div>
 <div class="fu2-s">${esc(x.label)}${x.to?'':' · <span style="color:var(--amb)">no email on file</span>'} · ${when}${x.r.n?' · sent '+x.r.n+' of '+x.max:''}</div></div></div>
 <div class="fu2-a">${x.due?`<button class="sm pri" data-fsend="${key}">Send</button>`:!x.why?`<button class="sm" data-fsend="${key}">Send now</button>`:''}<button class="sm ghost" data-fuopen="${key}" aria-expanded="${open}">${open?'Close':'More'}</button></div>
 ${open?`<div class="fu2-x">${x.k=='w9'?`<button class="sm" data-w9="${x.o.id}">W-9 received</button>`:''}${x.due?`<button class="sm" data-fskip="${key}">Skip once</button>`:''}${x.r.off?`<button class="sm" data-fon="${key}">Turn back on</button>`:`<button class="sm" data-fstop="${key}">Stop reminders</button>`}
  <label class="inl sm">Remind every <input type="number" min="1" max="60" data-fevery="${key}" value="${x.every}" aria-label="Days between reminders"> days, up to <input type="number" min="1" max="20" data-fmax="${key}" value="${x.max}" aria-label="Most reminders to send"> times</label></div>`:''}</div>`}

/* ---- QuickBooks Online: invoices go out from QuickBooks with a Pay online link (card / bank),
   and payments made there come back into the project. The keys and tokens live only in the
   server function (supabase/functions/qbo); this page never sees them. */
async function qboCall(action,body){if(!LIVE||!SB)throw new Error('QuickBooks works in the live app only');
 const{data,error}=await SB.functions.invoke('qbo',{body:{action,...(body||{})}});
 if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.error)m=j.error}catch(x){}if(/Failed to send|not found|404/i.test(m))m='QuickBooks is not set up on the server yet';throw new Error(m)}
 if(data&&data.error)throw new Error(data.error);return data}
async function qboStatus(){S.qbo='busy';try{S.qbo=await qboCall('status')}catch(x){S.qbo={ok:false,err:x.message}}render()}
const qboOn=()=>S.qbo&&S.qbo.ok;
function qboEnsure(){if(LIVE&&ME&&S.qbo===undefined)setTimeout(qboStatus,0)}
function qboPanel(){if(!LIVE||!ME)return'';qboEnsure();const s=S.qbo;
 const body=s=='busy'||s===undefined?'<p class="sm mut" style="margin:0">Checking…</p>'
  :s.ok?`<p class="sm" style="margin:0"><span class="stamp s-booked">Connected</span> ${esc(s.company||'QuickBooks company')}${s.env=='sandbox'?' · <b style="color:var(--amb)">test company (sandbox)</b>':''}. Invoices get a <b>Send with QuickBooks</b> button: the client gets QuickBooks' email with a Pay online link, and <b>Check QuickBooks payments</b> brings payments back into the P&amp;L.</p>`
  :`<p class="sm mut" style="margin:0">${s.err?esc(s.err)+'. ':''}Connect SING's QuickBooks Online so invoices go out from QuickBooks and clients can pay by card or bank transfer.</p>`;
 return`<div class="panel" style="margin-bottom:18px"><div class="row" style="justify-content:space-between;align-items:flex-start"><div style="flex:1;min-width:240px"><h3 style="margin:0 0 6px">QuickBooks</h3>${body}</div>
  ${s&&s.ok?`<div class="row"><button data-act="qbo-refresh">Refresh</button><button class="ghost" data-act="qbo-off">Disconnect</button></div>`:s&&s!='busy'&&!/not set up/.test(s.err||'')?`<button class="gold" data-act="qbo-connect">Connect QuickBooks</button>`:''}</div></div>`}
async function qboConnect(){try{const{url}=await qboCall('connect');location.href=url}catch(x){toast(x.message)}}
async function qboOff(){try{await qboCall('disconnect');S.qbo=undefined;toast('QuickBooks disconnected');render()}catch(x){toast(x.message)}}
async function qboSend(e,inv,btn){if(!e.email)return toast('Add the client email under Bill to first');
 if(btn){btn.disabled=true;btn.textContent='Sending…'}
 try{if(!await flushNow())throw new Error('Could not save to the server first. Check the connection and try again');
  const r=await qboCall('send',{ev:e.id,inv:inv.id});
  inv.qbo={id:r.id,num:r.num,link:r.link,to:r.to,sent:r.sent};inv.sent=inv.sent||r.sent;logMail(e,'inv',r.to,'Invoice '+inv.no+' (QuickBooks)');save();
  toast('Sent from QuickBooks to '+r.to+(r.link?'. Pay link ready':''))}
 catch(x){toast(x.message)}render()}
async function qboPayments(e,btn){if(btn){btn.disabled=true;btn.textContent='Checking…'}
 try{const{invoices}=await qboCall('payments',{ev:e.id});let n=0,sum=0;
  invoices.forEach(q=>{const inv=(e.invoices||[]).find(x=>x.id==q.inv);if(!inv)return;const have=paidOn(e,inv),add=r2(q.paid-have);
   if(add>0.004){e.pay.push({id:uid(),dir:'in',who:e.client,amt:add,memo:'Invoice '+inv.no+' · paid in QuickBooks',date:iso(TODAY),inv:inv.id,cat:'Payment',method:'QuickBooks'});n++;sum+=add}});
  if(n){save();toast(n+' payment'+(n>1?'s':'')+' from QuickBooks recorded: '+$2(sum))}else toast(invoices.length?'No new QuickBooks payments':'No invoices sent through QuickBooks yet')}
 catch(x){toast(x.message)}render()}
