/* Daily / Monthly tracker engine. Runs after js/loader.js has built D (sections) and CAMPS from the sheet. */

const LOGO_SRC = window.__LOGO || "logo.png";   /* the exported single file carries the logo itself */
const VIEWCFG = window.VIEW || {};
const STORE = VIEWCFG.store || "daily";
const $ = s => document.querySelector(s);
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONF = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WD = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const pd = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
const iso = d => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fd = s => { const d = pd(s); return d.getDate()+" "+MON[d.getMonth()]; };
const fdy = s => fd(s)+" "+pd(s).getFullYear();
const rng = (f,t) => f===t ? fd(f) : (pd(f).getMonth()===pd(t).getMonth() ? pd(f).getDate()+" – "+fd(t) : fd(f)+" – "+fd(t));
const esc = s => String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
const chg = (a,b) => (a==null||b==null||!b) ? null : (a-b)/b;
const pct = (v,dp=1) => v==null||!isFinite(v) ? "–" : (v>0?"+":"")+(v*100).toFixed(dp)+"%";
const dIdx = {}; D.dates.forEach((s,i) => dIdx[s] = i);
const FIRST = D.dates[0], LAST = D.dates[D.dates.length-1];
const daysIn = s => { const d = pd(s); return new Date(d.getFullYear(), d.getMonth()+1, 0).getDate(); };
/* months are keyed "November 2026" so several years can sit side by side */
const monthName = s => MONF[pd(s).getMonth()]+" "+pd(s).getFullYear();

/* ---------- metric definitions ---------- */
const fN = v => v==null ? "–" : Math.round(v).toLocaleString("en-US");
const fC = dp => v => v==null ? "–" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fP = dp => v => v==null ? "–" : (v*100).toFixed(dp)+"%";
const fX = v => v==null ? "–" : v.toFixed(2);
const SUMS = ["Impressions","Clicks","Cost","Sessions","Engaged Sessions","View Item List","Add To Cart","Orders","SG Growth Orders","Activations","Views","Completed Views","_ISim","_ISel","_TISim","_TISel"];
const META = {
  "Impressions":{k:"sum",fmt:fN,dir:1}, "Clicks":{k:"sum",fmt:fN,dir:1}, "Cost":{k:"sum",fmt:fC(2),dir:0},
  "Sessions":{k:"sum",fmt:fN,dir:1}, "View Item List":{k:"sum",fmt:fN,dir:1}, "Add To Cart":{k:"sum",fmt:fN,dir:1},
  "Orders":{k:"sum",fmt:fN,dir:1}, "SG Growth Orders":{k:"sum",fmt:fN,dir:1}, "Activations":{k:"sum",fmt:fN,dir:1},
  "CTR":{k:"r",a:"Clicks",b:"Impressions",fmt:fP(2),dir:1},
  "CPC":{k:"r",a:"Cost",b:"Clicks",fmt:fC(2),dir:-1},
  "CPM":{k:"r",a:"Cost",b:"Impressions",x:1000,fmt:fC(2),dir:-1},
  "Session Rate":{k:"r",a:"Sessions",b:"Clicks",fmt:fP(2),dir:1},
  "Session to View Item List":{k:"r",a:"View Item List",b:"Sessions",fmt:fP(2),dir:1},
  "View Item to ATC":{k:"r",a:"Add To Cart",b:"View Item List",fmt:fP(2),dir:1},
  "ATC to Orders":{k:"r",a:"Orders",b:"Add To Cart",fmt:fP(2),dir:1},
  "Conv Rate (Orders/clicks)":{k:"r",a:"Orders",b:"Clicks",fmt:fP(2),dir:1},
  "CPO":{k:"r",a:"Cost",b:"Orders",fmt:fC(2),dir:-1},
  "SG Growth CPO":{k:"r",a:"Cost",b:"SG Growth Orders",fmt:fC(2),dir:-1},
  "Activation Rate":{k:"r",a:"Activations",b:"SG Growth Orders",fmt:fP(2),dir:1},
  "CPGA":{k:"r",a:"Cost",b:"Activations",fmt:fC(2),dir:-1},
  "Conv. rate (Orders/sessions)":{k:"r",a:"Orders",b:"Sessions",fmt:fP(2),dir:1},
  "Conv. rate (Growth Orders/sessions)":{k:"r",a:"SG Growth Orders",b:"Sessions",fmt:fP(2),dir:1},
  "Bounce Rate":{k:"w",w:"Sessions",fmt:fP(2),dir:-1},
  "Impr Share":{k:"r",a:"_ISim",b:"_ISel",fmt:fP(2),dir:1},
  "Top Impr Share":{k:"r",a:"_TISim",b:"_TISel",fmt:fP(2),dir:1},
  "Engaged Sessions":{k:"sum",fmt:fN,dir:1}, "Views":{k:"sum",fmt:fN,dir:1}, "Completed Views":{k:"sum",fmt:fN,dir:1},
  "View Completion Rate":{k:"r",a:"Completed Views",b:"Views",fmt:fP(2),dir:1},
  "BOFU Unique Reach":{k:"avg",fmt:fN,dir:1},
  "Avg freq":{k:"avg",fmt:fX,dir:0}
};
const meta = n => META[n] || {k:"avg",fmt:v=>v==null?"–":v.toLocaleString("en-US",{maximumFractionDigits:2}),dir:0};
const GROUPS = [["Delivery",["Impressions","Impr Share","Top Impr Share","CPM","Clicks","CTR","CPC","Cost","BOFU Unique Reach","Avg freq"]],
  ["Site funnel",["Bounce Rate","Sessions","Session Rate","View Item List","Session to View Item List","Add To Cart","View Item to ATC"]],
  ["Orders",["Orders","ATC to Orders","Conv Rate (Orders/clicks)","CPO","Conv. rate (Orders/sessions)"]],
  ["SG growth",["SG Growth Orders","SG Growth CPO","Activations","Activation Rate","CPGA","Conv. rate (Growth Orders/sessions)"]]];

/* sections (TikTok excluded: its rows do not line up with their labels in the tracker) */
/* metrics left out of a view (tables, cards, KPI chooser): the Daily view has no video metrics */
const HIDE_IN_VIEW = {daily: ["Views","Completed Views","View Completion Rate"]};
const HIDE = new Set(HIDE_IN_VIEW[VIEWCFG.store] || []);
const SECS = D.secs.map(s => { s.m = s.m.filter(x => !HIDE.has(x.n)); const m = {}; s.m.forEach(x => m[x.n] = x); return Object.assign(s, {M:m}); });
const LABEL = {"PMax":"PMax (Senior + Generic)"};

function aggSec(sec, f, t){
  const i0 = dIdx[f], i1 = dIdx[t], A = {_days:i1-i0+1};
  SUMS.forEach(n => { const m = sec.M[n]; let s = 0, any = false; if (m) for (let i=i0;i<=i1;i++){ const v = m.d[i]; if (v!=null){ s += v; any = true; } } A[n] = m ? (any ? s : 0) : null; });
  return A;
}
function val(sec, A, n){
  const md = meta(n), m = sec.M[n];
  if (md.k==="sum") return A[n];
  if (md.k==="r") return (A[md.a]==null || !A[md.b]) ? null : A[md.a]/A[md.b]*(md.x||1);
  if (!m) return null;
  const i0 = dIdx[S.cur.f], i1 = dIdx[S.cur.t];
  return null;
}
/* weighted / average metrics need explicit range */
function valR(sec, f, t, n){
  const md = meta(n);
  if (md.k==="sum" || md.k==="r"){ const A = aggSec(sec,f,t); if (md.k==="sum") return A[n]; return (A[md.a]==null || !A[md.b]) ? null : A[md.a]/A[md.b]*(md.x||1); }
  const m = sec.M[n]; if (!m) return null;
  const w = md.k==="w" ? sec.M[md.w] : null; let s = 0, ws = 0;
  for (let i=dIdx[f]; i<=dIdx[t]; i++){ const v = m.d[i]; if (v==null) continue; const wt = w ? (w.d[i]||0) : 1; if (md.k==="w" && !wt) continue; s += v*wt; ws += wt; }
  return ws ? s/ws : null;
}
/* target for a range: sum metrics prorated by day from monthly targets; others use the month target of the range end */
function tgtR(sec, f, t, n){
  const m = sec.M[n]; if (!m) return null; const md = meta(n);
  const mStart = iso(new Date(pd(t).getFullYear(), pd(t).getMonth(), 1)), pc = m.p[monthName(t)];
  if (md.k==="sum" && f===mStart && t===LAST && pc && pc[1]) return pc[1];
  /* daily targets from BOFU-Targets: sum them over the range; rates use the summed targets (e.g. CPO = target cost / target orders) */
  const sumTd = x => { if (!x || !x.td) return null; let s = 0; for (let i=dIdx[f]; i<=dIdx[t]; i++) s += x.td[i]||0; return s; };
  if (md.k==="sum"){ const s = sumTd(m); return s ? s : null; }
  if (md.k==="r"){ const a = sumTd(sec.M[md.a]), b = sumTd(sec.M[md.b]); if (a!=null && b) return a/b*(md.x||1); }
  const v = m.t[monthName(t)]; return v==null ? null : v;
}

/* ---------- state ---------- */
const S = {cf:null, ct:LAST, mode:"month", pf:null, pt:null, view:"summary", pop:false, edit:false, bm:null, cmpOn:true};
S.cf = iso(new Date(pd(LAST).getFullYear(), pd(LAST).getMonth(), 1));
const addDays = (s,n) => { const d = pd(s); d.setDate(d.getDate()+n); return iso(d); };
const clamp = s => s<FIRST ? FIRST : s>LAST ? LAST : s;
function shiftMonth(s){ const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth()-1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth()+1, 0).getDate())); return iso(d); }
function compareFor(cf,ct,mode){ let pf, pt; if (mode==="prev"){ const n = dIdx[ct]-dIdx[cf]+1; pt = addDays(cf,-1); pf = addDays(cf,-n); } else { pf = shiftMonth(cf); pt = shiftMonth(ct); } pf = clamp(pf); pt = clamp(pt); if (pt<pf) pt = pf; return [pf,pt]; }
/* comparison can be switched off; then the comparison range mirrors the selected range */
function resolve(){ if (!S.cmpOn){ S.pf = S.cf; S.pt = S.ct; return; } if (S.mode!=="custom") [S.pf,S.pt] = compareFor(S.cf,S.ct,S.mode); }
let modeTxt = () => ({prev: S.cf===S.ct ? "Previous day" : "Previous period", month:"Same period, last month", custom:"Custom comparison"})[S.mode];
S.cur = {f:S.cf, t:S.ct};
const sec = () => SECS.find(s => s.key===S.view) || SECS[0];

/* ---------- notes ---------- */
/* Notes are shared: the hub loads them from the server (window.__NOTES) and saves each changed note with POST /api/notes */
let MEM = JSON.parse(JSON.stringify((window.parent && window.parent.__NOTES) || window.__NOTES || {}));
function notesAll(){ return JSON.parse(JSON.stringify(MEM)); }
function notesSave(o){
  const host = window.__saveNote ? window : null;   /* the hub (same page) saves notes */
  const prev = MEM; MEM = o;
  if (!host) return;
  new Set([...Object.keys(prev), ...Object.keys(o)]).forEach(k => {
    if (JSON.stringify(prev[k] || null) === JSON.stringify(o[k] || null)) return;
    host.__saveNote(k, o[k] || null).catch(e => alert("Could not save the note: " + e.message));
  });
}
const scen = () => S.cmpOn ? `${S.cf}_${S.ct}|${S.pf}_${S.pt}` : `${S.cf}_${S.ct}`;
/* notes saved earlier also carried a comparison range; fall back to the latest of those for the same dates */
const noteOf = k => { const all = notesAll(), hit = all[scen()+"|"+k]; if (hit || S.cmpOn) return hit; const pre = scen()+"|", suf = "|"+k; let best = null; for (const key in all) if (key.startsWith(pre) && key.endsWith(suf) && key.split("|").length===3 && (!best || all[key].at > best.at)) best = all[key]; return best; };
const stamp = t => new Date(t).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});


/* ---------- helpers ---------- */
function cls(d,dir){ if (d==null||!isFinite(d)||Math.abs(d)<0.00005||!dir) return "neu"; return d*dir>0 ? "pos" : "neg"; }
const chipD = (d,dir) => `<span class="chip ${cls(d,dir)}">${pct(d)}</span>`;
function activeSecs(){ return SECS.filter(s => { const c = s.M["Cost"], o = s.M["Impressions"]; for (let i=dIdx[S.pf<S.cf?S.pf:S.cf]; i<=dIdx[S.ct]; i++){ if ((c&&c.d[i])||(o&&o.d[i])) return true; } return false; }); }
const mKey = s => s.slice(0,7);
const mLabel = k => { const [y,m] = k.split("-").map(Number); return MON[m-1]+" "+y; };
const mFull = k => MONF[+k.slice(5,7)-1]+" "+k.slice(0,4);
const mFirst = k => k+"-01";
const mLast = k => { const [y,m] = k.split("-").map(Number); const e = iso(new Date(y, m, 0)); return e > LAST ? LAST : e; };
const MONTHS = (() => { const a = []; D.dates.forEach(s => { const k = mKey(s); if (!a.includes(k)) a.push(k); }); return a.reverse(); })();
const partial = k => mLast(k) === LAST && iso(new Date(+k.slice(0,4), +k.slice(5,7), 0)) !== LAST;
const secActiveIn = (s, f, t) => { const c = s.M["Cost"], o = s.M["Impressions"]; for (let i=dIdx[f]; i<=dIdx[t]; i++) if ((c&&c.d[i])||(o&&o.d[i])) return true; return false; };

/* month to date for a metric: the tracker's own MTD columns where it has them, otherwise from the daily rows and monthly target */
function mtd(s, n, k){
  const m = s.M[n]; if (!m) return null; const mon = mFull(k), p = m.p[mon], md = meta(n);
  if (p && p[1]) return {t:p[1], a:p[2], tgt:p[0]};
  const f = mFirst(k), l = mLast(k); if (f > LAST) return null;
  const a = valR(s, f, l, n), mt = m.t[mon];
  const t = mt==null ? null : (md.k==="sum" ? mt*(dIdx[l]-dIdx[f]+1)/daysIn(f) : mt);
  return {t, a, tgt:mt};
}

/* row groups (funnel order) */
const GROUPS3 = [
  ["Ad behaviour",["Impressions","Impr Share","Top Impr Share","CPM","Clicks","CTR","CPC","Cost","Views","Completed Views","View Completion Rate"]],
  ["On-site behaviour",["Sessions","Engaged Sessions","Session Rate","Bounce Rate","View Item List","Session to View Item List","Add To Cart","View Item to ATC"]],
  ["Purchase behaviour",["Orders","ATC to Orders","Conv Rate (Orders/clicks)","CPO","Conv. rate (Orders/sessions)","SG Growth Orders","SG Growth CPO","Activations","Activation Rate","CPGA","Conv. rate (Growth Orders/sessions)"]]
];
const PACE_SKIP = new Set(["Conv. rate (Orders/sessions)"]);
const FORMULA = {"CTR":"Clicks / Impressions","CPC":"Cost / Clicks","CPO":"Cost / Orders","Conv Rate (Orders/clicks)":"Orders / Clicks","Session Rate":"Sessions / Clicks","SG Growth CPO":"Cost / SG Growth Orders","CPGA":"Cost / Activations","Activation Rate":"Activations / SG Growth Orders"};
const SHORT = {"Conv Rate (Orders/clicks)":"Conv Rate","SG Growth Orders":"SG Growth Orders","SG Growth CPO":"SG Growth CPO"};

/* ---------- card ordering (customise / lock) ---------- */
const OK = "circles_"+STORE+"_order_v1";
function orderAll(){ try { return JSON.parse(localStorage.getItem(OK) || "{}"); } catch(e){ return S._ord || {}; } }
function orderSave(o){ S._ord = o; try { localStorage.setItem(OK, JSON.stringify(o)); } catch(e){} }
const grip = () => `<span class="grip" title="Drag to move"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="6" r="1.8"/><circle cx="16" cy="6" r="1.8"/><circle cx="8" cy="12" r="1.8"/><circle cx="16" cy="12" r="1.8"/><circle cx="8" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/></svg></span>`;
function applyOrder(){
  const o = orderAll();
  document.querySelectorAll("[data-dz]").forEach(z => { const ids = o[z.dataset.dz]; if (!ids) return; ids.forEach(id => { const el = z.querySelector(`:scope > [data-w="${CSS.escape(id)}"]`); if (el) z.appendChild(el); }); });
  document.querySelectorAll("[data-dz] > .w").forEach(el => el.draggable = S.edit);
}
function captureOrder(){ const o = orderAll(); document.querySelectorAll("[data-dz]").forEach(z => o[z.dataset.dz] = [...z.querySelectorAll(":scope > .w")].map(el => el.dataset.w)); orderSave(o); }
let dragEl = null;
document.addEventListener("dragstart", e => { const w = e.target.closest?.("[data-dz] > .w"); if (!S.edit || !w) return; dragEl = w; w.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", w.dataset.w); } catch(err){} });
document.addEventListener("dragend", () => { if (dragEl) dragEl.classList.remove("dragging"); dragEl = null; });
document.addEventListener("dragover", e => {
  if (!dragEl) return; const z = dragEl.parentElement; const over = e.target.closest?.("[data-dz] > .w");
  if (!over || over===dragEl || over.parentElement!==z){ if (e.target.closest?.("[data-dz]")===z) e.preventDefault(); return; }
  e.preventDefault();
  const r = over.getBoundingClientRect(), grid = getComputedStyle(z).display==="grid";
  const after = grid ? (e.clientY > r.bottom - 4 || (e.clientY >= r.top && e.clientX > r.left + r.width/2)) : (e.clientY > r.top + r.height/2);
  const first = [...z.children].map(c => [c, c.getBoundingClientRect()]);
  z.insertBefore(dragEl, after ? over.nextSibling : over);
  first.forEach(([c,b]) => { const a = c.getBoundingClientRect(), dx = b.left-a.left, dy = b.top-a.top; if (dx||dy) c.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:"none"}],{duration:220,easing:"cubic-bezier(.22,.8,.26,1)"}); });
});
document.addEventListener("drop", e => { if (dragEl) e.preventDefault(); });

/* ---------- components ---------- */
const ICAL = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
const ICHEV = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`;
const PRESETS = [
  ["Latest day", () => [LAST, LAST]],
  ["Last 7 days", () => [addDays(LAST,-6), LAST]],
  ["Last 14 days", () => [addDays(LAST,-13), LAST]],
  ["Last 30 days", () => [addDays(LAST,-29), LAST]],
  ["Month to date", () => [mFirst(mKey(LAST)), LAST]]
];
function datePop(){
  const curM = (S.cf === mFirst(mKey(S.cf)) && S.ct === mLast(mKey(S.cf))) ? mKey(S.cf) : "";
  return `<div class="dp"><button class="dp-btn" data-act="pop">${ICAL}<div><div class="a">${S.cf===S.ct ? fdy(S.cf) : fdy(S.cf)+" – "+fdy(S.ct)}</div><div class="b">${S.cmpOn ? `vs ${S.pf===S.pt ? fdy(S.pf) : fdy(S.pf)+" – "+fdy(S.pt)} · ${modeTxt()}` : (S.cf===S.ct ? "1 day" : (dIdx[S.ct]-dIdx[S.cf]+1)+" days")+" · No comparison"}</div></div>${ICHEV}</button>
  <div class="card pop ${S.pop?"open":""}" id="pop"><div class="pre">${PRESETS.map((p,i) => { const [a,b] = p[1](); return `<button data-preset="${i}" class="${a===S.cf&&b===S.ct?"on":""}">${p[0]}</button>`; }).join("")}
    <div class="lbl" style="padding:14px 10px 6px">Whole month</div>
    <div class="mlist">${MONTHS.map(k => `<button data-month="${k}" class="${k===curM?"on":""}">${mLabel(k)}${partial(k)?` <span>MTD</span>`:""}</button>`).join("")}</div></div>
  <div class="body"><div class="lbl">Date range</div>
    <div class="rowi"><input type="date" class="inp" id="pCf" value="${S.cf}" min="${FIRST}" max="${LAST}"><span style="color:var(--mut)">to</span><input type="date" class="inp" id="pCt" value="${S.ct}" min="${FIRST}" max="${LAST}"></div>
    <div class="cmph"><span class="lbl">Compare to</span><label class="sw" title="Turn comparison on or off"><input type="checkbox" id="pCmp" ${S.cmpOn?"checked":""}><span class="tr"></span><span class="tx">${S.cmpOn?"On":"Off"}</span></label></div>
    <div id="cmpBox" class="${S.cmpOn?"":"off"}">
    <div class="radio" id="pMode">${[["prev","Previous period (previous day for a single day)"],["month","Same period, last month"],["custom","Custom"]].map(([v,l])=>`<label class="${S.mode===v?"on":""}"><input type="radio" name="pm" value="${v}" ${S.mode===v?"checked":""}> ${l}</label>`).join("")}</div>
    <div class="rowi"><input type="date" class="inp" id="pPf" value="${S.pf}" min="${FIRST}" max="${LAST}" ${S.mode!=="custom"?"disabled":""}><span style="color:var(--mut)">to</span><input type="date" class="inp" id="pPt" value="${S.pt}" min="${FIRST}" max="${LAST}" ${S.mode!=="custom"?"disabled":""}></div>
    </div>
    <div class="ft"><button class="btn" data-act="popcancel">Cancel</button><button class="btn pri" data-act="popapply">Apply</button></div></div></div></div>`;
}

function kpiCard(s, n, calc){
  const md = meta(n), v = valR(s,S.cf,S.ct,n), p = valR(s,S.pf,S.pt,n), tg = tgtR(s,S.cf,S.ct,n);
  let foot = "";
  if (tg!=null && md.k==="sum"){ const r = v/tg; foot = `<div class="bar"><i class="${r>=1?"over":r<0.9?"low":""}" style="width:${Math.min(100,(r||0)*100).toFixed(1)}%"></i></div><div class="tg"><span>${isFinite(r)?(r*100).toFixed(0):"–"}% of target</span><span>Target <b>${md.fmt(tg)}</b></span></div>`; }
  else if (tg!=null){ const dt = chg(v,tg); foot = `<div class="tg"><span>Target <b>${md.fmt(tg)}</b></span><span class="d ${cls(dt,md.dir)}">${pct(dt)} vs target</span></div>`; }
  else foot = `<div class="tg"><span>&nbsp;</span></div>`;
  return `<div class="card kpi w ${calc?"calc":""}" data-w="${esc(n)}">${grip()}<div class="t"><span>${SHORT[n]||n}</span>${S.cmpOn ? chipD(chg(v,p),md.dir) : ""}</div>${calc&&FORMULA[n]?`<div class="fx">${FORMULA[n]}</div>`:""}<div class="v num">${md.fmt(v)}</div>${S.cmpOn ? `<div class="c num">${rng(S.pf,S.pt)}: ${md.fmt(p)}</div>` : ""}${foot}</div>`;
}
/* KPI chooser (BOFU summary): up to 10 at a time, kept in this browser */
const KMAX = 10, KSK = "circles_"+STORE+"_kpis_v1";
const KDEF = ["Impressions","Clicks","Cost","Orders","SG Growth Orders","CTR","CPC","Conv Rate (Orders/clicks)","CPO","CPGA"];
const isCalc = n => { const k = meta(n).k; return k==="r" || k==="w"; };
function kpiSel(){ try { const v = JSON.parse(localStorage.getItem(KSK)||"null"); if (Array.isArray(v) && v.length) return v.slice(0,KMAX); } catch(e){} return S._ksel || KDEF; }
function kpiSelSave(v){ S._ksel = v; try { localStorage.setItem(KSK, JSON.stringify(v)); } catch(e){} }
function kpiPicker(s){
  const avail = GROUPS3.flatMap(([g,ns]) => ns).filter(n => s.M[n]);
  const sel = S.kdraft || kpiSel(), full = sel.length >= KMAX;
  const item = n => { const on = sel.includes(n); return `<label class="kpk ${on?"on":""} ${!on&&full?"dis":""}"><input type="checkbox" data-kpk="${esc(n)}" ${on?"checked":""} ${!on&&full?"disabled":""}><span>${n}</span>${FORMULA[n]?`<small>${FORMULA[n]}</small>`:""}</label>`; };
  return `<div class="kpp"><button class="btn" data-act="kpop"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>Choose KPIs <span class="kcnt">${kpiSel().length}/${KMAX}</span></button>
    <div class="card kpop ${S.kpop?"open":""}">
      <div class="kph"><b>Choose up to ${KMAX} KPIs</b><span class="kcnt ${full?"full":""}">${sel.length} of ${KMAX} selected</span></div>
      <div class="kpg"><div><div class="lbl">Reported</div>${avail.filter(n => !isCalc(n)).map(item).join("")}</div><div><div class="lbl">Calculated</div>${avail.filter(isCalc).map(item).join("")}</div></div>
      <div class="ft"><button class="btn sm" data-act="kdef">Default set</button><span style="flex:1"></span><button class="btn sm" data-act="kcancel">Cancel</button><button class="btn pri sm" data-act="kapply" ${sel.length?"":"disabled"}>Apply</button></div>
    </div></div>`;
}
function kpiBlocks(s){
  let base, calc;
  if (s.key==="summary"){ const sel = kpiSel().filter(n => s.M[n]); base = sel.filter(n => !isCalc(n)); calc = sel.filter(isCalc); }
  else { base = ["Impressions","Clicks","Cost","Sessions","Orders"].filter(n => s.M[n]); calc = ["CTR","CPC","Session Rate","Conv Rate (Orders/clicks)","CPO"].filter(n => s.M[n]); }
  const z = s.key==="summary" ? "s" : "c";
  return [
    base.length ? `<div class="w" data-w="kbase"><div class="kpis kb" style="--n:${Math.min(base.length,6)}" data-dz="kb-${z}">${base.map(n => kpiCard(s,n,false)).join("")}</div></div>` : "",
    calc.length ? `<div class="w" data-w="kcalc"><div class="kcwrap">${grip()}<div class="kpis kc" style="--n:${Math.min(calc.length,6)}" data-dz="kc-${z}">${calc.map(n => kpiCard(s,n,true)).join("")}</div></div></div>` : ""
  ];
}

function paceCard(s){
  const k = mKey(S.ct), mon = mFull(k), cur = k === mKey(LAST);
  const nc = cur ? 8 : 6;
  let body = "";
  GROUPS3.forEach(([g,ns]) => {
    const rows = ns.filter(n => s.M[n] && !PACE_SKIP.has(n)).filter(n => { const p = s.M[n].p[mon]; return p && !p.every(v => v==null || v===0); });
    if (!rows.length) return;
    body += `<tr class="grp"><td colspan="${nc}">${g}</td></tr>`;
    rows.forEach(n => {
      const p = s.M[n].p[mon], md = meta(n);
      const r = (md.k==="sum" && p[1]) ? p[2]/p[1] : null, dd = p[5];
      /* the tracker already signs DRR Delta so that positive is favourable (CPO, CPC, CPGA are inverted there) */
      const ddc = dd==null || !md.dir ? "" : (dd>0 ? "cpos" : dd<0 ? "cneg" : "");
      const mcols = cur ? [0,1,2] : [0,2];
      body += `<tr><td>${n}</td>${mcols.map((j,x) => { const v = p[j]; return `<td class="ga ${x===0?"gs":""}">${v==null||(j===1&&!v)?"–":md.fmt(v)}</td>`; }).join("")}${p.slice(3,5).map((v,j) => `<td class="gb ${j===0?"gs":""}">${v==null?"–":md.fmt(v)}</td>`).join("")}<td class="gb ${ddc}">${dd==null?"–":pct(dd,2)}</td>${cur ? `<td class="gb prog">${r!=null?`<span class="bar"><i class="${r>=1?"over":r<0.9?"low":""}" style="width:${Math.min(100,r*100)}%"></i></span><span class="num" style="font-size:12px;color:var(--mut)">${(r*100).toFixed(0)}%</span>`:""}</td>` : ""}</tr>`;
    });
  });
  const head = cur
    ? `<tr class="gh"><th></th><th class="ga gs" colspan="3">Month to date</th><th class="gb gs" colspan="4">Daily run rate</th></tr>
       <tr><th>Metric</th><th class="ga gs">Target</th><th class="ga">MTD Target</th><th class="ga">MTD Achieved</th><th class="gb gs">Target DRR</th><th class="gb">Achieved DRR</th><th class="gb">DRR Delta</th><th class="gb" style="text-align:left">MTD progress</th></tr>`
    : `<tr class="gh"><th></th><th class="ga gs" colspan="2">Month</th><th class="gb gs" colspan="3">Daily run rate</th></tr>
       <tr><th>Metric</th><th class="ga gs">Target</th><th class="ga">Achieved</th><th class="gb gs">Target DRR</th><th class="gb">Achieved DRR</th><th class="gb">DRR Delta</th></tr>`;
  return `<div class="card w" data-w="pace">${grip()}<div class="card-h"><h3>${mon} pacing</h3><span class="sub">Actuals: Combined BOFU-TOFU · SG Growth Orders: Daily-SG-Growth · Activations: Monthly-Activations · Targets: BOFU-Targets · ${cur ? "MTD through "+fd(mLast(k)) : "full month"}</span></div>
    <div class="tw"><table class="num pace gtab"><thead>${head}</thead>
      <tbody>${body || `<tr><td colspan="${nc}" style="color:var(--mut)">The tracker has no pacing columns for ${mon}.</td></tr>`}</tbody></table></div></div>`;
}

function heatColor(t, dir){
  if (t==null) return "";
  if (!dir){ const a = 0.05 + 0.25*Math.abs(t); return `background:rgba(31,184,237,${a.toFixed(3)})`; }
  const g = t*dir, a = (0.06 + 0.36*Math.abs(g)).toFixed(3);
  return g>=0 ? `background:rgba(13,138,90,${a})` : `background:rgba(208,52,44,${a})`;
}
function normFn(vals){
  const nums = vals.filter(v => v!=null && isFinite(v)).slice().sort((a,b)=>a-b);
  const mid = nums.length ? nums[Math.floor(nums.length/2)] : 0, lo = nums[0], hi = nums[nums.length-1];
  return v => { if (v==null || nums.length<2 || hi===lo) return null; return v>=mid ? (hi===mid?0:(v-mid)/(hi-mid)) : (mid===lo?0:-(mid-v)/(mid-lo)); };
}
const YEARS = [...new Set(MONTHS.map(m => m.slice(0,4)))];
const yearSel = (key, y) => `<div class="seg2">${YEARS.map(v => `<button data-year="${key}:${v}" class="${v===y?"on":""}">${v}</button>`).join("")}</div>`;
function dailyDays(){
  const out = [];
  if (!S.bm || !S.bm.length){ for (let i=dIdx[S.ct]; i>=dIdx[S.cf]; i--) out.push(i); return out; }
  S.bm.slice().sort().reverse().forEach(k => { for (let i=dIdx[mLast(k)]; i>=dIdx[mFirst(k)]; i--) out.push(i); });
  return out;
}
function dailyTable(s){
  const days = dailyDays();
  const k = mKey(D.dates[days[0]]), mon = mFull(k);
  const by = S.by || mKey(S.ct).slice(0,4);
  const chips = `<div class="mchips"><button data-bm="" class="${!S.bm||!S.bm.length?"on":""}">Selected dates</button></div><span class="fsep"></span><span class="lbl">Year</span>${yearSel("by", by)}<span class="lbl">Months</span><div class="mchips">${MONTHS.filter(m => m.startsWith(by) && secActiveIn(s, mFirst(m), mLast(m))).map(m => `<button data-bm="${m}" class="${S.bm&&S.bm.includes(m)?"on":""}">${MON[+m.slice(5,7)-1]}</button>`).join("")}</div>`;
  let h1 = "";
  let h2 = `<tr><th>Metric</th>${days.map((i,j) => { const d = pd(D.dates[i]); return `<th class="day ${j===0?"gs":""} ${d.getDay()===0||d.getDay()===6?"wk":""} ${d.getDate()===1&&j<days.length-1?"mb":""}">${d.getMonth()+1}/${d.getDate()}<small>${WD[d.getDay()]}</small></th>`; }).join("")}</tr>`;
  let b = "";
  GROUPS3.forEach(([g,ns]) => {
    const list = ns.filter(n => s.M[n]); if (!list.length) return;
    b += `<tr class="grp"><td colspan="${1+days.length}">${g}</td></tr>`;
    list.forEach(n => {
      const m = s.M[n], md = meta(n), vals = days.map(i => m.d[i]), nf = normFn(vals), mt = mtd(s,n,k);
      const dl = mt && mt.t ? chg(mt.a, mt.t) : null;
      b += `<tr><td>${n}</td>${vals.map((v,j) => `<td class="day ${j===0?"gs":""}" style="${heatColor(nf(v), md.dir)}">${md.fmt(v)}</td>`).join("")}</tr>`;
    });
  });
  return `<div class="card w" data-w="daily">${grip()}<div class="card-h"><h3>Daily breakdown</h3><span class="sub">${days.length} days · colour shows each day against the middle of the shown days (green favourable, red unfavourable, blue for cost)</span></div><div class="fbar">${chips}</div>
    <div class="tw"><table class="num hm gtab"><thead>${h1}${h2}</thead><tbody>${b}</tbody></table></div></div>`;
}
function monthlyTable(s){
  const my = S.my || mKey(LAST).slice(0,4);
  const ms = MONTHS.filter(m => m.startsWith(my) && secActiveIn(s, mFirst(m), mLast(m)));
  let h = `<tr><th>Metric</th>${ms.map((m,j) => `<th class="day ${j===0?"gs":""}">${mLabel(m)}${partial(m)?`<small>MTD · ${fd(LAST)}</small>`:"<small>&nbsp;</small>"}</th>`).join("")}</tr>`;
  let b = "";
  GROUPS3.forEach(([g,ns]) => {
    const list = ns.filter(n => s.M[n]); if (!list.length) return;
    b += `<tr class="grp"><td colspan="${1+ms.length}">${g}</td></tr>`;
    list.forEach(n => {
      const md = meta(n), vals = ms.map(m => valR(s, mFirst(m), mLast(m), n)), nf = normFn(vals.filter((v,j) => !partial(ms[j])));
      b += `<tr><td>${n}</td>${vals.map((v,j) => { const t = s.M[n].t[mFull(ms[j])]; const tip = t!=null ? `${mLabel(ms[j])} target: <b>${md.fmt(t)}</b>${md.k==="sum"&&partial(ms[j])?" (full month)":""}` : ""; return `<td class="day ${j===0?"gs":""}" style="${partial(ms[j]) ? "" : heatColor(nf(v), md.dir)}" ${tip?`data-tip="${esc(tip)}"`:""}>${md.fmt(v)}</td>`; }).join("")}</tr>`;
    });
  });
  return `<div class="card w" data-w="monthly">${grip()}<div class="card-h"><h3>Monthly breakdown</h3><span class="sub">Latest month first · recalculated from the daily rows · the month in progress is not coloured · hover a value for that month's target</span></div>
    <div class="fbar"><span class="lbl">Year</span>${yearSel("my", my)}</div>
    ${ms.length ? `<div class="tw"><table class="num hm"><thead>${h}</thead><tbody>${b}</tbody></table></div>` : `<div class="pad" style="color:var(--mut)">No data for ${my}.</div>`}</div>`;
}

/* ---------- campaign table (Combined BOFU-TOFU tab) ---------- */
function campTable(s){
  if (!CAMPS || !CAMPS.rows.length) return "";
  const i0 = dIdx[S.cf], i1 = dIdx[S.ct], agg = new Map();
  const want = s.key==="summary" ? (r => r[3]===1) : (r => CAMPS.cats[r[1]]===s.name);
  for (const r of CAMPS.rows){ if (r[0]<i0 || r[0]>i1 || !want(r)) continue; let a = agg.get(r[2]); if (!a) agg.set(r[2], a = {k:r[2], cat:r[1], c:0, i:0, cl:0, s:0, o:0, im:0, el:0}); a.c += r[4]; a.i += r[5]; a.cl += r[6]; a.s += r[7]; a.o += r[8]; a.im += r[9]; a.el += r[10]; }
  let list = [...agg.values()].filter(a => a.c || a.i).sort((a,b) => b.c - a.c);
  if (!list.length) return "";
  const q = (S.cq||"").toLowerCase(); if (q) list = list.filter(a => CAMPS.camps[a.k].toLowerCase().includes(q));
  const view = S.callAll ? list : list.slice(0,15);
  const d = (a,b,x=1) => b ? a/b*x : null;
  const rows = view.map((a,j) => `<tr><td class="cn" title="${esc(CAMPS.camps[a.k])}"><span class="ix">${j+1}</span>${esc(CAMPS.camps[a.k])}</td>${s.key==="summary"?`<td class="l">${esc(CAMPS.cats[a.cat])}</td>`:""}<td>${fC(2)(a.c)}</td><td>${fN(a.i)}</td><td>${fN(a.cl)}</td><td>${fP(2)(d(a.cl,a.i))}</td><td>${fC(2)(d(a.c,a.cl))}</td><td>${fN(a.s)}</td><td>${fN(a.o)}</td><td>${fC(2)(d(a.c,a.o))}</td><td>${a.el?fP(1)(a.im/a.el):"–"}</td></tr>`).join("");
  return `<div class="card w" data-w="camps">${grip()}<div class="card-h"><h3>Campaigns</h3><span class="sub">${rng(S.cf,S.ct)} · from the Combined BOFU-TOFU tab · ranked by cost</span>
    <div class="r"><input class="inp" id="cQ" placeholder="Search campaign" value="${esc(S.cq||"")}" style="width:220px;height:30px"></div></div>
    <div class="tw"><table class="num ctab"><thead><tr><th>Campaign</th>${s.key==="summary"?`<th class="l">Category</th>`:""}<th>Cost</th><th>Impressions</th><th>Clicks</th><th>CTR</th><th>CPC</th><th>Sessions</th><th>GA4 Orders</th><th>CPO</th><th>Impr Share</th></tr></thead><tbody>${rows || `<tr><td colspan="11" style="color:var(--mut)">No campaigns match.</td></tr>`}</tbody></table></div>
    <div class="note-s" style="display:flex;align-items:center">${view.length} of ${list.length} campaigns${list.length>15?`<button class="btn sm" data-act="callall" style="margin-left:auto">${S.callAll?"Show top 15":"Show all campaigns"}</button>`:""}</div></div>`;
}
document.addEventListener("input", e => { if (e.target.id==="cQ"){ S.cq = e.target.value; const pos = e.target.selectionStart; render(true); const el = document.getElementById("cQ"); if (el){ el.focus(); el.setSelectionRange(pos,pos); } } });
document.addEventListener("click", e => { if (e.target.closest('[data-act="callall"]')){ S.callAll = !S.callAll; render(true); } });

/* ---------- layout ---------- */
function render(keep){
  const y = window.scrollY;
  const s = sec(); const act = activeSecs();
  if (!act.includes(s)) S.view = "summary";
  const CL = rng(S.cf,S.ct), PL = rng(S.pf,S.pt);
  const nav = `<div class="nav"><div class="grp">Reports</div>
    <button data-view="summary" class="${S.view==="summary"?"on":""}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>BOFU summary</button>
    <div class="grp">Campaigns</div>
    ${SECS.filter(x => x.key!=="summary").map(x => { const on = act.includes(x); return `<button data-view="${x.key}" class="${S.view===x.key?"on":""} ${on?"":"off"}" ${on?"":"disabled title=\"No activity in the selected dates\""}>${x.name}${noteOf(x.key)?`<span class="nd chip pri" style="height:18px;padding:0 6px;font-size:10px">Note</span>`:""}</button>`; }).join("")}
  </div>`;
  const zk = s.key==="summary" ? "pg-s" : "pg-c";
  const [kb, kc] = kpiBlocks(s);
  const body = `
    <div class="phead"><h2>${LABEL[s.name]||s.name}</h2><span class="chip pri">${S.cmpOn ? CL+" vs "+PL : CL}</span>${s.key==="summary"?`<span>${kpiPicker(s)}</span>`:""}<span class="exp" style="margin-left:auto;display:inline-flex;gap:8px;align-items:center"><span style="color:var(--mut);font-size:12px">Export as</span><button class="btn" data-act="xpdf">PDF</button><button class="btn" data-act="xxlsx">Excel</button><button class="btn" data-act="xcsv">CSV</button><button class="btn" data-act="xhtml">HTML</button></span></div>
    <div class="stack" data-dz="${zk}">
      ${kb}${kc}
      ${paceCard(s)}
      ${VIEWCFG.monthlyFirst ? monthlyTable(s) : dailyTable(s)}
      ${campTable(s)}
      <div class="card w" data-w="notes">${grip()}<div class="card-h"><h3>Commentary</h3><span class="sub">Saved for ${S.cmpOn ? CL+" vs "+PL : CL}</span></div><div class="pad">${notesBox(s.key,"row")}</div></div>
    </div>`;
  const edit = S.edit ? `<span class="edit-hint">Drag cards to rearrange</span><button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="lock">Lock layout</button>`
    : `<button class="btn" data-act="edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0"/></svg>Customise layout</button>`;
  $("#app").innerHTML = `<div class="A ${S.edit?"editing":""}">
    <aside class="side"><div class="brand"><div class="logo"><img src="${LOGO_SRC}" alt="Circles.Life"></div></div>${nav}</aside>
    <main class="main"><div class="top" id="topA"><div><h1>${VIEWCFG.title || "Daily Performance Tracker"}</h1><div class="crumb">Circles.Life · BOFU · Data through ${fdy(LAST)}</div></div><div class="r">${edit}${datePop()}</div></div>
    <div class="content">${body}</div></main></div>`;
  applyOrder();
  if (keep) window.scrollTo(0,y);
}
function setCur(f,t){ S.cf = clamp(f); S.ct = clamp(t); if (S.ct<S.cf) [S.cf,S.ct] = [S.ct,S.cf]; S.bm = null; resolve(); }
function popSync(){ const m = document.querySelector('#pMode input:checked').value; document.querySelectorAll("#pMode label").forEach(l => l.classList.toggle("on", l.querySelector("input").checked)); const off = m!=="custom"; $("#pPf").disabled = off; $("#pPt").disabled = off; if (off && $("#pCf").value && $("#pCt").value){ const [f,t] = compareFor($("#pCf").value,$("#pCt").value,m); $("#pPf").value = f; $("#pPt").value = t; } }

document.addEventListener("click", e => {
  const t = e.target.closest("[data-act],[data-view],[data-preset],[data-month],[data-bm],[data-year]");
  if (!t){ if (S.pop && !e.target.closest(".dp")){ S.pop = false; $("#pop")?.classList.remove("open"); } if (S.kpop && !e.target.closest(".kpp")){ S.kpop = false; S.kdraft = null; $(".kpop")?.classList.remove("open"); } return; }
  const a = t.dataset;
  if (a.year){ const [k,y] = a.year.split(":"); S[k] = y; if (k==="by" && S.bm) S.bm = S.bm.filter(m => m.startsWith(y)), S.bm = S.bm.length ? S.bm : null; render(true); return; }
  if (a.view){ if (S.edit) captureOrder(); S.view = a.view; S.bm = null; render(); window.scrollTo({top:0,behavior:"smooth"}); return; }
  if (a.bm!==undefined){ if (!a.bm) S.bm = null; else { S.bm = S.bm || []; S.bm = S.bm.includes(a.bm) ? S.bm.filter(x => x!==a.bm) : [...S.bm, a.bm]; if (!S.bm.length) S.bm = null; } render(true); return; }
  if (a.preset!==undefined || a.month){
    const [f,tt] = a.month ? [mFirst(a.month), mLast(a.month)] : PRESETS[+a.preset][1]();
    $("#pCf").value = f; $("#pCt").value = tt;
    if (+a.preset===0){ const r = document.querySelector('#pMode input[value="prev"]'); if (r) r.checked = true; }
    if (a.month){ const r = document.querySelector('#pMode input[value="month"]'); if (r) r.checked = true; }
    document.querySelectorAll(".pop .pre button").forEach(b => b.classList.toggle("on", b===t)); popSync(); return;
  }
  switch (a.act){
    case "pop": S.pop = !S.pop; $("#pop").classList.toggle("open", S.pop); return;
    case "popcancel": S.pop = false; render(true); return;
    case "popapply": { S.cmpOn = $("#pCmp").checked; S.mode = document.querySelector('#pMode input:checked').value; setCur($("#pCf").value, $("#pCt").value); if (S.cmpOn && S.mode==="custom"){ S.pf = clamp($("#pPf").value); S.pt = clamp($("#pPt").value); if (S.pt<S.pf) [S.pf,S.pt] = [S.pt,S.pf]; } S.pop = false; render(true); return; }
    case "edit": S.edit = true; render(true); return;
    case "lock": captureOrder(); S.edit = false; render(true); return;
    case "reset": orderSave({}); S.edit = false; render(true); return;
    case "xpdf": case "xxlsx": case "xcsv": case "xhtml": {
      /* the section on screen: its title, heading and tables */
      const main = $("#app .main"), kind = {xpdf: "pdf", xxlsx: "xlsx", xcsv: "csv", xhtml: "html"}[a.act];
      if (main && window.__exportSection) window.__exportSection(main, kind, $("#app .phead h2")?.textContent || "section");
      return;
    }
    case "kpop": S.kpop = !S.kpop; S.kdraft = S.kpop ? kpiSel().slice() : null; refreshKp(); return;
    case "kcancel": S.kpop = false; S.kdraft = null; refreshKp(); return;
    case "kdef": S.kdraft = KDEF.slice(); refreshKp(); return;
    case "kapply": if (!S.kdraft || !S.kdraft.length) return; kpiSelSave(S.kdraft.slice(0,KMAX)); S.kpop = false; S.kdraft = null; render(true); return;
    case "save": case "clear": {
      const box = t.closest(".notes"), k = scen()+"|"+box.dataset.note, st = box.querySelector(".st");
      if (a.act==="clear"){ box.querySelectorAll(".rt").forEach(x => x.innerHTML = ""); edRefresh(box); st.textContent = "Unsaved changes"; st.className = "st dirty"; return; }
      const all = notesAll(), wh = rtGet(box,"wh"), na = rtGet(box,"na");
      if (!wh.trim() && !na.trim()) delete all[k]; else all[k] = {wh, na, fmt:"html", at:Date.now()};
      notesSave(all); st.textContent = all[k] ? "Saved "+stamp(all[k].at) : "Not saved yet"; st.className = "st ok";
      box.querySelectorAll(".rt").forEach(x => { x.classList.remove("flash"); void x.offsetWidth; x.classList.add("flash"); });
      setTimeout(() => { if (!S.edit) render(true); }, 900); return;
    }
  }
});
function refreshKp(){ const p = $(".kpp"); if (!p) return; const tmp = document.createElement("div"); tmp.innerHTML = kpiPicker(sec()); p.replaceWith(tmp.firstElementChild); }
document.addEventListener("change", e => {
  if (e.target.dataset && e.target.dataset.kpk!==undefined){ const n = e.target.dataset.kpk; S.kdraft = S.kdraft || kpiSel().slice(); if (e.target.checked){ if (S.kdraft.length < KMAX && !S.kdraft.includes(n)) S.kdraft.push(n); } else S.kdraft = S.kdraft.filter(x => x!==n); refreshKp(); return; }
  const id = e.target.id;
  if (id==="pCmp"){ $("#cmpBox").classList.toggle("off", !e.target.checked); e.target.parentElement.querySelector(".tx").textContent = e.target.checked ? "On" : "Off"; return; }
  if (e.target.name==="pm" || id==="pCf" || id==="pCt"){ if (id) document.querySelectorAll(".pop .pre button").forEach(b => b.classList.remove("on")); popSync(); return; }
});
const tip = $("#tip");
document.addEventListener("mousemove", e => { const c = e.target.closest("[data-tip]"); if (!c){ tip.style.display = "none"; return; } tip.innerHTML = c.dataset.tip; tip.style.display = "block"; tip.style.left = (e.clientX+14)+"px"; tip.style.top = (e.clientY+14)+"px"; });
window.addEventListener("scroll", () => { const t = $("#topA"); if (t) t.classList.toggle("sc", window.scrollY>4); }, {passive:true});
document.addEventListener("keydown", e => { if (e.key==="Escape" && S.kpop){ S.kpop = false; S.kdraft = null; refreshKp(); } if (e.key==="Escape" && S.pop){ S.pop = false; $("#pop")?.classList.remove("open"); } });
/* =================== commentary editor (rich text) =================== */
const ED_ALLOWED = {B:1,STRONG:1,I:1,EM:1,U:1,S:1,STRIKE:1,H3:1,H4:1,P:1,BR:1,UL:1,OL:1,LI:1,A:1,DIV:1,BLOCKQUOTE:1};
function edSanitize(html){
  const doc = new DOMParser().parseFromString(`<div>${html||""}</div>`, "text/html");
  const walk = node => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1){ ch.remove(); return; }
      walk(ch);
      let tag = ch.tagName;
      if (tag === "H1" || tag === "H2") tag = "H3";
      if (tag === "H5" || tag === "H6") tag = "H4";
      if (!ED_ALLOWED[tag] && !["H3","H4"].includes(tag)){ ch.replaceWith(...ch.childNodes); return; }
      const keep = tag === "A" ? ch.getAttribute("href") : null;
      const el = tag === ch.tagName ? ch : (() => { const n = doc.createElement(tag); n.append(...ch.childNodes); ch.replaceWith(n); return n; })();
      [...el.attributes].forEach(a => el.removeAttribute(a.name));
      if (tag === "A" && keep && /^(https?:|mailto:)/i.test(keep)){ el.setAttribute("href", keep); el.setAttribute("target","_blank"); el.setAttribute("rel","noopener"); }
    });
  };
  const root = doc.body.firstChild; walk(root);
  root.querySelectorAll("p,h3,h4").forEach(p => { if (!p.textContent.trim() && !p.querySelector("br")) p.remove(); });
  return root.innerHTML.trim();
}
/* notes saved before the editor existed are plain text */
function edFromNote(n, f){
  const v = n[f]; if (!v) return "";
  if (n.fmt === "html") return edSanitize(v);
  return esc(v).replace(/\n/g, "<br>");
}
const edEmpty = el => !el.textContent.trim() && !el.querySelector("li,br + br");
function edWords(el){ const t = el.innerText.trim(); return t ? t.split(/\s+/).length : 0; }
const EDI = {
  bold:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z"/></svg>`,
  italic:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 5h8M6 19h8M14 5l-4 14"/></svg>`,
  underline:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4v7a5 5 0 0010 0V4M5 20h14"/></svg>`,
  strike:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16M16 6.5A4 3 0 008 7c0 4 8 3 8 7a4 3 0 01-8 .5"/></svg>`,
  ul:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2" fill="currentColor"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor"/><circle cx="4.5" cy="18" r="1.2" fill="currentColor"/></svg>`,
  ol:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 4.5h1.5V9M3.5 9h3M3.5 14.5c.5-.8 2.8-.8 2.8.6 0 1.2-2.8 2-2.8 3.4h3" stroke-width="1.5"/></svg>`,
  outdent:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 6h9M11 12h9M4 18h16M4 6h3M7 9l-3 3 3 3"/></svg>`,
  indent:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 6h9M11 12h9M4 18h16M4 9l3 3-3 3"/></svg>`,
  quote:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M8 12h12M8 18h12M4 11v8"/></svg>`,
  link:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>`,
  clear:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 5h12M12 5l-3 14M4 20L20 4"/></svg>`,
  undo:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/></svg>`,
  redo:`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3"/></svg>`
};
function edToolbar(){
  const b = (cmd, inner, title, cls="") => `<button type="button" class="eb ${cls}" data-cmd="${cmd}" title="${title}">${inner}</button>`;
  return `<div class="etb">
    ${b("h3",`<b>H1</b>`,"Heading","txt")}${b("h4",`<b>H2</b>`,"Subheading","txt")}${b("p",`<span>Aa</span>`,"Normal text","txt")}
    <span class="esep"></span>
    ${b("bold",EDI.bold,"Bold (Ctrl+B)")}${b("italic",EDI.italic,"Italic (Ctrl+I)")}${b("underline",EDI.underline,"Underline (Ctrl+U)")}${b("strikeThrough",EDI.strike,"Strikethrough")}
    <span class="esep"></span>
    ${b("insertUnorderedList",EDI.ul,"Bulleted list (type - then space)")}${b("insertOrderedList",EDI.ol,"Numbered list (type 1. then space)")}${b("outdent",EDI.outdent,"Decrease indent (Shift+Tab)")}${b("indent",EDI.indent,"Increase indent (Tab)")}${b("blockquote",EDI.quote,"Quote")}
    <span class="esep"></span>
    ${b("link",EDI.link,"Link (Ctrl+K)")}${b("removeFormat",EDI.clear,"Clear formatting")}
    <span class="esep"></span>
    ${b("undo",EDI.undo,"Undo (Ctrl+Z)")}${b("redo",EDI.redo,"Redo (Ctrl+Y)")}
  </div>`;
}
function edField(f, label, dotCls, html, ph){
  return `<div class="f"><label><i class="${dotCls}"></i>${label}</label>
    <div class="ed">${edToolbar()}<div class="rt" contenteditable="true" spellcheck="true" data-f="${f}" data-ph="${ph}">${html}</div>
    <div class="efoot"><span class="wc">0 words</span><span class="hint">Type <kbd>-</kbd> for bullets, <kbd>1.</kbd> for numbers, <kbd>#</kbd> for a heading</span></div></div></div>`;
}
function notesBox(key, cls="row"){
  const n = noteOf(key) || {};
  return `<div class="notes ${cls||"row"}" data-note="${esc(key)}">
    ${edField("wh","What Happened","",edFromNote(n,"wh"),"Add what happened in this period…")}
    ${edField("na","Next Actions","na",edFromNote(n,"na"),"Add next actions…")}
    <div class="act"><button class="btn pri sm" data-act="save">Save notes</button><button class="btn sm" data-act="clear">Clear</button><button class="btn sm" data-act="copynotes" title="Copy both boxes as formatted text">Copy</button><span class="st">${n.at ? "Saved "+stamp(n.at) : "Not saved yet"}</span></div>
  </div>`;
}
const rtGet = (box, f) => { const el = box.querySelector(`.rt[data-f="${f}"]`); return edEmpty(el) ? "" : edSanitize(el.innerHTML); };
function edRefresh(root = document){
  root.querySelectorAll(".rt").forEach(el => { el.classList.toggle("empty", edEmpty(el)); const wc = el.closest(".ed").querySelector(".wc"); const n = edWords(el); wc.textContent = n + (n===1 ? " word" : " words"); });
}
function edState(){
  const sel = document.getSelection(); if (!sel.rangeCount) return;
  const rt = sel.anchorNode && (sel.anchorNode.nodeType===1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest(".rt");
  document.querySelectorAll(".etb .eb.on").forEach(b => b.classList.remove("on"));
  if (!rt) return;
  const tb = rt.closest(".ed").querySelector(".etb");
  ["bold","italic","underline","strikeThrough","insertUnorderedList","insertOrderedList"].forEach(c => { try { if (document.queryCommandState(c)) tb.querySelector(`[data-cmd="${c}"]`)?.classList.add("on"); } catch(e){} });
  let blk = ""; try { blk = (document.queryCommandValue("formatBlock")||"").toLowerCase(); } catch(e){}
  if (blk==="h3") tb.querySelector('[data-cmd="h3"]').classList.add("on");
  if (blk==="h4") tb.querySelector('[data-cmd="h4"]').classList.add("on");
  if (blk==="blockquote") tb.querySelector('[data-cmd="blockquote"]').classList.add("on");
}
function edDirty(el){ const notes = el.closest(".notes"); const st = notes && notes.querySelector(".st"); if (st){ st.textContent = "Unsaved changes"; st.className = "st dirty"; } edRefresh(el.closest(".ed")); }
function edExec(rt, cmd){
  rt.focus();
  if (cmd==="h3" || cmd==="h4" || cmd==="blockquote"){
    let cur = ""; try { cur = (document.queryCommandValue("formatBlock")||"").toLowerCase(); } catch(e){}
    document.execCommand("formatBlock", false, cur===cmd ? "p" : cmd);
  } else if (cmd==="p") document.execCommand("formatBlock", false, "p");
  else if (cmd==="link"){
    const url = prompt("Link address (https://…)"); if (!url) return;
    const u = /^(https?:|mailto:)/i.test(url) ? url : "https://"+url;
    if (document.getSelection().isCollapsed) document.execCommand("insertHTML", false, `<a href="${esc(u)}">${esc(url)}</a>`);
    else document.execCommand("createLink", false, u);
  } else if (cmd==="removeFormat"){ document.execCommand("removeFormat"); document.execCommand("unlink"); document.execCommand("formatBlock", false, "p"); }
  else document.execCommand(cmd);
  edDirty(rt); edState();
}
document.addEventListener("mousedown", e => { if (e.target.closest(".etb .eb")) e.preventDefault(); });
document.addEventListener("click", e => {
  const b = e.target.closest(".etb .eb"); if (b){ e.stopPropagation(); edExec(b.closest(".ed").querySelector(".rt"), b.dataset.cmd); return; }
  const c = e.target.closest('[data-act="copynotes"]'); if (c){
    e.stopPropagation(); const box = c.closest(".notes");
    const parts = [["What Happened","wh"],["Next Actions","na"]].map(([l,f]) => { const el = box.querySelector(`.rt[data-f="${f}"]`); return {l, html:el.innerHTML, txt:el.innerText.trim()}; });
    const html = parts.map(p => `<h3>${p.l}</h3>${p.html}`).join(""), txt = parts.map(p => p.l+"\n"+p.txt).join("\n\n");
    const done = () => { const st = box.querySelector(".st"); const prev = st.textContent; st.textContent = "Copied"; st.className = "st ok"; setTimeout(() => { st.textContent = prev; st.className = "st"; }, 1200); };
    try { navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([html],{type:"text/html"}),"text/plain":new Blob([txt],{type:"text/plain"})})]).then(done, () => navigator.clipboard.writeText(txt).then(done)); } catch(err){ try { navigator.clipboard.writeText(txt).then(done); } catch(e2){} }
  }
}, true);
document.addEventListener("input", e => { const rt = e.target.closest?.(".rt"); if (rt) edDirty(rt); });
document.addEventListener("selectionchange", edState);
document.addEventListener("keydown", e => {
  const rt = e.target.closest?.(".rt"); if (!rt) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey||e.metaKey) && k==="k"){ e.preventDefault(); edExec(rt,"link"); return; }
  if (e.key==="Tab"){ e.preventDefault(); edExec(rt, e.shiftKey ? "outdent" : "indent"); return; }
  if (e.key===" "){
    const sel = document.getSelection(); if (!sel.isCollapsed) return;
    const node = sel.anchorNode; if (!node || node.nodeType!==3) return;
    const before = node.textContent.slice(0, sel.anchorOffset);
    const blk = node.parentElement.closest("li,h3,h4,blockquote");
    if (blk) return;
    let cmd = null; if (/^[-*•]$/.test(before)) cmd = "insertUnorderedList"; else if (/^1[.)]$/.test(before)) cmd = "insertOrderedList"; else if (before==="#") cmd = "h3"; else if (before==="##") cmd = "h4"; else if (before===">") cmd = "blockquote";
    if (!cmd) return;
    e.preventDefault();
    const r = document.createRange(); r.setStart(node, 0); r.setEnd(node, sel.anchorOffset); sel.removeAllRanges(); sel.addRange(r); document.execCommand("delete");
    if (cmd==="h3"||cmd==="h4"||cmd==="blockquote") document.execCommand("formatBlock", false, cmd); else document.execCommand(cmd);
    edDirty(rt);
  }
});
document.addEventListener("paste", e => {
  const rt = e.target.closest?.(".rt"); if (!rt) return;
  e.preventDefault();
  const html = e.clipboardData.getData("text/html"), txt = e.clipboardData.getData("text/plain");
  document.execCommand("insertHTML", false, html ? edSanitize(html) : esc(txt).replace(/\n/g,"<br>"));
  edDirty(rt);
});
try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch(e){}
new MutationObserver(() => edRefresh()).observe(document.getElementById("app"), {childList:true});

window.__start = () => { resolve(); render(); };
