/* TopoManager · «🏛 Πλήρης έλεγχος» στο κινητό ΧΩΡΙΣ υπολογιστή (στο πεδίο).
   Μεταφορά σε JavaScript του tmcheck (tee.py, dasika.py, oroi.py) για τα βασικά: πολεοδομικό καθεστώς,
   όροι δόμησης με τα ΦΕΚ τους, δασικός χάρτης με ποσοστά, Natura. Το αποτέλεσμα έχει την ίδια μορφή με το
   /api/check/full του υπολογιστή, ώστε να το δείχνει ο ίδιος κώδικας (check_full.js · CKF).
   Δεν περιλαμβάνει: αεροφωτογραφίες, ΟΣΕ / Κεντρική Μακεδονία, όριο οικισμού από το κενό του δασικού χάρτη,
   ΦΕΚ οικισμών του γραφείου (αυτά τα κάνει ο υπολογιστής). ΕΝΔΕΙΚΤΙΚΟ.
   Οι κανόνες των όρων δόμησης πρέπει να μένουν ίδιοι με το tmcheck/oroi.py (έλεγχος: tools/test_check_phone.py). */
(function(){
'use strict';
const UDM='https://sdigmap.tee.gov.gr/mapping/rest/services/UDM/';
const AGO='https://services-eu1.arcgis.com/40tFGWzosjaLJpmn/arcgis/rest/services/';
const POL='UDM_SERVICE_POLEODOMIKI_PLIROFORIA',NAT='UDM_SERVICE_NATURA_DASIKA',RYTH='UDM_SERVICE_RYTHMISEIS_EXOASTIKOU_CHOROU',RYM='UDM_SERVICE_POLEOD_RYM_SXD';
const TIMEOUT=20000,MAX_Q_PTS=600;
const SKIP=new Set(['OBJECTID','KEY_FLAG','SHAPE','SHAPE.AREA','SHAPE.LEN','SHAPE_Length','SHAPE_Area','Shape','Shape_Length','Shape_Area',
  'GEOREF_DIAGRAM_URL','INITIAL_DIAGRAM_URL','EIDIKH_CODED_DELIM_VALUES']);
// όπως tmcheck/__init__.py: μόνο όσα χρειάζονται το καθεστώς και οι όροι δόμησης
// σειρά = προτεραιότητα στην ουρά (ο server του ΤΕΕ: έως 6 ταυτόχρονα στο κινητό): πρώτα όσα κρίνουν καθεστώς και όρους
const CHECK_LAYERS=[['ot',POL,6,'Οικοδομικό τετράγωνο'],['oria_oik',POL,3,'Καθορισμένο όριο οικισμού'],['plan',RYM,0,'Όριο πολεοδομικής μελέτης / εγκεκριμένου σχεδίου'],
  ['zoe',RYTH,0,'Ζώνη Οικιστικού Ελέγχου (ΖΟΕ)'],['xrgps',POL,26,'Χρήσεις γης (ΓΠΣ)'],['pd',RYTH,2,'Ζώνη ΠΔ προστασίας'],['attiki',RYTH,4,'Ζώνες Α & Β Αττικής'],
  ['ektos',POL,9,'Περιοχή εκτός σχεδίου'],
  ['zones',POL,5,'Λοιπές ζώνες ρυμοτομικού σχεδίου'],['pe',POL,14,'Πολεοδομική ενότητα'],['sd',POL,20,'Συντελεστής δόμησης'],['kalypsi',POL,18,'Κάλυψη'],
  ['ypsos',POL,16,'Όροφοι / ύψος'],['artio',POL,17,'Αρτιότητα'],['sys',POL,19,'Οικοδομικό σύστημα'],['natura',NAT,0,'Natura 2000']];
const PLAN_LAYERS=['plan','zoe','pd','attiki','xrgps'];   // αν δεν απάντησε κάποιο, οι «γενικοί όροι εκτός σχεδίου» μπορεί να είναι λάθος
const BUDGET=60000,TEE_CONC=5;
const SXEDIO_OK=v=>!!v&&['ΡΥΜΟΤΟΜ','ΠΟΛΕΟΔΟΜΙΚΗ ΜΕΛΕΤΗ','ΕΠΕΚΤΑΣΗ','ΑΝΑΘΕΩΡΗΣΗ'].some(w=>v.includes(w))&&!['ΟΡΙΩΝ ΟΙΚΙΣΜ','ΖΟΕ','ΔΙΑΝΟΜΗ'].some(w=>v.includes(w));
const NEAR_LAYERS=[['sxedio',RYM,[0],[4000],['TITLE'],1,['APOF_THEME',SXEDIO_OK]],
  ['rymot',POL,[11],[40,300,1000,4000],['TITLE'],1],['oikod',POL,[12],[40,300,1000,4000],['TITLE'],1]];
const DSVCS=[['kyrosh','DASIKA_KYROSH_P_gdb','KATHGORDX','Κυρωμένος δασικός χάρτης'],['anarthsh','DASIKA_ANARTHSH_P_gdb','KATHGORDX','Αναρτημένος δασικός χάρτης'],
  ['old','DASIKA_ANARTHSH_45_60_gdb','KATHGOROLD','Αεροφωτογραφίες 1945–60']];
const DESCR={'ΑΑ':'άλλης μορφής το 1945 και σήμερα','ΔΔ':'δάσος / δασική έκταση το 1945 και σήμερα','ΑΔ':'άλλης μορφής το 1945, δάσος / δασική έκταση σήμερα',
  'ΔΑ':'δάσος / δασική έκταση το 1945, άλλης μορφής σήμερα','ΠΔ':'κρίθηκε δάσος / δασική έκταση με τελεσίδικη πράξη χαρακτηρισμού',
  'ΠΑ':'κρίθηκε ΜΗ δασική έκταση με τελεσίδικη πράξη χαρακτηρισμού','ΑΝ':'κηρυγμένη αναδασωτέα έκταση','Α':'άλλης μορφής','Δ':'δάσος / δασική έκταση'};
const OUTSIDE=new Set(['ΑΑ','ΠΑ']);

/* ---------------- γεωμετρία ---------------- */
const PC=()=>window.polygonClipping;
const sArea=r=>{let a=0;for(let i=0;i<r.length;i++){const p=r[i],q=r[(i+1)%r.length];a+=p[0]*q[1]-q[0]*p[1]}return a/2};
const closed=r=>{const a=r[0],b=r[r.length-1];return a[0]===b[0]&&a[1]===b[1]?r:r.concat([a])};
function ptInRing(x,y,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
/* εμβαδόν MultiPolygon του polygon-clipping: [[εξωτερικός, οπές…], …] */
const mpArea=mp=>mp.reduce((t,poly)=>t+poly.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(sArea(r)),0),0);
/* δακτύλιοι (Esri ή του γεωτεμαχίου) → MultiPolygon: κάθε οπή στον μικρότερο εξωτερικό που την περιέχει.
   Esri: εξωτερικοί δεξιόστροφοι (εμβαδόν < 0), οπές αριστερόστροφες. Χωρίς σωστό προσανατολισμό: όλοι εξωτερικοί. */
function toMP(rings){let outs=[],holes=[];
  for(const r of rings){if(r.length<3)continue;(sArea(r)<=0?outs:holes).push(r)}
  if(!outs.length){outs=holes;holes=[]}
  const polys=outs.map(o=>({o,a:Math.abs(sArea(o)),h:[]}));
  for(const h of holes){const c=polys.filter(p=>ptInRing(h[0][0],h[0][1],p.o)).sort((a,b)=>a.a-b.a)[0];
    if(c)c.h.push(h);else polys.push({o:h,a:Math.abs(sArea(h)),h:[]})}
  return polys.map(p=>[closed(p.o)].concat(p.h.map(closed)))}
function interArea(mpA,mpB){try{return mpArea(PC().intersection(mpA,mpB))}catch(e){throw new Error('σφάλμα στον υπολογισμό γεωμετρίας')}}
/* απόσταση σημείου-τμήματος και τμήματος-τμήματος με τα πλησιέστερα σημεία */
function psd(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy;let t=L?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L:0;t=Math.max(0,Math.min(1,t));
  const q=[a[0]+t*dx,a[1]+t*dy];return [Math.hypot(p[0]-q[0],p[1]-q[1]),q]}
function segX(a,b,c,d){const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
  return o(a,b,c)!==o(a,b,d)&&o(c,d,a)!==o(c,d,b)}
function segDist(a,b,c,d){if(segX(a,b,c,d))return [0,a,a];let best=[Infinity];
  for(const [p,s0,s1,fl] of [[a,c,d,0],[b,c,d,0],[c,a,b,1],[d,a,b,1]]){const [dd,q]=psd(p,s0,s1);if(dd<best[0])best=fl?[dd,q,p]:[dd,p,q]}return best}
/* απόσταση γεωτεμαχίου (G: {segs, mp, pt}) από γεωμετρία Esri: 0 αν τέμνονται ή το ένα περιέχει το άλλο */
function distTo(G,gj){let segs=[],pts=[],poly=null;
  if(gj.rings){poly=gj.rings;gj.rings.forEach(r=>{for(let i=0;i+1<r.length;i++)segs.push([r[i],r[i+1]])})}
  else if(gj.paths)gj.paths.forEach(p=>{for(let i=0;i+1<p.length;i++)segs.push([p[i],p[i+1]])});
  else if(gj.x!=null)pts.push([gj.x,gj.y]);
  const inG=(x,y)=>G.mp?G.mp.some(poly=>ptInRing(x,y,poly[0])&&!poly.slice(1).some(h=>ptInRing(x,y,h))):false;
  const gPts=G.pt?[G.pt]:[];
  if(poly){const p0=G.pt||G.segs[0][0];let c=false;for(const r of poly)if(ptInRing(p0[0],p0[1],r))c=!c;if(c)return {d:0}}
  if(segs.length&&inG(segs[0][0][0],segs[0][0][1]))return {d:0};
  if(pts.length&&inG(pts[0][0],pts[0][1]))return {d:0};
  let best={d:Infinity};
  for(const [a,b] of G.segs){for(const [c,d] of segs){const r=segDist(a,b,c,d);if(r[0]<best.d)best={d:r[0],a:r[1],b:r[2]};if(!best.d)return best}
    for(const p of pts){const [dd,q]=psd(p,a,b);if(dd<best.d)best={d:dd,a:q,b:p}}}
  for(const g of gPts){for(const [c,d] of segs){const [dd,q]=psd(g,c,d);if(dd<best.d)best={d:dd,a:g,b:q}}for(const p of pts){const dd=Math.hypot(p[0]-g[0],p[1]-g[1]);if(dd<best.d)best={d:dd,a:g,b:p}}}
  return best}

/* ---------------- ερωτήματα ---------------- */
/* ουρά για τον server του ΤΕΕ (HTTP/1.1: το κινητό στέλνει έως 6 μαζί)· ο χρόνος μετρά από την αποστολή */
let DEADLINE=0,teeBusy=0;const teeQ=[];
function teeSlot(){return new Promise(res=>{const go=()=>{teeBusy++;res(()=>{teeBusy--;const n=teeQ.shift();if(n)n()})};teeBusy<TEE_CONC?go():teeQ.push(go)})}
async function postTee(url,params){const done=await teeSlot();try{return await post(url,params)}finally{done()}}
async function post(url,params){const left=DEADLINE?DEADLINE-Date.now():TIMEOUT;if(left<=0)throw new Error('δεν απάντησε εγκαίρως');
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),Math.min(TIMEOUT,left));
  try{const r=await fetch(url,{method:'POST',body:new URLSearchParams(Object.assign({f:'json'},params)),signal:ctl.signal});
    if(!r.ok)throw new Error('η υπηρεσία απάντησε '+r.status);const j=await r.json();if(j.error)throw new Error(j.error.message||'σφάλμα server');return j}
  catch(e){throw new Error(e.name==='AbortError'?'δεν απάντησε εγκαίρως':e.message)}finally{clearTimeout(t)}}
function geomParams(rings,x,y){if(rings.length&&rings[0].length>=3){
    const q=rings.map(r=>r.length<=MAX_Q_PTS?r:r.filter((_,i)=>i%Math.ceil(r.length/MAX_Q_PTS)===0));
    return {geometry:JSON.stringify({rings:q.map(closed),spatialReference:{wkid:2100}}),geometryType:'esriGeometryPolygon'}}
  return {geometry:x+','+y,geometryType:'esriGeometryPoint'}}
async function teeLayer(svc,lid,gp,G){const on=G.area>0;
  const p=Object.assign({},gp,{inSR:2100,spatialRel:'esriSpatialRelIntersects',outFields:'*',returnGeometry:on?'true':'false'},on?{outSR:2100,maxAllowableOffset:0.2}:{});
  const j=await postTee(UDM+svc+'/MapServer/'+lid+'/query',p);
  const alias={};(j.fields||[]).forEach(f=>{alias[f.name]=f.alias||f.name});
  const out=[],seen=new Map();
  for(const f of j.features||[]){const a=f.attributes||{},row={};
    for(const [k,v] of Object.entries(a)){const ku=k.toUpperCase();
      if(SKIP.has(k)||ku.startsWith('OBJECTID')||/(\.AREA|\.LEN|_AREA|_LENGTH)$/.test(ku)||v==null||(typeof v==='string'&&!v.trim()))continue;
      row[k]={label:alias[k]||k,value:v}}
    if(!Object.keys(row).length)continue;
    let m2=null;const rr=on&&f.geometry&&f.geometry.rings&&f.geometry.rings.length?f.geometry.rings:null;
    if(rr)m2=interArea(toMP(rr),G.mp);
    const key=JSON.stringify(Object.keys(row).sort().map(k=>[k,row[k].value]));
    if(seen.has(key)){const o=seen.get(key);if(m2!=null)o._m2=(o._m2||0)+m2;continue}
    if(m2!=null)row._m2=m2;seen.set(key,row);out.push(row)}
  if(on){for(const o of out)if(o._m2!=null){o._m2=Math.round(o._m2*10)/10;o._pct=Math.round(Math.min(100,100*o._m2/G.area)*10)/10}
    return out.filter(o=>o._m2==null||o._m2>=2)}
  return out}
async function teeNear(spec,gp,G){const [key,svc,lids,radii,namef,keep,flt]=spec,found=[];
  for(const lid of lids)for(const r of radii){if(found.length&&radii.length>1)break;
    const j=await postTee(UDM+svc+'/MapServer/'+lid+'/query',Object.assign({},gp,{inSR:2100,outSR:2100,spatialRel:'esriSpatialRelIntersects',distance:r,
      units:'esriSRUnit_Meter',outFields:'*',returnGeometry:'true',maxAllowableOffset:2}));
    for(const f of j.features||[]){const a=f.attributes||{};if(!f.geometry)continue;
      if(flt&&!flt[1](String(a[flt[0]]||'').toUpperCase()))continue;
      const name=(namef.map(k=>a[k]).find(v=>v!=null&&v!=='')||'').toString().trim();
      const dd=distTo(G,f.geometry),d=Math.round(dd.d*10)/10,u=String(a.FEK_FILE_URL||'');
      const o={name,dist:d,fek:a.FEK||'',fek_url:u.startsWith('https://')?u:'',code:a.SITECODE||'',type:a.SITETYPE||'',width:a.ROAD_WIDTH};
      if(d>0&&dd.a)Object.assign(o,{ax:+dd.a[0].toFixed(2),ay:+dd.a[1].toFixed(2),bx:+dd.b[0].toFixed(2),by:+dd.b[1].toFixed(2)});
      found.push(o)}}
  found.sort((p,q)=>p.dist-q.dist);const out=[],s=new Set();
  for(const o of found){const k=o.name||o.code||Math.random();if(s.has(k))continue;s.add(k);out.push(o);if(out.length>=keep)break}
  return {key,radius:radii[radii.length-1],items:out,error:''}}
async function teeCheck(rings,x,y,G){const gp=geomParams(rings,x,y);
  const lp=CHECK_LAYERS.map(([key,svc,lid,name])=>teeLayer(svc,lid,gp,G).then(items=>({key,name,items,error:''}),e=>({key,name,items:[],error:e.message})));
  const near={},nearP=NEAR_LAYERS.map(sp=>teeNear(sp,gp,G).then(r=>{near[sp[0]]=r},e=>{near[sp[0]]={key:sp[0],radius:sp[3][sp[3].length-1],items:[],error:e.message}}));
  const layers=await Promise.all(lp);
  await Promise.all(nearP);return {layers,near}}
async function dasAreas(rings,x,y,G,svc,field){const gp=geomParams(rings,x,y);
  const j=await post(AGO+svc+'/FeatureServer/0/query',Object.assign({},gp,{inSR:2100,outSR:2100,spatialRel:'esriSpatialRelIntersects',outFields:field,
    returnGeometry:'true',maxAllowableOffset:0.5,geometryPrecision:2}));
  const acc=new Map();
  for(const f of j.features||[]){const cat=String((f.attributes||{})[field]||'').trim()||'—',rr=(f.geometry||{}).rings||[];let m2=null;
    if(G.area>0){if(!rr.length)continue;m2=interArea(toMP(rr),G.mp);if(m2<2)continue}
    const o=acc.get(cat)||{cat,descr:DESCR[cat]||'',m2:null};if(m2!=null)o.m2=(o.m2||0)+m2;acc.set(cat,o)}
  const out=[...acc.values()];
  out.forEach(o=>{if(o.m2!=null&&G.area>0){o.pct=Math.round(Math.min(100,100*o.m2/G.area)*10)/10;o.m2=Math.round(o.m2*10)/10}else o.pct=null});
  return out.sort((a,b)=>(b.m2||0)-(a.m2||0))}
async function dasCheck(rings,x,y,G){const res={};
  await Promise.all(DSVCS.map(([k,svc,field])=>dasAreas(rings,x,y,G,svc,field).then(a=>{res[k]=[a,null]},e=>{res[k]=[null,e.message]})));
  const lab=Object.fromEntries(DSVCS.map(s=>[s[0],s[3]]));
  const out={source:'',label:'',areas:[],outside:null,old:res.old[0]||[],error:'',warn:''};
  for(const k of ['kyrosh','anarthsh']){const a=res[k][0];if(a&&a.length){Object.assign(out,{source:k,label:lab[k],areas:a});break}}
  if(!out.source){const errs=['kyrosh','anarthsh'].map(k=>res[k][1]).filter(Boolean);if(errs.length)out.error=errs[0]}
  else if(out.source==='anarthsh'&&res.kyrosh[1])out.warn='Ο κυρωμένος δασικός χάρτης δεν απάντησε — εμφανίζεται η ανάρτηση. Ξαναδοκιμάστε.';
  if(out.areas.length){const cov=out.areas.reduce((s,o)=>s+(o.pct||0),0),rest=Math.max(0,100-cov),restM=G.area>0?G.area*rest/100:0;
    if(G.area>0&&rest>=.5&&restM>=5)out.areas.push({cat:'—',descr:'χωρίς χαρακτηρισμό στον '+(out.source==='kyrosh'?'κυρωμένο':'αναρτημένο')+' χάρτη',m2:Math.round(restM*10)/10,pct:Math.round(rest*10)/10,uncovered:true});
    const cats=out.areas.filter(o=>!o.uncovered);out.outside=!!cats.length&&cats.every(o=>OUTSIDE.has(o.cat));
    out.uncovered_pct=out.areas.some(o=>o.uncovered)?Math.round(rest*10)/10:0}
  return out}

/* ---------------- όροι δόμησης (tmcheck/oroi.py) ---------------- */
const ARTIO=4000,KAT_MAX=360;
const KODIKAS='Κώδικας Χωροταξίας–Πολεοδομίας (ν. 5306/2026, ΦΕΚ Α΄ 88/08.06.2026), άρθρα 250–263';
const PROSOPO='25 m σε κοινόχρηστο δρόμο, ή 45 m και βάθος 50 m σε διεθνή / εθνική / επαρχιακή / δημοτική οδό';
// όπως το "%.nf" της Python: ακριβώς στο μισό (π.χ. 2.5) στρογγυλεύει στο ζυγό, όχι προς τα πάνω
const _n=(v,d=0)=>{v=+v;const a=Math.abs(v),x=a.toFixed(d+30),t=x.slice(x.indexOf('.')+d+1);   // ακριβή ψηφία του αριθμού
  if(t[0]==='5'&&/^0*$/.test(t.slice(1))){const k=Number(x.slice(0,x.indexOf('.')+d+1).replace('.','')),r=String(k%2?k+1:k).padStart(d+1,'0');
    const s=d?r.slice(0,-d)+'.'+r.slice(-d):r;return (v<0&&/[1-9]/.test(s)?'-':'')+s}
  return v.toFixed(d)};
function katoikia(e){if(e<ARTIO)return null;const v=e<=8000?186+(e-4000)*0.018:258+(e-8000)*0.009;return Math.min(v,KAT_MAX)}
const layer=(res,key)=>((res.tee||{}).layers||[]).find(l=>l.key===key)||{items:[],error:(res.tee||{}).error||'δεν ελέγχθηκε'};
const _v=(it,k)=>(it[k]||{}).value;
const norm=t=>String(t??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const NRe=p=>{const r=new RegExp(p,'u');return {search:t=>r.test(norm(t))}};
// \b της Python (Unicode) ↔ όρια λέξης για ελληνικά: (?<![\p{L}\p{N}_]) … (?![\p{L}\p{N}_]).
// Παλιά iPhone (πριν από iOS 16.4) δεν έχουν «lookbehind»: ισοδύναμο με (?:^|[^…]) για αναζήτηση
let LB=true;try{new RegExp('(?<!a)b','u')}catch(e){LB=false}
const B=LB?'(?<![\\p{L}\\p{N}_])':'(?:^|[^\\p{L}\\p{N}_])',E='(?![\\p{L}\\p{N}_])',W='[\\p{L}\\p{N}_]*';
const PLAN_RE=NRe(`ΓΕΝΙΚ${W} ΠΟΛΕΟΔΟΜΙΚ${W} ΣΧΕΔ|${B}Γ\\.?Π\\.?Σ${E}|Σ\\.?Χ\\.?Ο\\.?Ο\\.?Α\\.?Π|ΖΩΝ${W} ΟΙΚΙΣΤΙΚΟΥ ΕΛΕΓΧΟΥ|${B}Ζ\\.?Ο\\.?Ε${E}|ΤΟΠΙΚ${W} ΠΟΛΕΟΔΟΜΙΚ${W} ΣΧΕΔ|ΕΙΔΙΚ${W} ΠΟΛΕΟΔΟΜΙΚ${W} ΣΧΕΔ`);
const NOBUILD=NRe(`ΑΠΑΓΟΡ${W}\\.?\\s+(?:Η\\s+)?ΔΟΜΗΣ`);
const RYM_RE=NRe(`ΡΥΜΟΤΟΜΙΚ|ΠΟΛΕΟΔΟΜΙΚ${W} ΜΕΛΕΤ|ΕΠΕΚΤΑΣ|ΕΝΤΑΞ`);
const PLAN_KEYS=[['zoe','ΖΟΕ'],['pd','Ζώνη ΠΔ προστασίας'],['attiki','Ζώνη Α/Β Αττικής'],['xrgps','ΓΠΣ / ΣΧΟΟΑΠ']];
const SHOW=['NAME','ZON_PROST_TYPE','GEN_XRHSH','EID_XRHSH','OD','XRHSH','PER_ZOE_TITLE'];
const https=u=>typeof u==='string'&&u.startsWith('https://')?u:'';
function acts_(res){return layer(res,'plan').items.map(it=>({fek:_v(it,'FEK')||'',title:_v(it,'TITLE')||'',kind:_v(it,'APOF_EIDOS')||'',theme:_v(it,'APOF_THEME')||'',url:https(_v(it,'FEK_FILE_URL')),pct:it._pct}))}
function planning(res){const out=[],seen=new Set();
  for(const [key,kind] of PLAN_KEYS)for(const it of layer(res,key).items){const k=JSON.stringify([key,_v(it,'FEK'),_v(it,'NAME')]);if(seen.has(k))continue;seen.add(k);
    out.push({kind,fek:_v(it,'FEK')||'',title:_v(it,'TITLE')||'',url:https(_v(it,'FEK_FILE_URL')),
      fields:SHOW.filter(f=>_v(it,f)).map(f=>[(it[f]||{}).label||f,String(_v(it,f))]),pct:it._pct})}
  for(const a of acts_(res))if(PLAN_RE.search(a.title+' '+a.theme)&&!out.some(p=>p.fek===a.fek))
    out.push({kind:'Πολεοδομικός σχεδιασμός',fek:a.fek,title:a.title,url:a.url,fields:a.kind?[['Τύπος έγκρισης',a.kind]]:[],pct:a.pct});
  return out}
function otherActs(res,plan){const have=new Set(plan.map(p=>p.fek));return acts_(res).filter(a=>!have.has(a.fek)&&!PLAN_RE.search(a.title+' '+a.theme))}
const TERM_KEYS=['sd','kalypsi','ypsos','artio','sys'];
const nearOf=(res,key)=>(((res.tee||{}).near||{})[key])||{};
const num=v=>{if(v==null||v==='')return null;const f=parseFloat(String(v).replace(',','.'));return isNaN(f)||!/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(String(v).replace(',','.'))?null:f};
function inPlan(res){const cov=it=>it._pct==null||it._pct>=50;
  if(['ot'].concat(TERM_KEYS).some(k=>layer(res,k).items.some(cov)))return true;
  return acts_(res).some(a=>{const t=a.title+' '+a.theme;return (a.pct||0)>=50&&RYM_RE.search(t)&&!PLAN_RE.search(t)})}
const pctTxt=it=>{const p=it._pct;return p==null||p>=99.5?'':' (στο '+_n(p)+'% του οικοπέδου)'};
function sysTxt(v){const t=String(v||'').toLowerCase();
  if(t.includes('συνεχ')&&!t.includes('πρώην'))return 'τα κτίρια χτίζονται κολλητά στα πλαϊνά όρια με τους γείτονες';
  if(t.includes('πρώην'))return 'παλιό «συνεχές» σύστημα: σήμερα εφαρμόζεται κατά κανόνα ο ΝΟΚ (κολλητά ή με αποστάσεις, ανάλογα με τους γείτονες)';
  if(t.includes('πανταχ')||t.includes('ελεύθερ'))return 'το κτίριο πρέπει να απέχει από όλα τα όρια του οικοπέδου';
  if(t.includes('μικτ')||t.includes('ημι'))return 'το κτίριο μπορεί να κολλά σε ένα πλαϊνό όριο και να απέχει από τα άλλα';
  return ''}
function extra(it,...fields){const vals=[];for(const f of fields){const v=_v(it,f);   // όπως η Python: «if v and str(v).strip() and str(v).strip() not in vals»
    if(v!=null&&v!==''&&v!==0&&v!==false&&String(v).trim()&&!vals.includes(String(v).trim()))vals.push(String(v).trim().replace(/\.+$/,''))}
  return vals.length?'Σημείωση σχεδίου: '+vals.join(' · ')+'. ':''}
const items=(res,key)=>layer(res,key).items.filter(it=>it._pct==null||it._pct>=5);
const m_=v=>_n(v,+v%1===0?0:((+v*10)%1===0?1:2));
const TERM_NAMES={sd:'ΣΔ',kalypsi:'κάλυψη',ypsos:'ύψος / όροφοι',artio:'αρτιότητα',sys:'οικοδομικό σύστημα'};
const firstNum=(L,f)=>{for(const it of L){const n=num(_v(it,f));if(n)return n}return null};
function computePlan(res){const e=+res.area,rows=[],srcs={},seen=[];
  const src=(it,key)=>{const f=_v(it,'FEK');if(!f)return;
    if(!srcs[f]){srcs[f]={fek:f,url:https(_v(it,'FEK_FILE_URL')),kind:_v(it,'APOF_EIDOS')||'',title:_v(it,'TITLE')||'',date:_v(it,'PUBL_DATE')||'',terms:[]};seen.push(f)}
    if(!srcs[f].terms.includes(TERM_NAMES[key]))srcs[f].terms.push(TERM_NAMES[key])};
  const kal=items(res,'kalypsi');let kMain=null;for(const it of kal){const n=num(_v(it,'SYNT_KALYPSIS'));if(n!=null){kMain=n;break}}
  const yps=items(res,'ypsos'),oro=firstNum(yps,'NUM_OROFON'),hmax=firstNum(yps,'MAX_HEIGHT_M');
  for(const it of items(res,'sd')){src(it,'sd');
    let sd=null;for(const f of ['SD_TIMH','SYNT_DOMHSHS','SD']){const n=num(_v(it,f));if(n!=null){sd=n;break}}
    const cm=String(_v(it,'SD_COMMENT')||'').trim(),klim=_v(it,'SD_KLIMAKOTOS'),tom=_v(it,'SD_TOMEAS');
    const ex=(klim?'Κλιμακωτός: '+klim+'. ':'')+(tom?'Τομέας: '+tom+'. ':'');
    if(sd!=null)rows.push({k:'Συντελεστής δόμησης',v:_n(sd,2)+pctTxt(it),note:ex+'Δηλαδή έως '+_n(e*sd)+' m² δόμηση συνολικά σε όλους τους ορόφους.'});
    else if(kMain&&oro&&cm.toLowerCase().includes('κάλυψη')&&cm.toLowerCase().includes('όροφ')){sd=Math.round(kMain/100*oro*100)/100;
      rows.push({k:'Συντελεστής δόμησης',v:_n(sd,2)+' (= κάλυψη '+_n(kMain)+'% × '+_n(oro)+' όροφοι)'+pctTxt(it),
        note:'Όπως ορίζει το σχέδιο: «'+cm+'». '+ex+'Δηλαδή έως '+_n(e*sd)+' m² δόμηση συνολικά σε όλους τους ορόφους.'})}
    else if(cm||klim)rows.push({k:'Συντελεστής δόμησης',v:cm||'κλιμακωτός',note:ex.trim()})}
  for(const it of kal){src(it,'kalypsi');const k=num(_v(it,'SYNT_KALYPSIS')),mx=num(_v(it,'MAX_EMBADO_M2'));if(k==null&&!mx)continue;
    const cap=Math.min(...[k!=null?e*k/100:null,mx].filter(x=>x!=null));
    const v=[k!=null?_n(k)+'%':'',mx?'έως '+_n(mx)+' m²':''].filter(Boolean).join(' · ');
    rows.push({k:'Κάλυψη',v:v+pctTxt(it),note:extra(it,'SYNTHIKI_TXT','REMARKS')+'Δηλαδή έως '+_n(cap)+' m² αποτύπωμα κτιρίου στο έδαφος.'})}
  for(const it of yps){src(it,'ypsos');const n=num(_v(it,'NUM_OROFON')),hm=num(_v(it,'MAX_HEIGHT_M'));
    const v=[hm?m_(hm)+' m':'',n?_n(n)+' όροφοι':''].filter(Boolean).join(' · ');
    if(v)rows.push({k:'Μέγιστο ύψος',v:v+pctTxt(it),note:extra(it,'OROR_MAX_HEIGHT_COMMENT','OROR_NUM_OROFON_COMMENT','SYNTHIKI_TXT').trim()})}
  const isExc=it=>norm(_v(it,'OROS_TYPE')).includes('ΠΑΡΕΚΚΛ');let aMin=null,aOk=null;
  for(const it of items(res,'artio').slice().sort((a,b)=>isExc(a)-isExc(b))){src(it,'artio');
    const m=num(_v(it,'ELAX_EMBADO_M2')),pr=num(_v(it,'ELAX_PROSOP_M')),d=_v(it,'DATE_PAREKLISIS'),exc=isExc(it);
    let v=[m!=null?_n(m)+' m²':'',pr?'πρόσωπο '+m_(pr)+' m':''].filter(Boolean).join(' · ')||'βλ. ΦΕΚ';
    v+=exc?' (κατά παρέκκλιση)':' (κατά κανόνα)';let note;
    if(exc){note=d?'Για οικόπεδα που υπήρχαν στις '+d+' (ημ/νία ισχύος της παρέκκλισης). ':'Μόνο υπό τις προϋποθέσεις του σχεδίου. ';
      if(m!=null&&aOk===false)note+=e>=m?'Το οικόπεδο ('+_n(e)+' m²) την πληροί ως προς το εμβαδόν, αν υπήρχε ήδη τότε.':'Το οικόπεδο ('+_n(e)+' m²) ούτε αυτήν την πληροί.'}
    else{if(aMin==null&&m!=null){aMin=m;aOk=e>=m}
      note=m!=null?(e>=m?'Το οικόπεδο ('+_n(e)+' m²) την πληροί ως προς το εμβαδόν· ελέγξτε και το πρόσωπο. ':'Το οικόπεδο ('+_n(e)+' m²) ΔΕΝ την πληροί κατά κανόνα — δείτε τις παρεκκλίσεις παρακάτω. '):''}
    rows.push({k:'Αρτιότητα',v,ok:m!=null&&!exc?e>=m:null,note:(extra(it,'SYNTHIKI_TXT','REMARKS')+note).trim()})}
  for(const it of items(res,'sys')){src(it,'sys');const v=String(_v(it,'OIK_SYSTHMA')||'').trim(),t=sysTxt(v);
    rows.push({k:'Οικοδομικό σύστημα',v:v||'βλ. ΦΕΚ',note:(extra(it,'SYNTHIKI_TXT','OROIKS_COMMENT')+(t?t[0].toUpperCase()+t.slice(1)+'.':'')).trim()})}
  if(hmax){const D=3+0.10*hmax,dd=2.5+0.05*hmax,h7=Math.min(7,hmax);
    rows.push({k:'Αποστάσεις από όρια',v:'Δ = '+_n(D,2)+' m · δ = '+_n(dd,2)+' m (για Η = '+m_(hmax)+' m)',
      note:'Δ = 3 m + 0.10·Η (από το πίσω όριο), δ = 2.50 m + 0.05·Η (από τα πλάγια, ή κολλητά ανάλογα με το σύστημα και τους γείτονες) — άρθ. 198 Κώδικα Χωροταξίας–Πολεοδομίας (πρώην ΝΟΚ). Με χαμηλότερο κτίριο μικραίνουν (π.χ. Η = '+m_(h7)+' m: Δ = '+_n(3+0.10*h7,2)+' m, δ = '+_n(2.5+0.05*h7,2)+' m).'})}
  const cut=k=>(nearOf(res,k).items||[]).some(i=>(i.dist??1)<=0.5);
  if(cut('rymot'))rows.push({k:'Ρυμοτομική γραμμή',v:'Τέμνει το οικόπεδο',warn:true,note:'Τμήμα του οικοπέδου προβλέπεται για δρόμο ή κοινόχρηστο χώρο (ρυμοτομούμενο): δεν χτίζεται και το καθαρό οικόπεδο είναι μικρότερο.'});
  if(cut('oikod'))rows.push({k:'Οικοδομική γραμμή',v:'Τέμνει το οικόπεδο',note:'Το κτίριο τοποθετείται πίσω από την οικοδομική γραμμή· το μπροστινό τμήμα (πρασιά) μένει ακάλυπτο.'});
  if(!rows.length)rows.push({k:'Όροι δόμησης',v:'Δεν υπάρχουν στον ΕΨΧ για αυτή τη θέση — δείτε το ΦΕΚ του σχεδίου',warn:true});
  const acts=seen.map(f=>srcs[f]);if(acts.length)rows.unshift({k:'ΦΕΚ όρων δόμησης',v:'',acts});
  return {kind:'entos',rows,artio:aMin,artio_ok:aOk,katoikia:null,planned:true,
    note:'Ενδεικτικά, από τον Ενιαίο Ψηφιακό Χάρτη ΤΕΕ. Ισχύουν επιπλέον ο ΝΟΚ (Κώδικας Χωροταξίας–Πολεοδομίας) και τυχόν νεότερες τροποποιήσεις. Επιβεβαίωση στην Υπηρεσία Δόμησης (ΥΔΟΜ).'}}
const PD85='Για οικισμούς κάτω των 2000 κατοίκων ισχύουν κατά κανόνα οι όροι του π.δ. 24.4.1985 (ΦΕΚ Δ΄ 181/1985), εκτός αν η πράξη οριοθέτησης ορίζει διαφορετικά.';
function computeOikTee(res,oi){const acts=[],seen=new Set();
  for(const o of oi){const f=o.fek||'';if(f&&!seen.has(f)){seen.add(f);acts.push({fek:f,url:https(o.u),kind:o.ae||'',title:o.t||'',date:o.pd||'',terms:[]})}}
  for(const it of layer(res,'oria_oik').items){const f=_v(it,'FEK');if(f&&!seen.has(f)){seen.add(f);acts.push({fek:f,url:https(_v(it,'FEK_FILE_URL')),kind:_v(it,'APOF_EIDOS')||'',title:_v(it,'TITLE')||'',date:_v(it,'PUBL_DATE')||'',terms:[]})}}
  const uniq=a=>[...new Set(a.filter(Boolean))];
  const names=uniq(oi.map(o=>o.n)).join(', ')||uniq(layer(res,'oria_oik').items.map(it=>_v(it,'NAME'))).join(', ');
  const rows=[];if(acts.length)rows.push({k:'Πράξη οριοθέτησης οικισμού',v:'',acts});
  rows.push({k:'Όροι δόμησης',warn:true,v:'Εντός ορίου οικισμού'+(names?' '+names:'')+' — οι όροι (αρτιότητα, συντελεστής, κάλυψη, ύψος) ορίζονται στο ΦΕΚ οριοθέτησης',
    note:'Ο Ενιαίος Ψηφιακός Χάρτης ΤΕΕ έχει το όριο του οικισμού αλλά όχι ψηφιοποιημένους όρους δόμησης. Ανοίξτε το ΦΕΚ από τον σύνδεσμο. '+PD85});
  const plan=planning(res);if(plan.length)rows.push({k:'Πράξεις στη θέση',v:'Ελέγξτε και τις πράξεις που καλύπτουν τη θέση',plan});
  return {kind:'oik',rows,artio:null,artio_ok:null,katoikia:null,planned:true,note:'Από τον Ενιαίο Ψηφιακό Χάρτη ΤΕΕ — δεν υποκαθιστά τον έλεγχο της Υπηρεσίας Δόμησης (ΥΔΟΜ).'}}
const PRASINO={k:'Τέλος Πράσινου Ταμείου (πληρώνεται με την άδεια)',v:'5% επί του προϋπολογισμού της άδειας (ή 5‰ με αναλυτικό) · 250–5000 €',
  note:'Άρθ. 250 παρ. 1 Κώδικα Χωροταξίας–Πολεοδομίας: σε γήπεδα χωρίς πολεοδομικό σχεδιασμό, καθώς και σε γήπεδα εκτός σχεδίου εντός Natura. Δεν ζητείται για Έγκριση Εργασιών Δόμησης Μικρής Κλίμακας — εγκύκλιος ΥΠΕΝ/ΔΑΟΚΑ/117814/3961/10.11.2022.'};
function applies(res){if(!res.tee||res.area==null||res.oik==null)return false;
  if(layer(res,'ot').error||layer(res,'oria_oik').error)return false;
  if(layer(res,'ot').items.length||layer(res,'oria_oik').items.length||inPlan(res))return false;
  return !((res.oik||{}).inside||[]).length}
function computeEktos(res){if(!applies(res))return null;
  const e=+res.area,plan=planning(res),acts=otherActs(res,plan),nosx=!plan.length,rows=[];
  if(plan.length)rows.push({k:'Όροι δόμησης',v:'Τους όρους δόμησης τους ορίζει η πράξη της περιοχής (ΦΕΚ παρακάτω)',plan,warn:true,
    note:'Ελάχιστο μέγεθος γηπέδου, κάλυψη, συντελεστής, ύψος και επιτρεπόμενες χρήσεις προκύπτουν από τη ζώνη της πράξης στην οποία βρίσκεται το γεωτεμάχιο. Οι αριθμοί βρίσκονται στο ΦΕΚ.'});
  if(acts.length)rows.push({k:'Άλλες πράξεις στη θέση',v:'Ελέγξτε αν ορίζουν χρήσεις ή όρους για το γεωτεμάχιο',acts,warn:true,
    note:'Π.χ. χαρακτηρισμός προστατευόμενης περιοχής με χρήσεις και όρους (ΚΥΑ). Δεν μεταφράζονται αυτόματα σε όρους δόμησης.'});
  const natura=layer(res,'natura').items.length>0;
  if(plan.length){
    for(const it of items(res,'xrgps')){let [gen,eid,rm]=['PER_CAT_GEN','PER_CAT_EID','REMARKS'].map(f=>String(_v(it,f)||'').trim());
      gen=gen||String(_v(it,'GEN_XRHSH_GPS')||'').trim();if(!(gen||eid||rm))continue;
      rows.push({k:'Ζώνη ΓΠΣ / ΣΧΟΟΑΠ',v:[gen,eid].filter(Boolean).join(' · ')+pctTxt(it),note:[rm,_v(it,'FEK')?'ΦΕΚ '+_v(it,'FEK'):''].filter(Boolean).join(' · ')});
      if(NOBUILD.search([gen,eid,rm].join(' ')))rows.push({k:'Δόμηση',v:'Απαγορεύεται η δόμηση στη ζώνη'+pctTxt(it),ok:false,
        note:'Σύμφωνα με τον χαρακτηρισμό της ζώνης στον ΕΨΧ. Τα ακριβή όρια και το πλάτος της ζώνης δίνονται στο ΦΕΚ — επιβεβαιώστε στην ΥΔΟΜ.'})}
    if(natura)rows.push(PRASINO);
    return {kind:'ektos',rows,artio:null,artio_ok:null,katoikia:null,planned:true,note:'Ενδεικτικά — δεν υποκαθιστά τον έλεγχο της Υπηρεσίας Δόμησης (ΥΔΟΜ). Σε δασικές εκτάσεις προηγείται η δασική νομοθεσία.'}}
  const ok=e>=ARTIO;
  rows.push({k:'Αρτιότητα',v:_n(ARTIO)+' m² (κατά κανόνα) — το γήπεδο ('+_n(e)+' m²) '+(ok?'την πληροί':'ΔΕΝ την πληροί'),ok,
    note:'Πρόσωπο που χρειάζεται: '+PROSOPO+' (άρθ. 251 παρ. 1 Κώδικα Χωροταξίας–Πολεοδομίας)'+(ok?'':'. Μικρότερα γήπεδα χτίζονται μόνο κατά παρέκκλιση, ανάλογα με το πότε δημιουργήθηκαν (ημερομηνία συμβολαίου).')});
  const nr=(res.oik||{}).near||[],n0=nr[0]||null,dist=n0?_n(n0.dist)+' m από το όριο οικισμού '+(n0.n||''):'χωρίς οικισμό έως 10 km';
  rows.push({k:'Ζώνη 500 m από οικισμό',v:'Δεν δίνει ευνοϊκότερους όρους εδώ · '+dist,
    note:'Η εγγύτητα σε οικισμό δεν επιτρέπει μικρότερο γήπεδο όταν η περιοχή δεν έχει πολεοδομικό σχέδιο (ΖΟΕ / ΓΠΣ / ΣΧΟΟΑΠ / διάταγμα) — άρθ. 250 παρ. 1 Κώδικα Χωροταξίας–Πολεοδομίας.'});
  rows.push({k:'Κατάτμηση',v:'Επιτρέπεται, αλλά κάθε νέο κομμάτι χτίζεται μόνο αν έχει πάλι τουλάχιστον '+_n(ARTIO)+' m² και πρόσωπο σε δρόμο'});
  rows.push({k:'Γενικοί όροι δόμησης',v:'ΣΔ 0.18 · κάλυψη 10% · 7.50 m · 2 όροφοι · αποστάσεις 15 m',
    note:'Δηλαδή έως '+_n(e*0.18)+' m² δόμηση και έως '+_n(e*0.10)+' m² αποτύπωμα κτιρίου. Για κατοικία ισχύει επιπλέον το ανώτατο όριο της επόμενης γραμμής. Μειωμένοι όροι για περιοχές χωρίς πολεοδομικό σχέδιο — άρθ. 250 παρ. 1 · '+KODIKAS+'.'});
  const k=katoikia(e);
  if(k!=null){const f=e>8000?'258 + ('+_n(e)+' − 8000) × 0.009 = '+_n(258+(e-8000)*0.009,1)+' m²':'186 + ('+_n(e)+' − 4000) × 0.018 = '+_n(186+(e-4000)*0.018,1)+' m²';
    rows.push({k:'Κατοικία (μέγιστη)',v:'Έως '+_n(k)+' m²',note:'Άρθ. 256 παρ. 1β Κώδικα Χωροταξίας–Πολεοδομίας: '+f+' (ανώτατο '+_n(KAT_MAX)+' m²).'})}
  else rows.push({k:'Κατοικία (μέγιστη)',v:'Κατοικία δεν επιτρέπεται κατά κανόνα (το γήπεδο είναι μικρότερο από το ελάχιστο)',note:'Μπορεί να επιτρέπεται κατά παρέκκλιση — ανάλογα με το πότε δημιουργήθηκε το γήπεδο.'});
  if(e>=2*ARTIO){const half=katoikia(e/2),tot=2*half,en=tot*0.85;
    rows.push({k:'Κατοικία (ενιαίο γήπεδο)',v:'Έως '+_n(en)+' m² — αν το γήπεδο θα μπορούσε να χωριστεί σε 2 κομμάτια των '+_n(ARTIO)+' m²',
      note:'Άρθ. 256 παρ. 1βγ Κώδικα Χωροταξίας–Πολεοδομίας: άθροισμα των κτιρίων που θα επιτρέπονταν στα 2 γήπεδα μετά την κατάτμηση (2 × '+_n(half,1)+' = '+_n(tot)+' m²) μείον 15% = '+_n(en)+' m². Μία οικοδομή, το γήπεδο μένει ενιαίο (μεταβιβάσεις κατά παράβαση άκυρες). Προϋπόθεση: να συντρέχουν οι όροι κατάτμησης — κάθε νέο γήπεδο ≥ 4000 m² και με το απαιτούμενο πρόσωπο σε δρόμο.'})}
  rows.push({k:'Τουριστικά καταλύματα',v:'Ελάχιστο γήπεδο 8000 m² (4000 m² για ξενοδοχεία με κριτήρια), κάλυψη 20%, ΣΔ 0.18 έως 50 στρ., 0.15 για 50–100 στρ., 0.10 πάνω από 100 στρ. — άρθ. 263'},
    {k:'Αγροτικά κτίρια (αποθήκες, στάβλοι)',v:'Κατά παρέκκλιση με απόφαση Γ.Γ. Αποκ. Διοίκησης: κάλυψη έως 30%, ΣΔ έως 0.8, αποστάσεις ≥5 m — άρθ. 252'},
    {k:'Βιομηχανία / βιοτεχνία',v:'Κάλυψη 30%, ύψος 11 m, ΣΔ 0.6, αποστάσεις 10 m (απαγορεύεται κοντά σε οικισμούς >2000 κατ.) — άρθ. 254'},
    {k:'Γραφεία / καταστήματα',v:'Έως 550 m² συνολικά — άρθ. 255'});
  rows.push(PRASINO);   // nosx: εδώ πάντα χωρίς πολεοδομικό σχεδιασμό
  return {kind:'ektos',rows,artio:ARTIO,artio_ok:ok,katoikia:k,planned:false,note:'Ενδεικτικά — δεν υποκαθιστά τον έλεγχο της Υπηρεσίας Δόμησης (ΥΔΟΜ). Σε δασικές εκτάσεις προηγείται η δασική νομοθεσία.'}}
function compute(res){
  if(res.tee&&res.area!=null&&!(res.tee||{}).error&&inPlan(res))return computePlan(res);
  const oi=(res.oik||{}).inside||[];
  if((oi.length||layer(res,'oria_oik').items.length)&&res.area!=null)return computeOikTee(res,oi);
  return computeEktos(res)}   // το «κενό του δασικού χάρτη» (όριο οικισμού) το κάνει μόνο ο υπολογιστής

/* ---------------- όλα μαζί ----------------
   C: {rings:[[x,y]…] (όπως το Κτηματολόγιο, χωρίς διπλό τελευταίο), pt:[x,y] (σημείο ή εσωτερικό σημείο), area, oik}
   → ίδια μορφή με το /api/check/full του υπολογιστή */
async function run(C){if(!PC())throw new Error('λείπει η βιβλιοθήκη γεωμετρίας');DEADLINE=Date.now()+BUDGET;
  const rings=(C.rings||[]).filter(r=>r.length>=3),[x,y]=C.pt;
  const mp=rings.length?toMP(rings):null,G={mp,area:mp?mpArea(mp):0,pt:rings.length?null:[x,y],segs:[]};
  rings.forEach(r=>{const c=closed(r);for(let i=0;i+1<c.length;i++)G.segs.push([c[i],c[i+1]])});
  if(!G.segs.length)G.segs.push([[x,y],[x,y]]);
  const area=rings.length?(C.area!=null?+C.area:G.area):null;
  const out={area,oik:C.oik||null,phone:true,priv_on:false,oikgap:null};
  const [tee,das]=await Promise.all([teeCheck(rings,x,y,G).catch(e=>({layers:[],near:{},error:e.message})),dasCheck(rings,x,y,G).catch(e=>({error:e.message}))]);
  out.tee=tee;out.dasika=das;
  try{out.oroi=compute(out)}catch(e){out.oroi=null}
  // το κινητό με αδύναμο σήμα: αν δεν απάντησε επίπεδο πολεοδομικού σχεδιασμού, οι «γενικοί όροι εκτός σχεδίου» μπορεί να είναι
  // λάθος (η περιοχή ίσως έχει ΖΟΕ/ΓΠΣ) → καθόλου όροι, με «δεν απάντησε κάποια πηγή · ξαναδοκιμάστε»
  const miss=(tee.layers||[]).filter(l=>l.error&&PLAN_LAYERS.includes(l.key));
  if(out.oroi&&out.oroi.kind==='ektos'&&miss.length){out.oroi=null;tee.error='δεν απάντησαν: '+miss.map(l=>l.name).join(', ')}
  return out}
window.CKP={run,compute,_n,norm,toMP,mpArea,distTo};
})();
