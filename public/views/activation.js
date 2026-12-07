
/* ================= data ================= */
const $ = s => document.querySelector(s);
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONF = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const pY = p => Math.floor(p/12), pM = p => p%12, pLbl = p => MON[pM(p)], pFull = p => MONF[pM(p)]+" "+pY(p);
const N = v => v==null||!isFinite(v) ? "–" : Math.round(v).toLocaleString("en-US");
const C = dp => v => v==null||!isFinite(v) ? "–" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const P = dp => v => v==null||!isFinite(v) ? "–" : (v*100).toFixed(dp)+"%";
const div = (a,b) => b ? a/b : null;
const esc = s => String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");

/* fixed identity colours (validated categorical set) */
const HEX = ["#0f9ccf","#7a45e0","#c9741f","#1a8f6e","#3858d6"], GREY = "#9aa1b1";
const GC_MAIN = ["Brand SEM","Nonbrand and other SEM","Paid Social"];
const GC_LBL = {"Nonbrand and other SEM":"Non-brand & other SEM"};
const CHANS = ["Google","Meta","Bing","TikTok","Taboola","Other"];
const SRC_CH = {google:"Google",meta:"Meta",fb:"Meta",ig:"Meta",facebook:"Meta",instagram:"Meta",bing:"Bing",microsoft:"Bing",tiktok:"TikTok",taboola:"Taboola"};
const CAT_LBL = {"Generic":"Generic (Non-brand)","Google Competitors":"Competitors"};
const catCh = n => /bing/i.test(n) ? "Bing" : /meta/i.test(n) ? "Meta" : /tiktok/i.test(n) ? "TikTok" : /taboola/i.test(n) ? "Taboola" : "Google";
const catGc = n => /^(bing|brand search)$/i.test(n) ? "Brand SEM" : /meta|tiktok/i.test(n) ? "Paid Social" : /taboola|affiliate|branding/i.test(n) ? "Others" : "Nonbrand and other SEM";

/* normalise -> rows: [p, catIdx, chIdx, gcIdx, campIdx, orders, gas]; cost: [p, catIdx, chIdx, gcIdx, cost] */
let M = {};
function build(){
  const gcs = [...GC_MAIN, ...D.gcs.filter(g => !GC_MAIN.includes(g)).sort()];
  const gcI = Object.fromEntries(gcs.map((g,i)=>[g,i])), cats = [...D.cats];
  const catI = n => { let i = cats.indexOf(n); if (i<0){ cats.push(n); i = cats.length-1; } return i; };
  const rows = D.rows.map(r => [r[0], r[1], CHANS.indexOf(SRC_CH[D.srcs[r[2]]]||"Other"), gcI[D.gcs[r[3]]], r[4], r[5], r[6]]);
  const cost = D.cost.map(r => [r[0], catI(r[1]), CHANS.indexOf(r[4] && CHANS.includes(r[4]) ? r[4] : catCh(r[1])), (r[3]!=null && gcI[r[3]]!=null) ? gcI[r[3]] : (gcI[catGc(r[1])] ?? gcI["Others"] ?? -1), r[2]]);
  const periods = [...new Set(rows.map(r=>r[0]))].sort((a,b)=>a-b);
  /* campaign cost: [[period, campaign, cost]] (current loader) or {"period|campaign": cost} (older loader) */
  const ccRaw = Array.isArray(D.ccost) ? D.ccost : Object.entries(D.ccost||{}).map(([k,v]) => { const i=k.indexOf("|"), n=k.slice(i+1); return [+k.slice(0,i), D.camps.find(c=>c.toLowerCase()===n) || n, v]; });
  const ccost = ccRaw.map(r => { let i=D.camps.indexOf(r[1]); if(i<0){ D.camps.push(r[1]); i=D.camps.length-1; } return [r[0], i, r[2]]; });
  M = {gcs, cats, rows, cost, ccost, periods, years:[...new Set(periods.map(pY))].sort()};
}
const gcName = i => GC_LBL[M.gcs[i]] || M.gcs[i];
const gcCol = i => i<3 ? HEX[i] : GREY;
const chCol = i => i<5 ? HEX[i] : GREY;
const catName = i => CAT_LBL[M.cats[i]] || M.cats[i];

/* ================= state ================= */
const S = {year:null, m:null, gc:new Set(), ch:-1, cat:-1, ccat:-1, cq:"", all:false, edit:false};
function initState(){ S.gc = new Set(M.gcs.map((_,i)=>i)); S.year = M.years[M.years.length-1]; S.m = new Set(M.periods.filter(p=>pY(p)===S.year)); S.ccat=-1; }

/* ================= aggregation ================= */
/* no growth channel filter: every tag counts, so totals match the sheet */
const pass = (r, ps) => ps.has(r[0]) && (S.ch<0 || r[2]===S.ch) && (S.cat<0 || r[1]===S.cat);
function group(keyFn, ps){
  const out = new Map(), get = k => out.get(k) || (out.set(k,{o:0,ga:0,c:0}), out.get(k));
  for (const r of M.rows) if (pass(r,ps)) { const a = get(keyFn(r)); a.o += r[5]; a.ga += r[6]; }
  /* cost: paid media only (Brand SEM, Non-brand & other SEM, Paid Social), as before; Branding / other spend stays out of CPO and CPGA */
  for (const r of M.cost) if (pass(r,ps) && r[3]>=0 && r[3]<3) { const k = keyFn(r,true); if (k!==undefined) get(k).c += r[4]; }
  return out;
}
const total = ps => group(()=>0, ps).get(0) || {o:0,ga:0,c:0};
const ar = a => div(a.ga,a.o), cpga = a => a.c ? div(a.c,a.ga) : null, cpo = a => a.c ? div(a.c,a.o) : null;
const has = new Set();
/* comparison period: single month -> previous month; otherwise the same months last year (if loaded) */
function compare(){
  const sel = [...S.m];
  if (sel.length===1){ const p = sel[0]-1; return M.periods.includes(p) ? {ps:new Set([p]), lbl:pFull(p), short:"vs "+MON[pM(p)]} : null; }
  const ly = sel.map(p=>p-12); if (ly.every(p=>M.periods.includes(p))) return {ps:new Set(ly), lbl:"same months "+(S.year-1), short:"vs "+(S.year-1)};
  return null;
}
const chg = (a,b) => (a==null||b==null||!b) ? null : (a-b)/b;
function chip(v,dir){ if (v==null) return ""; const cls = (!dir||Math.abs(v)<0.005) ? "neu" : v*dir>0 ? "pos" : "neg"; return `<span class="chip ${cls}">${v>0?"▲":"▼"} ${Math.abs(v*100).toFixed(1)}%</span>`; }

/* ================= filters ================= */
function renderFilters(){
  $("#fYear").innerHTML = M.years.map(y=>`<option ${y===S.year?"selected":""}>${y}</option>`).join("");
  const yp = M.periods.filter(p=>pY(p)===S.year), allOn = yp.every(p=>S.m.has(p));
  $("#fMonth").innerHTML = `<button class="${allOn?"on all":""}" data-m="all">All</button>` + yp.map(p=>`<button class="${!allOn&&S.m.has(p)?"on":""}" data-m="${p}">${pLbl(p)}</button>`).join("");
  recon();
  const cl = catList();
  $("#fCat").innerHTML = `<option value="-1">All categories</option>` + cl.list.map(i=>`<option value="${i}" ${S.cat===i?"selected":""} ${cl.sel.has(i)||S.cat===i?"":"disabled"}>${esc(M.cats[i])}${cl.sel.has(i)?"":" (no activity)"}</option>`).join("");
  $("#fCh").innerHTML = `<option value="-1">All channels</option>` + CHANS.map((c,i)=>`<option value="${i}" ${S.ch===i?"selected":""}>${c}</option>`).join("");
  const sel = [...S.m].sort((a,b)=>a-b), cmp = compare();
  $("#crumb").textContent = `Circles.Life · Paid media · ${sel.length===1 ? pFull(sel[0]) : allOn ? (pLbl(sel[0])+" – "+pLbl(sel[sel.length-1])+" "+S.year) : sel.length+" months, "+S.year}`;
  $("#cmpnote").innerHTML = cmp ? `Changes compared with <b>${cmp.lbl}</b>` : `Pick one month to compare with the previous month`;
}
$("#fYear").onchange = e => { S.year=+e.target.value; S.m = new Set(M.periods.filter(p=>pY(p)===S.year)); render(); };
$("#fMonth").onclick = e => { const b=e.target.closest("button"); if(!b) return; const yp=M.periods.filter(p=>pY(p)===S.year), allOn=yp.every(p=>S.m.has(p));
  if (b.dataset.m==="all") S.m=new Set(yp); else { const p=+b.dataset.m; if (allOn) S.m=new Set([p]); else if (S.m.has(p)) { S.m.delete(p); if(!S.m.size) S.m=new Set(yp); } else S.m.add(p); }
  render(); };
/* reconciliation with the sheet: totals for the selected months with no channel / category filter */
function recon(){
  const el=$("#recon"); if(!el) return;
  let o=0, ga=0; for (const r of M.rows) if (S.m.has(r[0])) { o+=r[5]; ga+=r[6]; }
  const a=total(S.m), same = a.o===o && a.ga===ga, st=D.stats||{};
  const per = [...S.m].sort((x,y)=>x-y), lbl = per.length===1 ? pFull(per[0]) : pLbl(per[0])+" – "+pLbl(per[per.length-1])+" "+pY(per[per.length-1]);
  const why = []; if (S.ch>=0) why.push(CHANS[S.ch]); if (S.cat>=0) why.push(M.cats[S.cat]);
  el.className = "recon" + (same ? " ok" : "");
  el.innerHTML = `<span>Sheet total, ${esc(lbl)}: <b>${N(o)}</b> orders · <b>${N(ga)}</b> gross activations</span>`
    + (same ? `<span class="m">The page shows the full sheet total.</span>` : `<span class="m">Shown with filters (${esc(why.join(" · "))}): <b>${N(a.o)}</b> orders · <b>${N(a.ga)}</b> gross activations</span>`)
    + (st.noDate ? `<span class="m">· ${N(st.noDate)} sheet rows skipped (no readable date)</span>` : "")
    + (same ? "" : `<button class="lnk" data-recon="1">Show the full total</button>`);
}
document.addEventListener("click", e=>{ if (!e.target.closest("[data-recon]")) return; S.ch=-1; S.cat=-1; render(); });
$("#fCh").onchange = e => { S.ch=+e.target.value; render(); };
$("#fCat").onchange = e => { S.cat=+e.target.value; S.ccat=-1; render(); };

/* ================= tooltip ================= */
const tip = $("#tip");
function showTip(e,h,rows){ tip.innerHTML = `<div class="h">${esc(h)}</div>`+rows.map(r=>`<div class="rw">${r[2]?`<i class="sw" style="background:${r[2]}"></i>`:""}${esc(r[0])}<b>${r[1]}</b></div>`).join(""); tip.style.opacity=1; moveTip(e); }
function moveTip(e){ const w=tip.offsetWidth,h=tip.offsetHeight; let x=e.clientX+14,y=e.clientY+14; if(x+w>innerWidth-8) x=e.clientX-w-14; if(y+h>innerHeight-8) y=e.clientY-h-14; tip.style.left=x+"px"; tip.style.top=y+"px"; }
function bindTips(el, fn){ el.querySelectorAll("[data-t]").forEach(n=>{ const svg=n.closest("svg"); n.onmouseenter=e=>{ const t=fn(n.dataset.t); showTip(e,t[0],t[1]); svg.querySelectorAll(`[data-hl="${n.dataset.t}"]`).forEach(x=>x.style.opacity=1); }; n.onmousemove=moveTip; n.onmouseleave=()=>{ tip.style.opacity=0; svg.querySelectorAll("[data-hl]").forEach(x=>x.style.opacity=0); }; }); }
const nice = m => { if(!m||m<=0) return 1; const p=Math.pow(10,Math.floor(Math.log10(m))), f=m/p; return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=3?3:f<=4?4:f<=5?5:f<=6?6:f<=8?8:10)*p; };
const topBar = (x,y,w,h,r=4) => h<=0 ? "" : `M${x},${y+h} V${y+Math.min(r,h)} Q${x},${y} ${x+Math.min(r,w/2)},${y} H${x+w-Math.min(r,w/2)} Q${x+w},${y} ${x+w},${y+Math.min(r,h)} V${y+h} Z`;

/* ================= chart 1: orders + gross activations, grouped bars on one count axis ================= */
function trendChart(){
  const sel=M.periods.filter(p=>pY(p)===S.year), isOn=p=>S.m.has(p), partial=S.m.size<sel.length;
  const yoy=sel.some(p=>M.periods.includes(p-12));
  const g=group(r=>r[0], new Set([...sel, ...sel.map(p=>p-12)]));
  const SER=[{k:"o",n:"Orders",c:HEX[0]},{k:"ga",n:"Gross activations",c:HEX[1]}];
  const W=Math.max(640,$("#cTrend").clientWidth||1100),H=320,m={l:52,r:12,t:28,b:62}, iw=W-m.l-m.r, ih=H-m.t-m.b, step=iw/sel.length;
  const max=nice(Math.max(1,...sel.flatMap(p=>SER.map(se=>(g.get(p)||{})[se.k]||0)))*1.12), Y=v=>m.t+ih*(1-v/max);
  const bw=Math.min(36, step*.3), gap=4, avg=ar(total(S.m));
  $("#lgTrend").innerHTML = SER.map(se=>`<span><i class="sw" style="background:${se.c}"></i>${se.n}</span>`).join("") + (partial?`<span style="color:var(--mut)">Faded months are outside your selection</span>`:"") + `<span style="margin-left:auto;color:var(--mut)">Activation rate (selection) <b style="color:var(--ink)">${P(1)(avg)}</b></span>`;
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Orders and gross activations by month"><g class="grid">`;
  for(let i=0;i<=4;i++){ const y=m.t+ih*(1-i/4); s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y}" y2="${y}"/><text class="ax" x="${m.l-8}" y="${y+4}" text-anchor="end">${N(max*i/4)}</text>`; }
  s+="</g>";
  sel.forEach((p,i)=>{ const cx=m.l+step*(i+.5), a=g.get(p)||{o:0,ga:0,c:0}, on=isOn(p);
    s+=`<rect data-hl="${i}" x="${cx-step/2+4}" y="${m.t-22}" width="${step-8}" height="${ih+22}" rx="8" fill="#f4f8fb" style="opacity:0"/>`;
    SER.forEach((se,k)=>{ const v=a[se.k], x=k===0?cx-gap/2-bw:cx+gap/2;
      s+=`<path d="${topBar(x,Y(v),bw,H-m.b-Y(v))}" fill="${se.c}" opacity="${on?1:.28}"/>`;
      s+=`<text x="${x+bw/2}" y="${Y(v)-7}" text-anchor="middle" style="font-size:12px;font-weight:700;fill:${on?"var(--ink)":"var(--mut2)"}">${N(v)}</text>`; });
    s+=`<text x="${cx}" y="${H-m.b+20}" text-anchor="middle" style="font-size:13px;font-weight:${on?700:500};fill:${on?"var(--ink)":"var(--mut2)"}">${pLbl(p)}</text>`;
    const r=ar(a), good=r!=null&&avg!=null&&r>=avg;
    s+=`<rect x="${cx-30}" y="${H-m.b+31}" width="60" height="24" rx="12" fill="${good?"#e3f6ee":"#f1f3f7"}"/><text x="${cx}" y="${H-m.b+47}" text-anchor="middle" style="font-size:12px;font-weight:650;fill:${good?"#0d8a5a":"#3a4354"}">${P(0)(r)}</text>`;
    s+=`<rect class="hit" data-t="${i}" x="${cx-step/2}" y="${m.t-22}" width="${step}" height="${H-m.t+22}"/>`; });
  s+=`<text class="ax" x="${m.l-8}" y="${H-m.b+47}" text-anchor="end">Act. rate</text>`;
  $("#cTrend").innerHTML=s+"</svg>";
  bindTips($("#cTrend"), i=>{ const p=sel[+i], a=g.get(p)||{o:0,ga:0,c:0};
    const rows=[["Orders",N(a.o),HEX[0]],["Gross activations",N(a.ga),HEX[1]],["Activation rate",P(1)(ar(a))],["CPO",C(2)(cpo(a))],["CPGA",C(2)(cpga(a))]];
    if (yoy){ const b=g.get(p-12)||{o:0,ga:0}, f=(x,y)=>{const c=chg(x,y); return c==null?"–":(c>0?"+":"")+(c*100).toFixed(1)+"%";}; rows.push(["Orders vs "+pY(p-12),f(a.o,b.o)],["Activations vs "+pY(p-12),f(a.ga,b.ga)]); }
    return [pFull(p), rows]; });
}

/* ================= chart 2: donut mix ================= */
function mixChart(){
  const ps=S.m, g0=group(r=>r[3], ps), g=new Map(), names={};
  /* Brand SEM, Non-brand & other SEM, Paid Social each get a slice; every other tag goes into "Other tags" */
  g0.forEach((a,i)=>{ const k = i<3 ? i : "o"; const x = g.get(k) || {o:0,ga:0,c:0}; x.o+=a.o; x.ga+=a.ga; x.c+=a.c; g.set(k,x); if (k==="o" && a.ga) (names.o = names.o||[]).push(gcName(i)); });
  const ids=[0,1,2,"o"].filter(i=>(g.get(i)||{}).ga>0);
  const T = ids.reduce((s,i)=>s+g.get(i).ga,0);
  const mName = i => i==="o" ? "Other tags" : gcName(i), mCol = i => i==="o" ? GREY : gcCol(i);
  if (!T){ $("#cMix").innerHTML=`<div class="empty">No activations</div>`; $("#lMix").innerHTML=""; return; }
  const R=90,r=60,cx=100,cy=100; let a0=-Math.PI/2, s=`<svg viewBox="0 0 200 200" role="img" aria-label="Activation mix">`;
  ids.forEach((i,k)=>{ const f=g.get(i).ga/T, a1=a0+f*2*Math.PI, big=f>.5?1:0;
    const pt=(rad,a)=>`${cx+rad*Math.cos(a)},${cy+rad*Math.sin(a)}`;
    const d = f>=.9999 ? `M${cx},${cy-R} A${R},${R} 0 1 1 ${cx-.01},${cy-R} L${cx-.01},${cy-r} A${r},${r} 0 1 0 ${cx},${cy-r} Z`
      : `M${pt(R,a0)} A${R},${R} 0 ${big} 1 ${pt(R,a1)} L${pt(r,a1)} A${r},${r} 0 ${big} 0 ${pt(r,a0)} Z`;
    s+=`<path d="${d}" fill="${mCol(i)}" stroke="#fff" stroke-width="2" data-t="${k}" style="cursor:pointer"/>`; a0=a1; });
  s+=`<text x="100" y="96" text-anchor="middle" style="font-size:22px;font-weight:700;fill:var(--ink)">${N(T)}</text><text x="100" y="116" text-anchor="middle" style="font-size:11px;fill:var(--mut)">gross activations</text></svg>`;
  $("#cMix").innerHTML=s;
  bindTips($("#cMix"), k=>{ const i=ids[+k], a=g.get(i); return [mName(i)+(i==="o"?" ("+names.o.join(", ")+")":""), [["Gross activations",N(a.ga),mCol(i)],["Share",P(1)(a.ga/T)],["Orders",N(a.o)],["Activation rate",P(1)(ar(a))],["CPO",C(2)(cpo(a))],["CPGA",C(2)(cpga(a))]]]; });
  $("#lMix").innerHTML = ids.map(i=>{ const a=g.get(i); return `<div class="it"><i class="sw" style="background:${mCol(i)}"></i><span class="n" ${i==="o"?`title="${esc(names.o.join(", "))}"`:""}>${esc(mName(i))}</span><span class="p">${P(0)(a.ga/T)}</span><span class="s">${N(a.o)} orders · ${N(a.ga)} GAs · ${P(0)(ar(a))} rate${a.c?`<br>CPO ${C(0)(cpo(a))} · CPGA ${C(0)(cpga(a))}`:""}</span></div>`; }).join("");
}

/* ================= chart 3: CPGA and CPO by month (one $ axis) ================= */
function cpgaChart(){
  const sel=M.periods.filter(p=>pY(p)===S.year), g=group(r=>r[0], new Set(sel)), T=total(S.m);
  const SER=[{n:"CPGA",f:cpga,c:HEX[0],up:true},{n:"CPO",f:cpo,c:HEX[1],up:false}];
  SER.forEach(se=>se.v=sel.map(p=>se.f(g.get(p)||{c:0})));
  const ok=SER.flatMap(se=>se.v).filter(x=>x!=null);
  const cs = D.costSrc || {}, rng = ps => { ps = (ps||[]).filter(p=>pY(p)===S.year); return !ps.length ? "" : ps.length===1 ? pLbl(ps[0]) : pLbl(ps[0])+"–"+pLbl(ps[ps.length-1]); };
  const srcNote = (cs.targets||[]).some(p=>pY(p)===S.year) ? `<span style="color:var(--mut)">Cost: ${[rng(cs.combined) && "Combined BOFU-TOFU ("+rng(cs.combined)+")", "BOFU-Targets ("+rng(cs.targets)+")"].filter(Boolean).join(" · ")}</span>` : "";
  $("#lgCost").innerHTML = SER.map(se=>`<span><i class="sw" style="background:${se.c}"></i>${se.n}</span>`).join("") + srcNote + `<span style="margin-left:auto;color:var(--mut)">Selection: CPGA <b style="color:var(--ink)">${C(2)(cpga(T))}</b> · CPO <b style="color:var(--ink)">${C(2)(cpo(T))}</b></span>`;
  if (!ok.length){ $("#cCpga").innerHTML=`<div class="empty">No cost data for this selection, so CPGA and CPO can't be calculated.<br>Cost comes from the Combined BOFU-TOFU tab, or the Cost column of BOFU-Targets for months Combined does not cover.</div>`; return; }
  const W=Math.max(640,$("#cCpga").clientWidth||1100),H=300,m={l:56,r:16,t:30,b:30}, iw=W-m.l-m.r, ih=H-m.t-m.b, pad=30;
  const max=nice(Math.max(...ok)*1.15), X=i=>sel.length>1?m.l+pad+(iw-2*pad)*i/(sel.length-1):m.l+iw/2, Y=x=>m.t+ih*(1-x/max);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="CPGA and CPO by month"><g class="grid">`;
  for(let i=0;i<=4;i++){ const y=m.t+ih*(1-i/4); s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y}" y2="${y}"/><text class="ax" x="${m.l-8}" y="${y+4}" text-anchor="end">${C(0)(max*i/4)}</text>`; }
  s+="</g>";
  sel.forEach((p,i)=>{ const on=S.m.has(p); s+=`<line data-hl="${i}" x1="${X(i)}" x2="${X(i)}" y1="${m.t}" y2="${H-m.b}" stroke="#9aa1b1" stroke-dasharray="3 3" style="opacity:0"/><text x="${X(i)}" y="${H-8}" text-anchor="middle" style="font-size:12px;font-weight:${on?700:500};fill:${on?"var(--ink)":"var(--mut2)"}">${pLbl(p)}</text>`; });
  SER.forEach(se=>{ let d="",pen=false; se.v.forEach((x,i)=>{ if(x==null){pen=false;return;} d+=(pen?"L":"M")+X(i)+","+Y(x); pen=true; });
    s+=`<path d="${d}" fill="none" stroke="${se.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; });
  SER.forEach(se=>se.v.forEach((x,i)=>{ if(x==null) return; const on=S.m.has(sel[i]);
    s+=`<circle cx="${X(i)}" cy="${Y(x)}" r="${on?5.5:4}" fill="${se.c}" fill-opacity="${on?1:.35}" stroke="#fff" stroke-width="2"/>`;
    s+=`<text x="${X(i)}" y="${se.up?Y(x)-11:Y(x)+20}" text-anchor="middle" style="font-size:11.5px;font-weight:700;fill:${on?"var(--ink)":"var(--mut2)"}">${C(0)(x)}</text>`; }));
  const hw = sel.length>1 ? (iw-2*pad)/(sel.length-1) : iw;
  sel.forEach((p,i)=> s+=`<rect class="hit" data-t="${i}" x="${X(i)-hw/2}" y="${m.t}" width="${hw}" height="${ih+m.b}"/>`);
  $("#cCpga").innerHTML = s+"</svg>";
  bindTips($("#cCpga"), i=>{ const a=g.get(sel[+i])||{o:0,ga:0,c:0}; return [pFull(sel[+i]), [["CPGA",C(2)(cpga(a)),HEX[0]],["CPO",C(2)(cpo(a)),HEX[1]],["Cost",C(0)(a.c)],["Orders",N(a.o)],["Gross activations",N(a.ga)]]]; });
}

/* ================= KPIs ================= */
function kpis(){
  const a=total(S.m), cmp=compare(), b=cmp?total(cmp.ps):null, sh=cmp?cmp.short:"", bc=b&&b.c;
  const K = {
    ga:["Gross activations",N(a.ga),b&&chip(chg(a.ga,b.ga),1),b?`${sh}: <b>${N(b.ga)}</b>`:`from <b>${N(a.o)}</b> orders`,1],
    ord:["Orders",N(a.o),b&&chip(chg(a.o,b.o),1),b?`${sh}: <b>${N(b.o)}</b>`:"paid-attributed orders"],
    ar:["Activation rate",P(1)(ar(a)),b&&chip(chg(ar(a),ar(b)),1),b?`${sh}: <b>${P(1)(ar(b))}</b>`:"gross activations ÷ orders"],
    cpga:["CPGA",C(2)(cpga(a)),bc&&chip(chg(cpga(a),cpga(b)),-1),bc?`${sh}: <b>${C(2)(cpga(b))}</b>`:"cost ÷ gross activations"],
    cpo:["CPO",C(2)(cpo(a)),bc&&chip(chg(cpo(a),cpo(b)),-1),bc?`${sh}: <b>${C(2)(cpo(b))}</b>`:"cost ÷ orders"],
    cost:["Cost",a.c?C(0)(a.c):"–",bc&&chip(chg(a.c,b.c),0),bc?`${sh}: <b>${C(0)(b.c)}</b>`:"media cost"]
  };
  $("#kpis").innerHTML = Object.entries(K).map(([k,x])=>`<div class="card kpi w ${x[4]?"hero":""}" data-w="k-${k}">${ctrl()}<div class="t"><span>${x[0]}</span>${x[2]||""}</div><div class="v">${x[1]}</div><div class="c">${x[3]}</div></div>`).join("");
}

/* ================= tables (fixed rows: the set only changes with the year, not the month) ================= */
const Z = {o:0,ga:0,c:0};
function table(el, rows, title, keyFn, opt={}){
  const cmp=compare(), prev=cmp?group(keyFn,cmp.ps):null;
  const T=rows.reduce((t,r)=>({o:t.o+r.a.o,ga:t.ga+r.a.ga,c:t.c+r.a.c}),{o:0,ga:0,c:0}), mx=Math.max(...rows.map(r=>r.a.ga),1);
  const dash='<span class="muted">–</span>', money=(v,a,f)=>a.c&&v!=null?f(v):dash;
  let h=`<table class="${opt.fixed?"fx":""}"><thead><tr><th>${title}</th>${opt.extra?`<th class="l">${opt.extra[0]}</th>`:""}<th>Orders</th><th>${opt.short?"GAs":"Gross activations"}</th>${cmp?`<th>GAs ${cmp.short}</th>`:""}<th>${opt.short?"Act. rate":"Activation rate"}</th><th>CPO</th><th>CPGA</th><th>Cost</th></tr></thead><tbody>`;
  rows.forEach(r=>{ const p=prev&&(r.keys?r.keys.reduce((t,k)=>{const x=prev.get(k)||Z; return {o:t.o+x.o,ga:t.ga+x.ga,c:t.c+x.c};},Z):prev.get(r.k)), none=!r.a.o&&!r.a.c;
    h+=`<tr${none?' style="color:var(--mut2)"':""}><td><span class="nm">${r.c?`<i class="sw" style="background:${r.c}"></i>`:""}${esc(r.l)}</span></td>${opt.extra?`<td class="l"><span class="tag">${opt.extra[1](r)}</span></td>`:""}
    <td>${N(r.a.o)}</td><td><div class="mini"><b>${N(r.a.ga)}</b><span class="trk"><i style="width:${r.a.ga/mx*100}%;background:${r.c||"var(--pri)"}"></i></span></div></td>
    ${cmp?`<td>${p&&p.ga?chip(chg(r.a.ga,p.ga),1):dash}</td>`:""}
    <td>${r.a.o?P(1)(ar(r.a)):dash}</td><td>${money(cpo(r.a),r.a,C(2))}</td><td>${money(cpga(r.a),r.a,C(2))}</td><td>${r.a.c?C(0)(r.a.c):dash}</td></tr>`; });
  const pt = prev ? [...prev.values()].reduce((t,a)=>t+a.ga,0) : 0;
  h+=`<tr class="tot"><td>Total</td>${opt.extra?"<td></td>":""}<td>${N(T.o)}</td><td>${N(T.ga)}</td>${cmp?`<td>${chip(chg(T.ga,pt),1)}</td>`:""}<td>${P(1)(ar(T))}</td><td>${C(2)(cpo(T))}</td><td>${C(2)(cpga(T))}</td><td>${T.c?C(0)(T.c):"–"}</td></tr></tbody></table>`;
  el.innerHTML=h;
}
function yearSet(){ return new Set(M.periods.filter(p=>pY(p)===S.year)); }
function tables(){
  const g1=group(r=>r[3],S.m);
  const g1y=group(r=>r[3],yearSet());
  const gcRows=M.gcs.map((_,i)=>i).filter(i=>i<3 || (g1y.get(i)||Z).o || (g1y.get(i)||Z).c).sort((a,b)=>(a<3||b<3) ? a-b : (g1y.get(b)||Z).ga-(g1y.get(a)||Z).ga);
  table($("#tGc"), gcRows.map(i=>({k:i,l:gcName(i),c:gcCol(i),a:g1.get(i)||Z})), "Growth channel", r=>r[3], {fixed:true, short:true});
  const g2=group(r=>r[2],S.m), gy=group(r=>r[2],yearSet());
  const chRows=[0,1,2,3,4].concat(gy.has(5)?[5]:[]).filter(i=>S.ch<0||i===S.ch);
  table($("#tCh"), chRows.map(i=>({k:i,l:CHANS[i],c:chCol(i),a:g2.get(i)||Z})), "Channel", r=>r[2], {fixed:true});
  const g3=group(r=>r[1],S.m), g3y=group(r=>r[1],yearSet()), chOf={}; [...M.rows,...M.cost].forEach(r=>{ if(chOf[r[1]]==null) chOf[r[1]]=r[2]; });
  let base=[...g3y.keys()].filter(i=>g3y.get(i).o||g3y.get(i).c).sort((a,b)=>g3y.get(b).ga-g3y.get(a).ga||g3y.get(b).c-g3y.get(a).c);
  const small=base.filter(i=>g3y.get(i).ga<10 && !g3y.get(i).c);
  let cr=base.filter(i=>!(small.length>1&&small.includes(i))).map(i=>({k:i,l:catName(i),a:g3.get(i)||Z}));
  if (small.length>1) cr.push({k:"other",keys:small,l:`Other (${small.length} small categories)`,a:small.reduce((t,i)=>{const x=g3.get(i)||Z; return {o:t.o+x.o,ga:t.ga+x.ga,c:t.c+x.c};},Z),tip:small.map(catName).join(", ")});
  table($("#tCat"), cr, "Category", r=>r[1], {extra:["Channel", r=>r.k==="other"?`<span class="muted" title="${esc(r.tip)}">Mixed</span>`:`<i class="sw" style="background:${chCol(chOf[r.k])}"></i>${CHANS[chOf[r.k]]}`]});
}
function campTable(){
  const agg=new Map(), hasCC=M.ccost.length>0;
  for (const r of M.rows) if (pass(r,S.m) && (S.ccat<0||r[1]===S.ccat)) { let a=agg.get(r[4]); if(!a) agg.set(r[4],a={k:r[4],o:0,ga:0,c:0,cat:{},ch:{}}); a.o+=r[5]; a.ga+=r[6]; a.cat[r[1]]=(a.cat[r[1]]||0)+r[5]; a.ch[r[2]]=(a.ch[r[2]]||0)+r[5]; }
  for (const r of M.ccost) if (S.m.has(r[0]) && agg.has(r[1])) agg.get(r[1]).c += r[2];
  const top=o=>+Object.entries(o).sort((a,b)=>b[1]-a[1])[0][0];
  let list=[...agg.values()].map(a=>({...a,name:D.camps[a.k],c1:top(a.cat),c2:top(a.ch)})).sort((a,b)=>b.ga-a.ga||b.o-a.o);
  const T=list.reduce((s,a)=>s+a.ga,0);
  if (S.cq) list=list.filter(a=>a.name.toLowerCase().includes(S.cq));
  const view = S.all ? list : list.slice(0,10), mx=Math.max(...list.map(a=>a.ga),1);
  const nc = `<span class="muted" title="No matching campaign in the Combined BOFU-TOFU tab for this period">–</span>`;
  let h=`<table><thead><tr><th>#</th><th class="l">Campaign</th><th class="l">Category</th><th class="l">Channel</th><th>Orders</th><th>Gross activations</th><th>Activation rate</th><th>CPO</th><th>CPGA</th><th>Share of activations</th></tr></thead><tbody>`;
  view.forEach((a,i)=>{ h+=`<tr><td class="muted">${i+1}</td><td class="l camp" title="${esc(a.name)}">${esc(a.name)}</td><td class="l"><span class="tag">${esc(catName(a.c1))}</span></td><td class="l"><span class="tag"><i class="sw" style="background:${chCol(a.c2)}"></i>${CHANS[a.c2]}</span></td>
    <td>${N(a.o)}</td><td><div class="mini"><b>${N(a.ga)}</b><span class="trk"><i style="width:${a.ga/mx*100}%"></i></span></div></td><td>${P(1)(div(a.ga,a.o))}</td>
    <td>${a.c?C(2)(cpo(a)):nc}</td><td>${a.c&&a.ga?C(2)(cpga(a)):nc}</td><td>${P(1)(div(a.ga,T))}</td></tr>`; });
  if(!view.length) h+=`<tr><td colspan="10" class="muted">No campaigns match.</td></tr>`;
  $("#tCamp").innerHTML=h+"</tbody></table>";
  $("#campsub").textContent = (S.all ? "all campaigns" : "top 10 campaigns") + " by gross activations" + (hasCC ? "" : " · CPO/CPGA need the Combined BOFU-TOFU tab");
  $("#cInfo").textContent = `${view.length} of ${list.length} campaigns`;
  $("#cMore").textContent = S.all ? "Show top 10" : "Show all campaigns"; $("#cMore").style.display = list.length>10?"":"none";
  const used=[...new Set(M.rows.filter(r=>pass(r,S.m)).map(r=>r[1]))];
  $("#cCat").innerHTML=`<option value="-1">All categories</option>`+used.map(i=>`<option value="${i}" ${S.ccat===i?"selected":""}>${esc(catName(i))}</option>`).join("");
}
$("#cQ").oninput=e=>{ S.cq=e.target.value.trim().toLowerCase(); campTable(); };
$("#cCat").onchange=e=>{ S.ccat=+e.target.value; campTable(); };
$("#cMore").onclick=()=>{ S.all=!S.all; campTable(); };

/* ================= customise layout: drag + per-card lock ================= */
const OK="circles_activation_layout_v5";
let MEM={};
const lay = () => { try { return JSON.parse(localStorage.getItem(OK)||"{}"); } catch(e){ return MEM; } };
const laySave = o => { MEM=o; try { localStorage.setItem(OK, JSON.stringify(o)); } catch(e){} };
const ICON_GRIP = `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="6" r="1.8"/><circle cx="16" cy="6" r="1.8"/><circle cx="8" cy="12" r="1.8"/><circle cx="16" cy="12" r="1.8"/><circle cx="8" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/></svg>`;
const ICON_LOCK = o => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="${o?"M8 11V7a4 4 0 018 0":"M8 11V7a4 4 0 017.5-2"}"/></svg>`;
const ctrl = () => `<button class="lock" title="Lock this card in place">${ICON_LOCK(1)}</button><span class="grip" title="Drag to move">${ICON_GRIP}</span>`;
function applyLayout(){
  const o=lay(), locks=new Set(o.locked||[]);
  document.querySelectorAll("[data-dz]").forEach(z=>{ (o[z.dataset.dz]||[]).forEach(id=>{ const el=z.querySelector(`:scope > [data-w="${id}"]`); if(el) z.appendChild(el); }); });
  document.querySelectorAll("[data-dz] > .w").forEach(el=>{ if(!el.querySelector(":scope > .grip")) el.insertAdjacentHTML("afterbegin", ctrl());
    const L=locks.has(el.dataset.w); el.classList.toggle("locked",L); el.draggable = S.edit && !L;
    const b=el.querySelector(":scope > .lock"); b.classList.toggle("on",L); b.innerHTML=ICON_LOCK(L); b.title = L ? "Unlock this card" : "Lock this card in place"; });
  $("#root").classList.toggle("editing", S.edit);
  $("#tbar").innerHTML = (S.edit
    ? `<span class="edit-hint">Drag cards to rearrange · click the lock to pin a card</span><button class="btn" data-act="reset">Reset</button><button class="btn pri" data-act="done">Lock layout</button>`
    : `<button class="btn" data-act="edit">${ICON_LOCK(0)}Customise layout</button>`);
}
function captureLayout(){ const o=lay(); document.querySelectorAll("[data-dz]").forEach(z=>o[z.dataset.dz]=[...z.querySelectorAll(":scope > .w")].map(el=>el.dataset.w)); o.locked=[...document.querySelectorAll("[data-dz] > .w.locked")].map(el=>el.dataset.w); laySave(o); }
document.addEventListener("click", e=>{
  const lk=e.target.closest(".lock"); if (lk && S.edit){ const w=lk.closest(".w"); w.classList.toggle("locked"); captureLayout(); applyLayout(); return; }
  const b=e.target.closest("[data-act]"); if(!b) return;
  if (b.dataset.act==="edit"){ S.edit=true; applyLayout(); }
  if (b.dataset.act==="done"){ captureLayout(); S.edit=false; applyLayout(); }
  if (b.dataset.act==="reset"){ laySave({}); location.reload(); }
  if (b.dataset.act==="data") dataMenu(b);
});
let dragEl=null;
document.addEventListener("dragstart", e=>{ const w=e.target.closest?.("[data-dz] > .w"); if(!S.edit||!w||w.classList.contains("locked")) return; dragEl=w; w.classList.add("dragging"); e.dataTransfer.effectAllowed="move"; try{ e.dataTransfer.setData("text/plain", w.dataset.w); }catch(err){} });
document.addEventListener("dragend", ()=>{ if(dragEl){ dragEl.classList.remove("dragging"); captureLayout(); } dragEl=null; });
document.addEventListener("dragover", e=>{
  if(!dragEl) return; const z=dragEl.parentElement, over=e.target.closest?.("[data-dz] > .w");
  if(!over||over===dragEl||over.parentElement!==z||over.classList.contains("locked")){ if(e.target.closest?.("[data-dz]")===z) e.preventDefault(); return; }
  e.preventDefault();
  const r=over.getBoundingClientRect(), after = e.clientY > r.bottom-4 || (e.clientY>=r.top && e.clientX > r.left+r.width/2);
  /* locked cards keep their slot: move only the unlocked cards around them */
  const kids=[...z.children], locked=kids.map((c,i)=>c.classList.contains("locked")?[i,c]:null).filter(Boolean);
  const first=kids.map(c=>[c,c.getBoundingClientRect()]);
  z.insertBefore(dragEl, after?over.nextSibling:over);
  locked.forEach(([i,c])=>{ const now=[...z.children]; if(now[i]!==c) z.insertBefore(c, now.filter(x=>x!==c)[i]||null); });
  first.forEach(([c,b])=>{ const a=c.getBoundingClientRect(), dx=b.left-a.left, dy=b.top-a.top; if(!dx&&!dy) return; c.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:"none"}],{duration:220,easing:"cubic-bezier(.22,.8,.26,1)"}); });
});
document.addEventListener("drop", e=>{ if(dragEl) e.preventDefault(); });

/* ================= data loading (new CSVs, e.g. 2025) ================= */
function dataMenu(btn){
  let m=$("#dmenu"); if(m){ m.remove(); return; }
  m=document.createElement("div"); m.id="dmenu"; m.className="card";
  m.style.cssText="position:fixed;z-index:80;width:320px;padding:14px;display:flex;flex-direction:column;gap:8px";
  const r=btn.getBoundingClientRect(); m.style.top=(r.bottom+8)+"px"; m.style.right=(innerWidth-r.right)+"px";
  m.innerHTML=`<div style="font-weight:700">Data</div><div style="font-size:12px;color:var(--mut)">Currently: ${esc(D.src)} · ${M.years.join(", ")}</div>
    <button class="btn" id="bAct">Load activations CSV (any year)</button><div style="font-size:11.5px;color:var(--mut)">Same columns as the monthly activations export. Rows are merged; a month already loaded is replaced.</div>
    <button class="btn" id="bCost">Load cost CSV</button><div style="font-size:11.5px;color:var(--mut)">Columns: DATE, COST, plus Campaign Category and/or Campaign. Category cost drives CPO/CPGA in charts and tables; campaign cost fills the campaign table.</div>`;
  document.body.appendChild(m);
  $("#bAct").onclick=()=>$("#upAct").click(); $("#bCost").onclick=()=>$("#upCost").click();
  setTimeout(()=>document.addEventListener("click", function h(e){ if(!m.contains(e.target)&&e.target!==btn){ m.remove(); document.removeEventListener("click",h); } }),0);
}
function parseCSV(t){ const out=[]; let row=[],f="",q=false; for(let i=0;i<t.length;i++){ const c=t[i]; if(q){ if(c==='"'){ if(t[i+1]==='"'){f+='"';i++;} else q=false; } else f+=c; } else if(c==='"') q=true; else if(c===','){row.push(f);f="";} else if(c==='\n'||c==='\r'){ if(c==='\r'&&t[i+1]==='\n') i++; row.push(f); f=""; if(row.length>1||row[0]!=="") out.push(row); row=[]; } else f+=c; } if(f!==""||row.length){ row.push(f); out.push(row); } return out; }
function toP(s){ s=String(s).trim(); let y,m; let a=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if(a){y=+a[1];m=+a[2];} else { a=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if(!a) return null; y=+a[3]; if(y<100) y+=2000; m=+a[1]; if(m>12){ m=+a[2]; } } return y*12+m-1; }
const col=(h,...names)=>{ const H=h.map(x=>x.trim().toLowerCase()); for(const n of names){ const i=H.indexOf(n.toLowerCase()); if(i>=0) return i; } return -1; };
function loadAct(text){
  const t=parseCSV(text), h=t[0], iD=col(h,"DATE"), iC=col(h,"Campaign Category"), iS=col(h,"SESSION_SOURCE_MEDIUM"), iG=col(h,"GROWTH_CHANNEL_TAGGING"), iN=col(h,"SESSION_CAMPAIGN_NAME"), iA=col(h,"ACTIVATION_FLAG");
  if([iD,iC,iS,iG,iN,iA].some(i=>i<0)) return alert("Missing columns. Need DATE, Campaign Category, SESSION_SOURCE_MEDIUM, SESSION_CAMPAIGN_NAME, ACTIVATION_FLAG, GROWTH_CHANNEL_TAGGING.");
  const idx=(arr,v)=>{ let i=arr.indexOf(v); if(i<0){ arr.push(v); i=arr.length-1; } return i; };
  const agg=new Map(), newP=new Set();
  for(const r of t.slice(1)){ const p=toP(r[iD]); if(p==null) continue; newP.add(p);
    const k=[p, idx(D.cats, r[iC]||"Unmapped"), idx(D.srcs, (r[iS]||"").split("/")[0].trim().toLowerCase()), idx(D.gcs, r[iG]||"Others"), idx(D.camps, r[iN]||"(not set)")].join("|");
    const a=agg.get(k)||[0,0]; a[0]++; a[1]+= (+r[iA]===1?1:0); agg.set(k,a); }
  D.rows = D.rows.filter(r=>!newP.has(r[0])).concat([...agg].map(([k,a])=>k.split("|").map(Number).concat(a)));
  D.src = "Loaded CSV"; afterLoad(Math.max(...[...newP].map(pY)));
}
function loadCost(text){
  const t=parseCSV(text), h=t[0], iD=col(h,"DATE","Day","Date"), iC=col(h,"Campaign Category","Category"), iN=col(h,"Campaign","Campaign Name","SESSION_CAMPAIGN_NAME"), iV=col(h,"COST","Cost","Spend");
  if(iD<0||iV<0||(iC<0&&iN<0)) return alert("Missing columns. Need DATE, COST and Campaign Category and/or Campaign.");
  const ca=new Map(), cn=new Map(), pc=new Set(), pn=new Set();
  for(const r of t.slice(1)){ const p=toP(r[iD]); if(p==null) continue; const v=parseFloat(String(r[iV]).replace(/[$,]/g,""))||0;
    if(iC>=0){ pc.add(p); const k=p+"|"+r[iC]; ca.set(k,(ca.get(k)||0)+v); }
    if(iN>=0){ pn.add(p); const k=p+"|"+r[iN]; cn.set(k,(cn.get(k)||0)+v); } }
  const split=k=>{ const i=k.indexOf("|"); return [+k.slice(0,i), k.slice(i+1)]; };
  if(iC>=0) D.cost = D.cost.filter(r=>!pc.has(r[0])).concat([...ca].map(([k,v])=>[...split(k),v]));
  if(iN>=0) D.ccost = (D.ccost||[]).filter(r=>!pn.has(r[0])).concat([...cn].map(([k,v])=>[...split(k),v]));
  afterLoad(S.year);
}
function afterLoad(y){ build(); S.year = M.years.includes(y)?y:M.years[M.years.length-1]; S.m=new Set(M.periods.filter(p=>pY(p)===S.year)); $("#dmenu")?.remove(); render(); }
if($("#upAct")) $("#upAct").onchange=e=>{ const f=e.target.files[0]; if(f) f.text().then(loadAct); e.target.value=""; };
if($("#upCost")) $("#upCost").onchange=e=>{ const f=e.target.files[0]; if(f) f.text().then(loadCost); e.target.value=""; };

/* ================= side navigation: overview + campaign categories (same as the other views) ================= */
const CAT_ORDER = ["Brand Search","Generic","Google Competitors","PMax","DSA","Demand Gen","Meta","Bing","TikTok","Taboola"];
const ICON_OV = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`;
/* campaign categories in the selected year (same list and order for the side menu and the filter) */
function catList(){
  const ys=yearSet(), sel=new Set(), inYear=new Set();
  for (const r of M.rows) if (ys.has(r[0]) && (r[5]||r[6])) { inYear.add(r[1]); if (S.m.has(r[0])) sel.add(r[1]); }
  for (const r of M.cost) if (ys.has(r[0]) && r[4]) { inYear.add(r[1]); if (S.m.has(r[0])) sel.add(r[1]); }
  const rank = i => { const k=CAT_ORDER.indexOf(M.cats[i]); return k<0 ? 99 : k; };
  return {sel, list:[...inYear].sort((a,b)=>rank(a)-rank(b) || M.cats[a].localeCompare(M.cats[b]))};
}
function sideNav(){
  const {sel, list} = catList();
  $("#nav").innerHTML = `<div class="grp">Reports</div><a data-cat="-1" class="${S.cat<0?"on":""}">${ICON_OV}Activation overview</a>
    <div class="grp">Campaign categories</div>` +
    list.map(i => `<a data-cat="${i}" class="${S.cat===i?"on":""} ${sel.has(i)?"":"off"}" ${sel.has(i)?"":'title="No activity in the selected months"'}>${esc(M.cats[i])}</a>`).join("");
  $("#ttl").textContent = S.cat<0 ? "Activation Overview" : M.cats[S.cat] + " · Activation";
}
$("#nav").onclick = e => { const a=e.target.closest("a[data-cat]"); if(!a) return; S.cat=+a.dataset.cat; S.ccat=-1; render(); scrollTo({top:0}); };
function sideFoot(){ const ps=M.periods; $("#sfoot").innerHTML = `Data: ${pFull(ps[0])} – ${pFull(ps[ps.length-1])}<br>Source: ${esc(D.src)}`; }

/* ================= render ================= */
function render(){ if (S.cat>=0 && !yearSet().size) S.cat=-1; sideNav(); sideFoot(); renderFilters(); kpis(); trendChart(); mixChart(); cpgaChart(); tables(); campTable(); applyLayout(); }
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { trendChart(); cpgaChart(); }, 150); });
window.__start = () => { build(); initState(); render(); document.body.classList.remove("booting"); };
