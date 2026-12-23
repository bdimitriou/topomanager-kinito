/* «Πλήρης έλεγχος»: κοινή παρουσίαση για το πάνελ 🔍 Έλεγχος και το Report PDF.
   CKF.sections(d, {rep}) → [{t: τίτλος, rows: [[ετικέτα, html]], note}] · d = απάντηση του /api/check/full */
(function(){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=(n,d=0)=>(n==null||n===''||isNaN(n))?'–':Number(n).toFixed(d);
const https=u=>typeof u==='string'&&/^https:\/\//i.test(u);
const link=(u,t)=>https(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`:esc(t);
const NA='<span class="fc-na">δεν απάντησε</span>';
const L_=(d,k)=>((d.tee&&d.tee.layers)||[]).find(l=>l.key===k)||{items:[],error:(d.tee&&d.tee.error)||'δεν ελέγχθηκε'};
const near=(d,k)=>((d.tee&&d.tee.near)||{})[k];
const val=(it,f)=>it&&it[f]?it[f].value:null;
const src=s=>s==='anarthsh'?'αναρτημένος':'κυρωμένος',srcA=s=>s==='anarthsh'?'αναρτημένο':'κυρωμένο';
const teeOik=d=>L_(d,'oria_oik').items.length||((d.oik||{}).inside||[]).length;
const kind=d=>d.oroi&&d.oroi.kind;

/* πόσο από το γεωτεμάχιο καλύπτουν (null = σημείο ή άγνωστο)· κάτω από το μισό δεν γράφεται σκέτο «Εντός» */
const cover=l=>{const v=l.map(o=>o._pct??o.pct);return !v.length||v.some(p=>p==null)?null:Math.min(100,v.reduce((a,b)=>a+ +b,0))};
function status(d){
  // σειρά όπως στο TOPOmapCheck: Ο.Τ. → όριο οικισμού → όροι σχεδίου (οικισμοί έχουν συχνά όρους χωρίς σχέδιο)
  const part=(t,p)=>p!=null&&p<50?[`Εν μέρει ${t} (${fmt(p,1)}% του γεωτεμαχίου)`,'warn']:null;
  const ot=L_(d,'ot').items,o1=L_(d,'oria_oik').items,o2=(d.oik||{}).inside||[];
  const pot=ot.length?part('εντός εγκεκριμένου σχεδίου',cover(ot)):null;
  if(ot.length&&!pot)return ['Εντός εγκεκριμένου σχεδίου','ok'];
  const pok=teeOik(d)?part('εντός ορίου οικισμού',cover(o2.length?o2:o1)):null;
  if(teeOik(d)&&!pok)return ['Εντός ορίου οικισμού','ok'];
  if(kind(d)==='entos')return ['Εντός εγκεκριμένου σχεδίου','ok'];
  if(pot||pok)return pot||pok;
  const g=d.oikgap||{};
  if(g.found&&g.inside)return ['Εντός ορίου οικισμού (κατά τον '+srcA(g.src)+' δασικό χάρτη)'+(g.conflict?' — οι χάρτες διαφωνούν':''),g.conflict?'warn':'ok'];
  if(g.conflict&&g.other&&g.other.inside)return ['Πιθανώς εντός ορίου οικισμού (κατά τον '+srcA(g.other.src)+' δασικό χάρτη) — οι χάρτες διαφωνούν','warn'];
  if(L_(d,'ektos').items.length||(d.tee&&!L_(d,'ot').error&&!L_(d,'oria_oik').error&&d.oik))return ['Εκτός σχεδίου και εκτός οικισμού','warn'];
  return ['Άγνωστο (δεν απάντησε κάποια πηγή)','']}

const SKIP=new Set(['FEK','FEK_FILE_URL','TITLE','APOF_EIDOS','NUMBER_','SIGN_DATE','PUBL_DATE','KALL_DHM_NAME']);
function item(it,brief){const f=val(it,'FEK');
  const main=brief?'':Object.entries(it).filter(([k,o])=>k[0]!=='_'&&!SKIP.has(k)&&!/^https?:/i.test(String(o.value))).map(([,o])=>`<div><span class="fc-m">${esc(o.label)}:</span> <b>${esc(o.value)}</b></div>`).join('');
  const meta=[f?link(val(it,'FEK_FILE_URL'),'ΦΕΚ '+f):'',esc(val(it,'APOF_EIDOS')||''),esc(val(it,'PUBL_DATE')||'')].filter(Boolean).join(' · ');
  const pct=it._pct!=null&&it._pct<99.5?`<div class="fc-s">Καλύπτει το ${fmt(it._pct,1)}% του γεωτεμαχίου</div>`:'',t=val(it,'TITLE');
  return `<div class="fc-i">${main}${meta?`<div>${meta}</div>`:''}${t?`<div class="fc-s">${esc(t)}</div>`:''}${pct}</div>`}
const more=(rep,n,label,html)=>rep||n<=2?html:`<details><summary>${label}</summary>${html}</details>`;

function gapRow(d){const g=d.oikgap;if(!g||kind(d)==='entos'||L_(d,'ot').items.length||teeOik(d))return null;
  const T='Όριο οικισμού (δασικός χάρτης)';
  if(g.error)return [T,NA];
  let v='';
  if(!g.found)v=g.covered?`Κανένα κενό οικισμού έως 1.5 km στον ${srcA(g.src)} δασικό χάρτη`:'';
  else v=(g.inside?`<b class="fc-ok">ΕΝΤΟΣ${g.name?' ορίων '+esc(g.name):''}</b> · ${fmt(g.dist)} m μέσα από το όριο`:`<b>${fmt(g.dist)} m</b> από ${g.name?'το όριο του οικισμού '+esc(g.name):'πιθανό όριο οικισμού'}`)
    +`<div class="fc-s">Από τον ${srcA(g.src)} δασικό χάρτη: το όριο είναι η εξαίρεση (κενό) γύρω από τον οικισμό (${fmt(g.area_ha)} ha). Ενδεικτικό.</div>`;
  if(!v)return null;
  if(g.conflict&&g.other)v+=`<div class="fc-bad">Ο ${src(g.other.src)} δασικός χάρτης διαφωνεί (${g.other.found?(g.other.inside?'εντός':'εκτός, '+fmt(g.other.dist)+' m από το όριο'):'χωρίς κενό οικισμού'}). Χρειάζεται έλεγχος.</div>`;
  const c=d.oikfek||[];
  if(c.length)v+=`<div class="fc-s"><b>${c[0].in_title?'Πολύ πιθανό':'Πιθανό'} ΦΕΚ οριοθέτησης:</b> ${c.map(o=>link(o.url,'ΦΕΚ '+o.fek)).join(' · ')}</div>`;
  return [T,v]}

function secPlan(d,rep){const [s,c]=status(d),R=[['Καθεστώς',`<b class="fc-${c||'na'}">${esc(s)}</b>`]];
  const add=(k,t,brief)=>{const l=L_(d,k);if(l.items.length)R.push([t||l.name,more(rep,l.items.length,l.items.length+' εγγραφές',l.items.map(i=>item(i,brief)).join(''))])};
  add('ot','Οικοδομικό τετράγωνο');add('oria_oik');add('ektos',null,true);add('zones');add('pe');
  if(kind(d)!=='ektos'){add('zoe');add('pd');add('attiki');add('plan','Πράξεις σχεδίου',true)}
  const g=gapRow(d);if(g)R.push(g);
  const at=o=>o.fek?' · '+link(o.fek_url,'ΦΕΚ '+o.fek):'';
  const sx=near(d,'sxedio');
  if(sx&&!sx.error&&kind(d)!=='entos')R.push(['Όριο σχεδίου πόλεως',sx.items.length?(sx.items[0].dist<=0?'<b>εντός</b>':`<b>${fmt(sx.items[0].dist)} m</b> από το εγκεκριμένο σχέδιο`)+at(sx.items[0]):'Κανένα έως 4 km']);
  [['rymot','Ρυμοτομική γραμμή'],['oikod','Οικοδομική γραμμή']].forEach(([k,t])=>{const n=near(d,k),o=n&&!n.error&&n.items[0];
    if(o)R.push([t,(o.dist<=0?'<b>τέμνει το γεωτεμάχιο</b>':`<b>${fmt(o.dist)} m</b>`)+(o.width?` · πλάτος οδού ${fmt(o.width,1)} m`:'')+at(o)])});
  const bad=((d.tee&&d.tee.layers)||[]).filter(l=>l.error).map(l=>l.name);
  if(d.tee&&d.tee.error)R.push(['Χάρτης ΤΕΕ',NA+' · ξαναδοκιμάστε']);
  else if(bad.length)R.push(['Δεν απάντησαν',`<span class="fc-na">${esc(bad.join(', '))}</span>`]);
  return {t:'Πολεοδομικό καθεστώς',rows:R,note:'Από τον Ενιαίο Ψηφιακό Χάρτη του ΤΕΕ.'}}

function secOroi(d){const O=d.oroi,R=[];
  if(!O){const err=(d.tee||{}).error||L_(d,'ot').error||L_(d,'oria_oik').error||!d.oik;
    return {t:'Όροι δόμησης',rows:[['Όροι δόμησης',err?NA+' κάποια πηγή · ξαναδοκιμάστε':d.area==null?'Χρειάζεται γεωτεμάχιο με εμβαδόν (όχι μόνο σημείο)':'Δεν υπάρχουν στον Ενιαίο Ψηφιακό Χάρτη για αυτή τη θέση']]}}
  O.rows.forEach(x=>{let v=x.v?`<b${x.ok===false?' class="fc-bad"':x.warn?' class="fc-warn"':x.ok?' class="fc-ok"':''}>${esc(x.v)}</b>`:'';
    (x.plan||[]).forEach(p=>{v+=`<div class="fc-i"><div>${esc(p.kind)} · ${link(p.url,'ΦΕΚ '+p.fek)}${p.pct!=null&&p.pct<99.5?' · '+fmt(p.pct,1)+'% του γεωτεμαχίου':''}</div>${p.fields.map(([a,b])=>`<div><span class="fc-m">${esc(a)}:</span> ${esc(b)}</div>`).join('')}${p.title?`<div class="fc-s">${esc(p.title)}</div>`:''}</div>`});
    (x.acts||[]).forEach(a=>{const tm=a.terms||[];v+=`<div class="fc-i"><div>${link(a.url,'ΦΕΚ '+a.fek)}${tm.length?' — '+esc(tm.join(', ')):''}</div><div class="fc-s">${[a.kind,a.date,a.title].filter(Boolean).map(esc).join(' · ')}</div></div>`});
    if(x.note)v+=`<div class="fc-s">${esc(x.note)}</div>`;
    R.push([x.k,v])});
  return {t:'Όροι δόμησης',sub:{entos:'εντός σχεδίου',oik:'εντός ορίου οικισμού',ektos:'εκτός σχεδίου'}[O.kind==='entos'&&!L_(d,'ot').items.length&&teeOik(d)?'oik':O.kind],rows:R,note:O.note}}

function secPriv(d,rep){if(!Array.isArray(d.oikpriv)||!d.oikpriv.length)return null;
  const F=['Πεδίο εφαρμογής','Κατηγοριοποίηση','Εντός Ορίου','Παρέκκλιση Εντός','Εκτός Ορίου','Εντός Ζώνης','Κατά Τομέα','Αρχιτεκτονικός Τύπος','Ειδικοί ΟΔ','Παρατηρήσεις','Σχόλια'];
  const art=t=>[t['Εμβαδό']?'Ε = '+esc(t['Εμβαδό'])+' m²':'',t['Πρόσωπο']?'Π = '+esc(t['Πρόσωπο'])+' m':'',t['Βάθος']?'Β = '+esc(t['Βάθος'])+' m':''].filter(Boolean).join(' · ');
  const fek=f=>`<b>${link(f.PDF,'ΦΕΚ '+(f['Αριθμός']||'')+(f['Τεύχος']||'')+(f['Δημοσίευση']?' / '+f['Δημοσίευση']:''))}</b>${f['Τύπος']?' · '+esc(f['Τύπος']):''}${f['Τίτλος']?`<div>${esc(f['Τίτλος'])}</div>`:''}${art(f)?`<div class="fc-s">Αρτιότητα: ${art(f)}</div>`:''}${F.filter(k=>f[k]).map(k=>`<div class="fc-s"><i>${esc(k)}:</i> ${esc(f[k])}</div>`).join('')}`;
  const R=[];
  d.oikpriv.forEach(o=>{const t=o.t||{},nm=String(o.n||'').split(',')[0],fs=o.f||[];
    let v=(o.in?`<b class="fc-ok">εντός ορίου οικισμού${o.src==='dasiko'?' (δασικός χάρτης)':''}</b>`:`<b>${fmt(o.dist)} m</b> από τον οικισμό`)+(o.d?' · '+esc(o.d):'')
      +(t['Κατηγοριοποίηση']?`<div class="fc-s">Κατηγορία: ${esc(t['Κατηγοριοποίηση'])}</div>`:'')+(art(t)?`<div>Αρτιότητα: <b>${art(t)}</b></div>`:'');
    if(!fs.length)v+='<div class="fc-s">Χωρίς ΦΕΚ στο αρχείο</div>';
    else if(!rep)v+=`<details${o.in?' open':''}><summary>${fs.length} ΦΕΚ</summary>${fs.map(f=>`<div class="fc-i">${fek(f)}</div>`).join('')}</details>`;
    R.push([nm,v]);
    if(rep)fs.forEach(f=>R.push(['',fek(f)]))});
  return {t:'ΦΕΚ οικισμών',sub:rep?'αρχείο γραφείου':'από το αρχείο σας',rows:R}}

function dasVerdict(D){return !D.outside?'Υπάγεται (εν μέρει) στη δασική νομοθεσία':D.uncovered_pct?'Εκτός δασικής νομοθεσίας το χαρακτηρισμένο τμήμα':'Εκτός δασικής νομοθεσίας'}
const DCOL={'ΔΔ':'#166534','ΑΔ':'#22c55e','ΔΑ':'#f97316','ΑΑ':'#94a3b8','ΑΝ':'#a16207','ΠΔ':'#84cc16','ΠΑ':'#fbbf24'};
function secDas(d){const D=d.dasika,R=[];if(!D)return null;
  if(D.error)R.push(['Δασικός χάρτης',NA+' · ξαναδοκιμάστε']);
  else if(!D.areas.length)R.push(['Δασικός χάρτης','Η θέση δεν καλύπτεται από δασικό χάρτη']);
  else{const pct=D.areas.some(a=>a.pct!=null);
    R.push([D.label,`<b class="fc-${D.outside?'ok':'bad'}">${dasVerdict(D)}</b>`
      +(pct?`<div class="fc-bar">${D.areas.map(a=>`<i style="width:${Math.max(+a.pct||0,.8)}%;background:${DCOL[a.cat]||'#dbe2ea'}"></i>`).join('')}</div>`:'')
      +D.areas.map(a=>`<div><b>${esc(a.cat)}</b>${a.pct!=null?` ${fmt(a.pct,1)}% · ${fmt(a.m2,1)} m²`:''}${a.descr?` <span class="fc-s">${esc(a.descr)}</span>`:''}</div>`).join('')]);
    if(D.warn)R.push(['Προσοχή',`<span class="fc-bad">${esc(D.warn)}</span>`])}
  if((D.old||[]).length)R.push(['Φωτοερμηνεία 1945–60',D.old.map(a=>`<b>${esc(a.cat)}</b>${a.pct!=null?` ${fmt(a.pct,1)}% · ${fmt(a.m2,1)} m²`:''}${a.descr?` <span class="fc-s">${esc(a.descr)}</span>`:''}`).join('<br>')]);
  return {t:'Δασικός χάρτης',rows:R,note:'Από το Ελληνικό Κτηματολόγιο. 1ο γράμμα: 1945 · 2ο γράμμα: σήμερα (Δ δασικό, Α άλλης μορφής).'}}

function secAero(d,rep){const A=d.aero;if(!A)return null;const R=[];
  if(A.error)R.push(['Αεροφωτογραφίες',NA+' · ξαναδοκιμάστε']);
  else if(!A.count)R.push(['Αεροφωτογραφίες','Δεν βρέθηκαν για τη θέση']);
  else{const ys=A.items.map(o=>o.year).filter(Boolean),a=Math.min(...ys),b=Math.max(...ys),m=new Map();
    R.push(['Σύνολο',`<b>${A.count===1?'1 αεροφωτογραφία':A.count+' αεροφωτογραφίες'}</b>${ys.length?` · ${a===b?a:a+'–'+b}`:''}`]);
    A.items.forEach(o=>{const k=o.year||'Χωρίς ημ/νία';if(!m.has(k))m.set(k,[]);m.get(k).push(o)});
    m.forEach((its,y)=>{const sc=[...new Set(its.map(o=>o.scale).filter(Boolean))].sort((p,q)=>p-q).map(s=>'1:'+s).join(', '),co=[...new Set(its.map(o=>o.color).filter(Boolean))].join(', '),full=its.filter(o=>o.full).length;
      let v=[its.length===1?'1 λήψη':its.length+' λήψεις',sc,co,full===its.length?'':full?`όλο το γεωτεμάχιο: ${full} από ${its.length}`:'μόνο μέρος του γεωτεμαχίου'].filter(Boolean).map(esc).join(' · ');
      if(!rep)v+=`<details><summary>Κωδικοί</summary>${its.slice().sort((p,q)=>q.full-p.full).map(o=>`<div class="fc-s"><a href="https://gis.ktimanet.gr/gis/OKXE_PREVIEW/${encodeURIComponent(o.code)}.jpg" target="_blank" rel="noopener" title="Μικρή προεπισκόπηση">${esc(o.code)}</a> · ${esc(o.date)}${o.scale?' · 1:'+o.scale:''}${o.full?'':' · μέρος'}</div>`).join('')}</details>`;
      R.push([String(y),v])})}
  return {t:'Αεροφωτογραφίες',rows:R,note:'Διαθέσιμες στο Ελληνικό Κτηματολόγιο (gis.ktimanet.gr/gis/apr), όπου γίνεται και η αγορά με τον κωδικό. Κάλυψη κατά προσέγγιση.'}}

/* απόσταση ή επικάλυψη με ζώνη */
const zd=(o,N)=>o.dist>0?`<b${o.dist<(N||50)?' class="fc-bad"':''}>${fmt(o.dist,o.dist<(N||50)?1:0)} m</b>`
  :(o.over!=null&&o.over<2&&!(o.pct>=50)?`<b class="fc-warn">στο όριο</b> · επικάλυψη ${fmt(o.over,1)} m²`:`<b class="fc-bad">ΜΕΣΑ</b>${o.pct!=null?' · '+fmt(o.pct,1)+'%':''}${o.over?' · '+fmt(o.over,1)+' m²':''}`);
/* ΟΣΕ και Περιφέρεια Κεντρικής Μακεδονίας (με internet, στον πλήρη έλεγχο) */
function secApal(d){const A=d.apal;if(!A)return null;const R=[],O=A.ose||{},P=A.pkm||{};
  if(A.error)R.push(['Απαλλοτριώσεις',NA+' · ξαναδοκιμάστε']);
  else{
    if(O.error)R.push(['Ακίνητα ΟΣΕ',NA]);
    else R.push(['Ακίνητα ΟΣΕ',(O.items||[]).length?O.items.map(o=>`<div>${zd(o)} · γεωτεμάχιο ΟΣΕ ${esc(o.code)}${o.name&&o.name!=='X'?' «'+esc(o.name)+'»':''}</div>`).join('')+'<div class="fc-s">Καταγραφή ΓΑΙΑΟΣΕ 2003–2007.</div>':'Εκτός ακινήτων ΟΣΕ']);
    if(!P.skip){if(P.error)R.push(['Κεντρική Μακεδονία',NA]);
      else R.push(['Κεντρική Μακεδονία',(P.items||[]).length?P.items.map(o=>`<div class="fc-i"><div>${zd(o,A.near)}${o.fek?' · ΦΕΚ Δ '+esc(o.fek):''}</div><div class="fc-s">${esc(o.title)}</div>${(o.docs||[]).map(x=>link(x.u,x.t)).join(' · ')}</div>`).join(''):`Καμία έως ${fmt(P.radius)} m`])}}
  return {t:'Απαλλοτριώσεις ΟΣΕ',rows:R,note:'Όρια ενδεικτικά.'}}
/* Ιονία Οδός, Ε.Ο., ρέμα Αμμοτόπου, Αμβρακικός: από τον απλό έλεγχο (r.td), χωρίς internet. null = δεν αφορά την περιοχή */
const areaHit=r=>['ionia','eo','ammo','park'].some(k=>((r.td&&r.td[k]||{}).items||[]).length);
function area(r,o){const T=r&&r.td,rep=!!(o&&o.rep);if(!T||!Object.keys(T).length)return null;const R=[],it=k=>(T[k]&&T[k].items)||[],er=k=>T[k]&&T[k].error;
  const t='Απαλλοτριώσεις και Αμβρακικός',NC='<span class="fc-na">δεν ελέγχθηκε</span>';
  if(T.error)return {t,rows:[['Ζώνες',NC]]};
  const none=`καμία ζώνη έως ${fmt(T.radius)} m`;
  R.push(['Ιονία Οδός',er('ionia')?NC:it('ionia').length?it('ionia').map(o=>`<div class="fc-i"><div>${zd(o,T.near)}</div><div><b>${esc(o.kya)}η ΚΥΑ</b> · ${o.kind==='sup'?'συμπληρωματική απαλλοτρίωση':'ζώνη απαλλοτρίωσης'}</div>`
      +`<div class="fc-s">${[o.ch?'Χ.Θ. '+o.ch:'',o.dd,o.nomos?'Ν. '+o.nomos:''].filter(Boolean).map(esc).join(' · ')}</div>${o.fek?`<div class="fc-s">ΚΥΑ / ΦΕΚ: ${esc(o.fek)}</div>`:''}${o.ktim?`<div class="fc-s">Έγκριση Κτηματολογίου: ${esc(o.ktim)}</div>`:''}`
      +(o.court?(rep?`<div class="fc-s">Δικαστική εξέλιξη (κατάσταση 21/08/2014): ${esc(o.court)}</div>`:`<details><summary>Δικαστική εξέλιξη (21/08/2014)</summary><div class="fc-s">${esc(o.court)}</div></details>`):'')+'</div>').join(''):none]);
  R.push(['Ε.Ο. Πρέβεζας – Άρτας – Ιωαννίνων',er('eo')?NC:it('eo').length?zd(it('eo')[0],T.near)+' · όριο απαλλοτρίωσης':none]);
  if(er('ammo'))R.push(['Ρέμα Αμμοτόπου',NC]);
  else if(it('ammo').length)R.push(['Πιθανή απαλλοτρίωση',zd(it('ammo')[0],T.near)+' · οριοθέτηση ρέματος Αμμοτόπου<div class="fc-s">Δεν έχει κηρυχθεί απαλλοτρίωση.</div>']);
  const P=T.park||{},pi=it('park');
  R.push(['Εθνικό Πάρκο Αμβρακικού',er('park')?NC:(P.zone?pi.map(o=>`<div><b class="fc-${o.kind==='P'?'warn':'bad'}">${esc(o.name)}</b>${o.pct!=null?' · '+fmt(o.pct,1)+'%':''}${o.over?' · '+fmt(o.over,1)+' m²':''}</div>`).join('')
    :pi.length?`Εκτός · <b>${fmt(pi[0].dist)} m</b> από την Περιφερειακή Ζώνη`:'Εκτός, σε απόσταση πάνω από 2 km')+(pi.length?`<div class="fc-s">${link(P.url,P.fek||'')}</div>`:'')]);
  return {t,rows:R,note:'Όρια ενδεικτικά: ισχύουν τα διαγράμματα των ΚΥΑ. Ιονία Οδός μόνο για Χ.Θ. 146+150 – 196+150.'}}
function areaText(r){const a=area(r);if(!a||!areaHit(r))return [];
  return a.rows.map(([k,v])=>[k,v.replace(/<details>.*?<\/details>/g,'').replace(/<\/?div[^>]*>/g,' ').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()])}
/* σχήμα ζωνών στον χάρτη: γέμισμα χωρίς περίγραμμα και από πάνω το πραγματικό όριο */
function areaDraw(r,layer,toLL){((r.td&&r.td.shapes)||[]).forEach(s=>{
  s.fill.forEach(p=>L.polygon(p.map(x=>x.map(toLL)),{stroke:false,fillColor:s.color,fillOpacity:s.src==='park'?.1:.2,interactive:false}).addTo(layer));
  s.lines.forEach(l=>L.polyline(l.map(toLL),{color:s.color,weight:2,interactive:false}).addTo(layer))})}
const areaLegend=r=>{const m=new Map();((r.td&&r.td.shapes)||[]).forEach(s=>m.has(s.src)||m.set(s.src,s.color));
  return [...m].map(([k,c])=>[{ionia:'Απαλλοτρίωση Ιονίας Οδού',eo:'Απαλλοτρίωση Ε.Ο.',ammo:'Πιθανή απαλλοτρίωση',park:'Πάρκο Αμβρακικού'}[k],c])};

function sections(d,o){const rep=!!(o&&o.rep);return [secPlan(d,rep),secOroi(d),secPriv(d,rep),secDas(d),secApal(d),secAero(d,rep)].filter(Boolean)}
/* απλό κείμενο για την «Αντιγραφή» */
function text(d){const L=[['Πολεοδομικό καθεστώς',status(d)[0]]];
  if(d.oroi)d.oroi.rows.forEach(x=>{const f=[...(x.acts||[]),...(x.plan||[])].map(a=>'ΦΕΚ '+a.fek).join(', ');L.push([x.k,[x.v,f].filter(Boolean).join(' · ')])});
  const D=d.dasika;if(D&&!D.error)L.push([D.label||'Δασικός χάρτης',D.areas.length?dasVerdict(D)+' · '+D.areas.map(a=>a.cat+(a.pct!=null?' '+fmt(a.pct,1)+'%':'')).join(', '):'δεν καλύπτεται']);
  (Array.isArray(d.oikpriv)?d.oikpriv:[]).forEach(o=>L.push(['Οικισμός '+String(o.n||'').split(',')[0],[(o.in?'εντός ορίου':fmt(o.dist)+' m'),(o.f||[]).map(f=>'ΦΕΚ '+(f['Αριθμός']||'')+(f['Τεύχος']||'')+(f['Δημοσίευση']?'/'+f['Δημοσίευση']:'')).join(', ')].filter(Boolean).join(' · ')]));
  const O=((d.apal||{}).ose||{}).items||[],M=((d.apal||{}).pkm||{}).items||[];
  if(O.length)L.push(['Ακίνητα ΟΣΕ',O.map(o=>'μέσα, γεωτεμάχιο '+o.code).join(' · ')]);
  if(M.length)L.push(['Απαλλοτριώσεις Κ. Μακεδονίας',M.map(o=>(o.dist>0?fmt(o.dist)+' m':'μέσα')+(o.fek?', ΦΕΚ Δ '+o.fek:'')).join(' · ')]);
  const A=d.aero;if(A&&!A.error&&A.count)L.push(['Αεροφωτογραφίες',A.count+' · έτη '+[...new Set(A.items.map(o=>o.year).filter(Boolean))].join(', ')]);
  return L}
/* όριο οικισμού από τον δασικό χάρτη, για σχεδίαση στον χάρτη (null όταν δεν έχει νόημα) */
const gapRings=d=>{const g=d&&d.oikgap;return g&&g.found&&g.rings&&kind(d)!=='entos'&&!teeOik(d)?g.rings:null};
window.CKF={sections,status,text,gapRings,area,areaHit,areaText,areaDraw,areaLegend};
})();
