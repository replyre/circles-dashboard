/* Dashboard engine (from V3). Runs after loader.js has built D and ISD from the sheet. */
const LOGO_SRC = "logo.png";

/* =================== engine =================== */
const $ = s => document.querySelector(s);
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const pd = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
const iso = d => d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fd = s => { const d = pd(s); return d.getDate()+" "+MON[d.getMonth()]; };
const fdy = s => fd(s)+" "+pd(s).getFullYear();
const rng = (f,t) => { const a = pd(f), b = pd(t); return a.getMonth()===b.getMonth() ? a.getDate()+" – "+fd(t) : fd(f)+" – "+fd(t); };
const div = (a,b) => b ? a/b : null;
const N = v => v==null ? "–" : Math.round(v).toLocaleString("en-US");
const C = dp => v => v==null ? "–" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const P = dp => v => v==null ? "–" : (v*100).toFixed(dp)+"%";
const chg = (a,b) => (a==null||b==null||!b) ? null : (a-b)/b;
const pct = (v,dp=1) => v==null||!isFinite(v) ? "–" : (v>0?"+":"")+(v*100).toFixed(dp)+"%";
const esc = s => String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");

const F = {tc:0,ti:1,tcl:2,to:3,tga:4,ts:5,c:6,i:7,cl:8,o:9,s:10,es:11,atc:12,vil:13,v:14,cv:15};
const dIdx = {}; D.dates.forEach((s,i) => dIdx[s] = i);
let last = 0; D.bofu.forEach(r => { if (r[2+F.c] > 0) last = Math.max(last, r[0]); }); Object.keys(D.sg).forEach(k => last = Math.max(last, +k));
const FIRST = D.dates[0], LAST = D.dates[last];
const weeks = [];
D.dates.forEach((s,i) => { if (i > last) return; const w = D.weeks[i]; let o = weeks.find(x => x.id === w); if (!o) weeks.push(o = {id:w, from:s}); o.to = s; });
weeks.forEach(w => w.days = dIdx[w.to]-dIdx[w.from]+1);

const NAMES = {"Brand Search":"Google Brand Search","Generic":"Google Generic","Google Competitors":"Google Competitors","PMax":"Google PMax","DSA":"Google DSA","Demand Gen":"Google Demand Gen","Meta":"Meta","Bing":"Bing","TikTok":"TikTok","Taboola":"Taboola","Affiliate":"Affiliate","Branding":"Google Branding"};
const ORDER = ["Brand Search","Generic","Google Competitors","PMax","DSA","Demand Gen","Meta","Bing","TikTok","Taboola","Affiliate","Branding"];
const catOrder = ORDER.map(n => D.cats.findIndex(c => c.name===n)).filter(i => i>=0).concat(D.cats.map((c,i)=>i).filter(i => !ORDER.includes(D.cats[i].name)));

function agg(from,to,pred){
  const a = {}; for (const k in F) a[k] = 0;
  const i0 = dIdx[from], i1 = dIdx[to];
  for (const r of D.bofu) if (r[0]>=i0 && r[0]<=i1 && pred(r[1])) for (const k in F) a[k] += r[2+F[k]];
  return a;
}
function sgAgg(from,to){ const a = {ga:0,so:0}; for (let i=dIdx[from]; i<=dIdx[to]; i++){ const r = D.sg[i]; if (r){ a.ga += r[0]||0; a.so += r[1]||0; } } return a; }

/* dir: 1 higher favourable, -1 lower favourable (cost kept as in the client sheet: +) */
const M = {
  cost:{l:"Cost",f:a=>a.c,t:a=>a.tc,fmt:C(2),dir:1},
  imp:{l:"Impressions",f:a=>a.i,t:a=>a.ti,fmt:N,dir:1},
  clk:{l:"Clicks",f:a=>a.cl,t:a=>a.tcl,fmt:N,dir:1},
  ord:{l:"GA4 Orders",f:a=>a.o,t:a=>a.to,fmt:N,dir:1},
  cpc:{l:"CPC",f:a=>div(a.c,a.cl),t:a=>div(a.tc,a.tcl),fmt:C(2),dir:-1},
  cpo:{l:"CPO",f:a=>div(a.c,a.o),t:a=>div(a.tc,a.to),fmt:C(1),dir:-1},
  ctr:{l:"CTR",f:a=>div(a.cl,a.i),t:a=>div(a.tcl,a.ti),fmt:P(2),dir:1},
  cvr:{l:"Conv Rate",f:a=>div(a.o,a.cl),t:a=>div(a.to,a.tcl),fmt:P(2),dir:1},
  so:{l:"SG Orders",f:a=>a.so,t:a=>a.to,fmt:N,dir:1,sg:1},
  sga:{l:"SG GAs",f:a=>a.ga,t:a=>a.tga,fmt:N,dir:1,sg:1},
  scpo:{l:"CPO (SG)",f:a=>div(a.c,a.so),t:a=>div(a.tc,a.to),fmt:C(2),dir:-1,sg:1},
  cpga:{l:"CPGA",f:a=>div(a.c,a.ga),t:a=>div(a.tc,a.tga),fmt:C(2),dir:-1,sg:1},
  act:{l:"Activation Rate",f:a=>div(a.ga,a.so),t:a=>div(a.tga,a.to),fmt:P(2),dir:1,sg:1},
  scvr:{l:"SG CVR",f:a=>div(a.so,a.cl),t:a=>div(a.to,a.tcl),fmt:P(2),dir:1,sg:1},
  vw:{l:"Views",f:a=>a.v,fmt:N,dir:1},
  cvw:{l:"Completed Views",f:a=>a.cv,fmt:N,dir:1},
  ses:{l:"Sessions",f:a=>a.s,t:a=>a.ts||null,fmt:N,dir:1},
  es:{l:"Engaged Sessions",f:a=>a.es,fmt:N,dir:1}
};
const SUMCOLS = ["cost","imp","clk","ord","cpc","cpo","ctr","cvr","so","sga","scpo","cpga","act","scvr"];
const BLKCOLS = ["imp","ord","cost","clk","cvr","cpc","cpo","ctr","ses"];
const BF = {cost:C(2),cpc:C(2),cpo:C(1),cvr:P(1),ctr:P(1)};

/* =================== state =================== */
let lf = weeks.length-1; while (lf>0 && weeks[lf].days<7) lf--;
const S = {cf:weeks[lf].from, ct:weeks[lf].to, mode:"prev", pf:null, pt:null, view:"overview", pop:false, edit:false};
const addDays = (s,n) => { const d = pd(s); d.setDate(d.getDate()+n); return iso(d); };
const clamp = s => s<FIRST ? FIRST : s>LAST ? LAST : s;
const weekOf = (f,t) => weeks.findIndex(w => w.from===f && w.to===t);
function shiftMonth(s){ const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth()-1); const dim = new Date(d.getFullYear(), d.getMonth()+1, 0).getDate(); d.setDate(Math.min(day,dim)); return iso(d); }
function compareFor(cf,ct,mode){
  let pf, pt;
  if (mode==="prev"){ const n = dIdx[ct]-dIdx[cf]+1; pt = addDays(cf,-1); pf = addDays(cf,-n); }
  else {
    const wi = weekOf(cf,ct);
    if (wi>=0){
      const m = pd(cf).getMonth(), y = pd(cf).getFullYear();
      const inM = (mm,yy) => weeks.filter(w => { const d = pd(w.from); return d.getMonth()===mm && d.getFullYear()===yy; });
      const pos = inM(m,y).findIndex(w => w.id===weeks[wi].id), prev = inM((m+11)%12, m===0?y-1:y);
      const pick = prev.length ? prev[Math.min(pos, prev.length-1)] : weeks[Math.max(0,wi-4)];
      pf = pick.from; pt = pick.to;
    } else { pf = shiftMonth(cf); pt = shiftMonth(ct); }
  }
  pf = clamp(pf); pt = clamp(pt); if (pt<pf) pt = pf; return [pf,pt];
}
function resolve(){ if (S.mode!=="custom") [S.pf,S.pt] = compareFor(S.cf,S.ct,S.mode); }
const plabel = (f,t) => { const wi = weekOf(f,t); return wi>=0 ? weeks[wi].id : rng(f,t); };
const modeTxt = () => ({prev:"Previous week",month:"Same week, last month",custom:"Custom week"})[S.mode];

/* =================== notes =================== */
/* Shared notes: loaded with the data from /api/data, saved through /api/notes (logged server-side) */
let MEM = window.__NOTES || {};
function notesAll(){ return MEM; }
async function notesPost(body){
  const r = await fetch("/api/notes", {method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body)});
  const out = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error("Signed out. Copy your text, reload and sign in again.");
  if (!r.ok) throw new Error(out.error || ("Save failed ("+r.status+")"));
  return out;
}
const savedBy = n => n && n.at ? "Saved "+stamp(n.at)+(n.byName || n.by ? " by "+esc(n.byName || n.by) : "") : "Not saved yet";
const scen = () => `${S.cf}_${S.ct}|${S.pf}_${S.pt}`;
const noteOf = key => notesAll()[scen()+"|"+key];
const stamp = t => new Date(t).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});

/* =================== impression share (from the daily tracker) =================== */
/* Aggregated as total impressions / total eligible impressions, where eligible = impressions / IS */
function isAgg(from, to, pred){
  let im = 0, el = 0;
  D.cats.forEach((c,ci) => {
    if (!pred(ci)) return; const src = ISD[c.name]; if (!src) return;
    for (let i = dIdx[from]; i <= dIdx[to]; i++){ const r = src[D.dates[i]]; if (r){ im += r[0]; el += r[0]/r[1]; } }
  });
  return el ? im/el : null;
}
const hasIS = ci => !!ISD[D.cats[ci].name];

/* =================== data views =================== */
function periodData(pred = () => true){
  const cur = Object.assign(agg(S.cf,S.ct,pred), sgAgg(S.cf,S.ct), {is:isAgg(S.cf,S.ct,pred)});
  const pre = Object.assign(agg(S.pf,S.pt,pred), sgAgg(S.pf,S.pt), {is:isAgg(S.pf,S.pt,pred)});
  return {cur, pre};
}
M.is = {l:"Impr Share",f:a=>a.is,fmt:P(2),dir:1};
function cls(d,dir){ if (d==null||!isFinite(d)||Math.abs(d)<0.00005||!dir) return "neu"; return d*dir>0 ? "pos" : "neg"; }
function chipD(d,dir){ return `<span class="chip ${cls(d,dir)}">${pct(d)}</span>`; }

const KPI_LIST = [["so","progress"],["ord","progress"],["cost","progress"],["cpo","cap"],["cpc","cap"],["sga","progress"],["cpga","cap"],["act","rate"],["imp","progress"],["clk","progress"]];
function kpiCard(k, type, cur, pre, PL){
  const m = M[k], v = m.f(cur), p = m.f(pre), t = m.t ? m.t(cur) : null;
  let foot = "";
  if (type==="progress" && t){ const r = v/t; foot = `<div class="bar"><i class="${r>=1?"over":r<0.9?"low":""}" style="width:${Math.min(100,r*100).toFixed(1)}%"></i></div><div class="tg"><span>${(r*100).toFixed(0)}% of target</span><span>Target <b>${m.fmt(t)}</b></span></div>`; }
  else if (t){ const dt = chg(v,t); foot = `<div class="tg"><span>Target <b>${m.fmt(t)}</b></span><span class="d ${cls(dt,m.dir)}">${pct(dt)} vs target</span></div>`; }
  else if (k==="is"){ foot = `<div class="tg"><span>${v==null ? "Not in the tracker for this week" : "Brand Search and Generic"}</span></div>`; }
  else foot = `<div class="tg"><span>&nbsp;</span></div>`;
  return `<div class="card kpi w" data-w="${k}">${grip()}<div class="t"><span>${m.l}${m.sg?" · SG":""}</span>${v==null&&p==null?"":chipD(chg(v,p),m.dir)}</div>
    <div class="v num">${v==null?"–":m.fmt(v)}</div><div class="c num">${PL}: ${p==null?"–":m.fmt(p)}</div>${foot}</div>`;
}
function kpiCards(){
  const {cur,pre} = periodData(), PL = plabel(S.pf,S.pt);
  return `<div class="kpis" data-dz="kpi">` + KPI_LIST.map(([k,t]) => kpiCard(k,t,cur,pre,PL)).join("") + `</div>`;
}

function summaryTable(){
  const {cur,pre} = periodData();
  const CL = plabel(S.cf,S.ct), PL = plabel(S.pf,S.pt);
  let h = `<tr><th>Campaign category</th>${SUMCOLS.map(k=>`<th>${M[k].l}</th>`).join("")}</tr>`;
  let b = "";
  catOrder.forEach(ci => {
    const a = agg(S.cf,S.ct,x=>x===ci); if (!a.c && !a.i) return;
    b += `<tr class="catr"><td>${D.cats[ci].name}</td>` + SUMCOLS.map(k => M[k].sg ? `<td class="blank">·</td>` : `<td>${M[k].fmt(M[k].f(a))}</td>`).join("") + `</tr>`;
  });
  const tv = k => M[k].t ? M[k].t(cur) : null;
  const dcell = (d,dir) => d==null||!isFinite(d) ? `<td class="blank">–</td>` : `<td><span class="d ${cls(d,dir)}">${pct(d,2)}</span></td>`;
  b += `<tr class="sumh first"><td>Total target</td>${SUMCOLS.map(k => `<td>${tv(k)==null?"–":M[k].fmt(tv(k))}</td>`).join("")}</tr>`;
  b += `<tr class="sumh"><td>${CL} grand total achieved</td>${SUMCOLS.map(k => `<td>${M[k].fmt(M[k].f(cur))}</td>`).join("")}</tr>`;
  b += `<tr class="drow"><td>Delta (TVA)</td>${SUMCOLS.map(k => { const t = tv(k); return t ? dcell(chg(M[k].f(cur),t),M[k].dir) : `<td class="blank">–</td>`; }).join("")}</tr>`;
  b += `<tr class="sumh"><td>${PL} achieved</td>${SUMCOLS.map(k => `<td>${M[k].fmt(M[k].f(pre))}</td>`).join("")}</tr>`;
  b += `<tr class="drow"><td>Delta (${CL} vs ${PL})</td>${SUMCOLS.map(k => dcell(chg(M[k].f(cur),M[k].f(pre)),M[k].dir)).join("")}</tr>`;
  return `<div class="tw"><table class="num sumt"><thead>${h}</thead><tbody class="stg">${b}</tbody></table></div>`;
}

function catTable(ci){
  const a = agg(S.cf,S.ct,x=>x===ci), p = agg(S.pf,S.pt,x=>x===ci);
  const nm = NAMES[D.cats[ci].name] || D.cats[ci].name;
  const CL = plabel(S.cf,S.ct), PL = plabel(S.pf,S.pt);
  const f = (k,v) => v==null ? "–" : (BF[k]||M[k].fmt)(v);
  const per = s => `<span class="per">${s}</span>`;
  const vrow = (c,pp,lbl,fn) => `<tr class="${c}"><td>${per(pp)}${lbl}</td>${BLKCOLS.map(k=>`<td>${f(k,fn(k))}</td>`).join("")}</tr>`;
  const drow = (lbl,fn) => `<tr class="drow"><td>${per("Delta")}${lbl}</td>${BLKCOLS.map(k => { const d = fn(k); if (d==null||!isFinite(d)) return `<td class="blank">–</td>`; const c = cls(d,M[k].dir); return `<td class="${c==="pos"?"cpos":c==="neg"?"cneg":""}">${pct(d)}</td>`; }).join("")}</tr>`;
  return `<div class="tw"><table class="num dt"><thead><tr><th>${nm}</th>${BLKCOLS.map(k=>`<th>${M[k].l}</th>`).join("")}</tr></thead><tbody class="stg">
    ${vrow("tgt",CL,"Target",k => M[k].t ? M[k].t(a) : null)}
    ${vrow("ach",CL,"Achieved",k => M[k].f(a))}
    ${drow("TVA",k => { const t = M[k].t ? M[k].t(a) : null; return t ? chg(M[k].f(a),t) : null; })}
    ${vrow("",PL,"Achieved",k => M[k].f(p))}
    ${drow(S.mode==="prev" ? "WoW" : CL+" vs "+PL,k => chg(M[k].f(a),M[k].f(p)))}
  </tbody></table></div>`;
}
function activeCats(){ return catOrder.filter(ci => { const a = agg(S.cf,S.ct,x=>x===ci), p = agg(S.pf,S.pt,x=>x===ci); return a.c || p.c || a.tc; }); }
function catKpis(ci){
  const pred = x => x===ci, {cur,pre} = periodData(pred), PL = plabel(S.pf,S.pt);
  /* category level: no SG metrics (account level only) */
  const list = [["imp","progress"],["clk","progress"],["cost","progress"],["ord","progress"],["cvr","rate"],["cpo","cap"]];
  return `<div class="kpis k6" data-dz="ckpi">` + list.map(([k,t]) => kpiCard(k,t,cur,pre,PL)).join("") + `</div>`;
}

/* =================== card ordering (customise / lock) =================== */
const OK = "circles_wow_order_v2";
function orderAll(){ try { return JSON.parse(localStorage.getItem(OK) || "{}"); } catch(e){ return S._ord || {}; } }
function orderSave(o){ S._ord = o; try { localStorage.setItem(OK, JSON.stringify(o)); } catch(e){} }
const grip = () => `<span class="grip" title="Drag to move"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="6" r="1.8"/><circle cx="16" cy="6" r="1.8"/><circle cx="8" cy="12" r="1.8"/><circle cx="16" cy="12" r="1.8"/><circle cx="8" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/></svg></span>`;
function applyOrder(){
  const o = orderAll();
  document.querySelectorAll("[data-dz]").forEach(z => {
    const ids = o[z.dataset.dz]; if (!ids) return;
    ids.forEach(id => { const el = z.querySelector(`:scope > [data-w="${id}"]`); if (el) z.appendChild(el); });
  });
  document.querySelectorAll("[data-dz] > .w").forEach(el => el.draggable = S.edit);
}
function captureOrder(){
  const o = orderAll();
  document.querySelectorAll("[data-dz]").forEach(z => o[z.dataset.dz] = [...z.querySelectorAll(":scope > .w")].map(el => el.dataset.w));
  orderSave(o);
}
let dragEl = null;
document.addEventListener("dragstart", e => { const w = e.target.closest?.("[data-dz] > .w"); if (!S.edit || !w) return; dragEl = w; w.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", w.dataset.w); } catch(err){} });
document.addEventListener("dragend", () => { if (dragEl) dragEl.classList.remove("dragging"); dragEl = null; });
document.addEventListener("dragover", e => {
  if (!dragEl) return; const z = dragEl.parentElement; const over = e.target.closest?.("[data-dz] > .w");
  if (!over || over===dragEl || over.parentElement!==z) { if (e.target.closest?.("[data-dz]")===z) e.preventDefault(); return; }
  e.preventDefault();
  const r = over.getBoundingClientRect(), grid = getComputedStyle(z).display==="grid";
  const after = grid ? (e.clientY > r.bottom - 4 || (e.clientY >= r.top && e.clientX > r.left + r.width/2)) : (e.clientY > r.top + r.height/2);
  const first = [...z.children].map(c => [c, c.getBoundingClientRect()]);
  z.insertBefore(dragEl, after ? over.nextSibling : over);
  first.forEach(([c, b]) => { const a = c.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top; if (!dx && !dy) return; c.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:"none"}],{duration:220,easing:"cubic-bezier(.22,.8,.26,1)"}); });
});
document.addEventListener("drop", e => { if (dragEl) e.preventDefault(); });

/* =================== week picker =================== */
const ICAL = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
const ICHEV = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`;
const wlab = i => `${weeks[i].id} · ${rng(weeks[i].from, weeks[i].to)}${weeks[i].days<7 ? " ("+weeks[i].days+" day"+(weeks[i].days>1?"s":"")+")" : ""}`;
function draftCmp(){ const c = weeks[S.dw]; if (S.dm==="custom") return S.dcw; const [f,t] = compareFor(c.from, c.to, S.dm); return weekOf(f,t); }
function syncDraft(){ S.dw = weekOf(S.cf,S.ct); S.dm = S.mode; S.dcw = weekOf(S.pf,S.pt); }
function weekPop(){
  if (!S.pop || S.dw==null) syncDraft();
  const cw = weekOf(S.cf,S.ct), pw = weekOf(S.pf,S.pt);
  const dc = draftCmp();
  const list = weeks.map((w,i) => i).reverse().map(i => `<button data-dw="${i}" class="${i===S.dw?"on":""} ${i===dc?"cmp":""}"><b>${weeks[i].id}</b><span>${rng(weeks[i].from,weeks[i].to)}${weeks[i].days<7?" · "+weeks[i].days+"d":""}</span></button>`).join("");
  const opts = weeks.map((w,i) => i).reverse().map(i => `<option value="${i}" ${i===S.dcw?"selected":""}>${wlab(i)}</option>`).join("");
  return `<div class="dp">
    <button class="dp-btn" data-act="pop">${ICAL}<div><div class="a">${wlab(cw)}</div><div class="b">vs ${wlab(pw)} · ${modeTxt()}</div></div>${ICHEV}</button>
    <div class="card pop wpop ${S.pop?"open":""}" id="pop">
      <div class="pre"><div class="lbl" style="padding:4px 10px 8px">Week</div><div class="wlist">${list}</div></div>
      <div class="body">
        <div class="lbl">Compare with</div>
        <div class="radio" id="pMode">${[["prev","Previous week"],["month","Same week, last month"],["custom","Custom week"]].map(([v,l])=>`<label class="${S.dm===v?"on":""}"><input type="radio" name="pm" value="${v}" ${S.dm===v?"checked":""}> ${l}</label>`).join("")}</div>
        <select class="inp" id="pCw" style="width:100%" ${S.dm!=="custom"?"disabled":""}>${opts}</select>
        <div class="pv"><span class="pill c">${weeks[S.dw].id}</span><span>vs</span><span class="pill p">${dc>=0?weeks[dc].id:"–"}</span><span class="r">${dc>=0?rng(weeks[S.dw].from,weeks[S.dw].to)+" vs "+rng(weeks[dc].from,weeks[dc].to):""}</span></div>
        <div class="ft"><button class="btn" data-act="popcancel">Cancel</button><button class="btn pri" data-act="popapply">Apply</button></div>
      </div>
    </div></div>`;
}
function openPop(){ syncDraft(); S.pop = true; }
function refreshPop(){ const p = $(".dp"); if (!p) return; const tmp = document.createElement("div"); tmp.innerHTML = weekPop(); p.replaceWith(tmp.firstElementChild); const on = $(".wlist .on"), wl = $(".wlist"); if (on && wl && (on.offsetTop < wl.scrollTop || on.offsetTop > wl.scrollTop + wl.clientHeight - 40)) wl.scrollTop = on.offsetTop - 120; }

/* =================== page =================== */
const logo = () => `<div class="logo"><img src="${LOGO_SRC}" alt="Circles.Life"></div>`;
function render(keepScroll){
  const y = window.scrollY;
  const cats = activeCats();
  if (S.view!=="overview" && !cats.includes(+S.view)) S.view = "overview";
  const CL = plabel(S.cf,S.ct), PL = plabel(S.pf,S.pt);
  const nav = `<div class="nav">
    <div class="grp">Reports</div>
    <button data-view="overview" class="${S.view==="overview"?"on":""}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>Overview</button>
    <div class="grp">Campaign categories</div>
    ${cats.map(ci => `<button data-view="${ci}" class="${S.view==ci?"on":""}">${D.cats[ci].name}${noteOf(D.cats[ci].name)?`<span class="nd chip pri" style="height:18px;padding:0 6px;font-size:10px">Note</span>`:""}</button>`).join("")}
  </div>`;
  let body;
  if (S.view==="overview"){
    body = `<div class="phead"><h2>${CL} overview</h2><span class="chip pri">vs ${PL}</span></div>
      <div class="stack" data-dz="ov">
        <div class="w" data-w="kpis">${kpiCards()}</div>
        <div class="card w" data-w="summary">${grip()}<div class="card-h"><h3>Campaign summary</h3><span class="sub">${rng(S.cf,S.ct)} vs ${rng(S.pf,S.pt)}</span></div>${summaryTable()}</div>
        <div class="card w" data-w="notes">${grip()}<div class="card-h"><h3>Overall commentary</h3><span class="sub">Saved for ${CL} vs ${PL}</span></div><div class="pad">${notesBox("overall","row")}</div></div>
      </div>`;
  } else {
    const ci = +S.view, c = D.cats[ci];
    body = `<div class="phead"><h2>${NAMES[c.name]||c.name}</h2><span class="chip neu">${c.channel}</span><span class="chip pri">${CL} vs ${PL}</span></div>
      <div class="stack" data-dz="cat">
        <div class="w" data-w="ckpis">${catKpis(ci)}</div>
        <div class="card w" data-w="table">${grip()}<div class="card-h"><h3>Target vs achieved</h3><span class="sub">${CL} vs ${PL}</span></div>${catTable(ci)}</div>
        <div class="card w" data-w="notes">${grip()}<div class="card-h"><h3>Commentary</h3><span class="sub">Saved for ${CL} vs ${PL}</span></div><div class="pad">${notesBox(c.name,"row")}</div></div>
      </div>`;
  }
  const edit = S.edit ? `<span class="edit-hint">Drag cards to rearrange</span><button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="lock">Lock layout</button>` : `<button class="btn" data-act="edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px;margin-right:6px"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0"/></svg>Customise layout</button>`;
  $("#app").innerHTML = `<div class="A ${S.edit?"editing":""}">
    <aside class="side"><div class="brand">${logo()}</div>${nav}</aside>
    <main class="main">
      <div class="top" id="topA"><div><h1>Week-on-Week Performance Deep Dive</h1><div class="crumb">Circles.Life · Paid media · Data through ${fdy(LAST)}</div></div><div class="r">${edit}${weekPop()}</div></div>
      <div class="content">${body}</div>
    </main></div>`;
  applyOrder();
  if (keepScroll) window.scrollTo(0,y);
}

/* =================== events =================== */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act],[data-view],[data-dw]");
  if (!t){ if (S.pop && !e.target.closest(".dp")){ S.pop = false; $("#pop")?.classList.remove("open"); } return; }
  const a = t.dataset;
  if (a.view!==undefined){ if (S.edit) captureOrder(); S.view = a.view==="overview" ? "overview" : +a.view; render(); window.scrollTo({top:0,behavior:"smooth"}); return; }
  if (a.dw!==undefined){ S.dw = +a.dw; if (S.dm==="custom" && S.dcw===S.dw) S.dcw = Math.max(0, S.dw-1); refreshPop(); return; }
  switch (a.act){
    case "pop": if (S.pop){ S.pop = false; $("#pop").classList.remove("open"); } else { openPop(); refreshPop(); } return;
    case "popcancel": S.pop = false; $("#pop").classList.remove("open"); return;
    case "popapply": {
      const w = weeks[S.dw]; S.cf = w.from; S.ct = w.to; S.mode = S.dm;
      if (S.mode==="custom"){ const c = weeks[S.dcw]; S.pf = c.from; S.pt = c.to; } else resolve();
      S.pop = false; render(true); return;
    }
    case "edit": S.edit = true; render(true); return;
    case "lock": captureOrder(); S.edit = false; render(true); return;
    case "reset": orderSave({}); S.edit = false; render(true); return;
    case "save": case "clear": {
      const box = t.closest(".notes"), k = scen()+"|"+box.dataset.note, st = box.querySelector(".st");
      if (a.act==="clear"){ box.querySelectorAll(".rt").forEach(x => x.innerHTML = ""); edRefresh(box); st.textContent = "Unsaved changes"; st.className = "st dirty"; return; }
      const wh = rtGet(box,"wh"), na = rtGet(box,"na"), btn = box.querySelector('[data-act="save"]');
      st.textContent = "Saving…"; st.className = "st"; btn.disabled = true;
      notesPost({key:k, section:box.dataset.note, cur:plabel(S.cf,S.ct), cmp:plabel(S.pf,S.pt), wh, na}).then(out => {
        if (out.note) MEM[k] = out.note; else delete MEM[k];
        st.innerHTML = savedBy(MEM[k]); st.className = "st ok";
        box.querySelectorAll(".rt").forEach(x => { x.classList.remove("flash"); void x.offsetWidth; x.classList.add("flash"); });
        setTimeout(() => { if (!S.edit) render(true); }, 900);
      }).catch(err => { st.textContent = "Not saved: " + err.message; st.className = "st dirty"; })
        .finally(() => { btn.disabled = false; });
      return;
    }
  }
});
document.addEventListener("input", e => { const ta = e.target.closest?.(".notes textarea"); if (ta){ const st = ta.closest(".notes").querySelector(".st"); st.textContent = "Unsaved changes"; st.className = "st dirty"; } });
document.addEventListener("change", e => {
  if (e.target.name==="pm"){ S.dm = e.target.value; if (S.dm==="custom" && (S.dcw==null || S.dcw<0)) S.dcw = Math.max(0, S.dw-1); refreshPop(); return; }
  if (e.target.id==="pCw"){ S.dcw = +e.target.value; refreshPop(); return; }
});
window.addEventListener("scroll", () => { const t = $("#topA"); if (t) t.classList.toggle("sc", window.scrollY>4); }, {passive:true});
document.addEventListener("keydown", e => { if (e.key==="Escape" && S.pop){ S.pop = false; $("#pop")?.classList.remove("open"); } });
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
    <div class="act"><button class="btn pri sm" data-act="save">Save notes</button><button class="btn sm" data-act="clear">Clear</button><button class="btn sm" data-act="copynotes" title="Copy both boxes as formatted text">Copy</button><span class="st">${savedBy(n)}</span></div>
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

resolve(); render();
