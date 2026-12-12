/* =========================================================================
   VIEWS: to add a view later, put its page in public/views/ and add one entry here.
   The views share one copy of the sheet data (window.__sheetCache), so the sheet is read once.
   ========================================================================= */
window.__sheetCache = window.__sheetCache || {};   /* an exported file arrives with the sheet data already in here */
const HOME = "overview";   /* page the hub opens on, e.g. "overview" or "activation" */
const VIEWS = [
  {id:"daily", src:"views/daily.html", expose:["SECS","mFirst","mKey","LAST","compareFor","valR","tgtR","meta","MONF","pd"],   label:"Daily",   desc:"Day-level tracking against the monthly targets and pacing.", items:["Any date range, with or without a comparison","Month pacing and daily breakdown","Campaign category pages and commentary"],
   hide:".A .side .brand{display:none!important}.A .side{padding-top:14px}",
   icon:`<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>`},
  {id:"weekly", src:"views/weekly.html", expose:["weeks","lf","agg","sgAgg","M"],  label:"Weekly",  desc:"Week-on-week deep dive in the weekly sheet format.", items:["Any week vs previous, same week last month or any week","Target vs achieved by campaign category","Commentary saved per comparison"],
   hide:".A .side .brand{display:none!important}.A .side{padding-top:14px}",
   icon:`<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>`},
  {id:"monthly", src:"views/monthly.html", expose:["SECS","mFirst","mKey","LAST","compareFor","valR","tgtR","meta","MONF","pd"], label:"Monthly", desc:"Month-on-month view of the same tracker data.", items:["Whole months vs previous month or any month","Month pacing and monthly breakdown"],
   hide:".A .side .brand{display:none!important}.A .side{padding-top:14px}",
   icon:`<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M7 13h3M14 13h3M7 17h3"/>`},
  {id:"activation", src:"views/activation.html", expose:["M","total","pFull","ar","cpga","S","gcName"], label:"Activation", desc:"Orders, gross activations, CPO and CPGA.", items:["Orders and activations by month, CPGA and CPO trend","Growth channel, channel and category scorecards","Campaign-level CPO and CPGA"],
   hide:".A .side .brand{display:none!important}.A .side{padding-top:14px}.hlogo{display:none!important}",
   icon:`<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>`}
];
const SOON = {label:"More views", desc:"Further views will be added here."};

const $ = s => document.querySelector(s);
const esc = s => String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
const N = v => v==null||!isFinite(v) ? "–" : Math.round(v).toLocaleString("en-US");
const C = dp => v => v==null||!isFinite(v) ? "–" : "$"+v.toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const P = dp => v => v==null||!isFinite(v) ? "–" : (v*100).toFixed(dp)+"%";
const chg = (a,b) => (a==null||b==null||!b) ? null : (a-b)/b;
const chip = (d,dir) => { if (d==null||!isFinite(d)) return ""; const c = (!dir||Math.abs(d)<0.0005) ? "neu" : d*dir>0 ? "pos" : "neg"; return `<span class="chip ${c}">${d>0?"+":""}${(d*100).toFixed(1)}%</span>`; };
const icon = p => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;

/* ---------- loading the views ---------- */
/* Each view is drawn into its own shadow root inside the hub page, so its styles stay inside it.
   Its markup, styles and script come from its page in views/ (or from the exported file). */
const handles = {};
const textOf = u => fetch(u, {cache:"no-store"}).then(r => { if (!r.ok) throw new Error(u + " (" + r.status + ")"); return r.text(); });
async function viewAssets(v){
  if (window.__EXPORT && window.__EXPORT.views[v.id]) return window.__EXPORT.views[v.id];
  const base = v.src.replace(/[^/]*$/, "");
  const doc = new DOMParser().parseFromString(await textOf(v.src), "text/html");
  const css = [...doc.querySelectorAll("style")].map(s => s.textContent).join("\n");
  const links = [...doc.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute("href")).filter(h => /^https?:/.test(h));
  let cfg = {};
  for (const s of doc.querySelectorAll("script:not([src])")){ const m = s.textContent.match(/window\.VIEW\s*=\s*(\{[\s\S]*?\});/); if (m) cfg = new Function("return " + m[1])(); }
  const scripts = {};
  for (const name of cfg.scripts || []) scripts[name] = await textOf(base + name);
  doc.body.querySelectorAll("script").forEach(s => s.remove());        /* read the config first; the markup is what is left */
  const body = doc.body.innerHTML;                                    /* the page's own markup (filters, #app) */
  return {css, links, cfg, scripts, body};
}
/* what a view's script sees as `document`: queries and listeners stay inside the view; everything else is the real document */
function viewDoc(root, body){
  const real = document;
  const own = {
    getElementById: id => root.getElementById(id),
    querySelector: s => root.querySelector(s),
    querySelectorAll: s => root.querySelectorAll(s),
    addEventListener: (t, f, o) => root.addEventListener(t, f, o),
    removeEventListener: (t, f, o) => root.removeEventListener(t, f, o),
    body, head: body
  };
  return new Proxy({}, { get: (_, p) => p in own ? own[p] : (typeof real[p] === "function" ? real[p].bind(real) : real[p]) });
}
function load(id){
  if (handles[id]) return handles[id];
  const v = VIEWS.find(x => x.id===id);
  const pane = document.createElement("section"); pane.className = "pane"; pane.id = "p-"+id;
  $("#stage").appendChild(pane);
  const root = pane.attachShadow({mode:"open"});
  root.innerHTML = `<div class="vbody booting" id="vbody"><div id="app"></div></div>`;
  handles[id] = (async () => {
    try {
      const a = await viewAssets(v);
      /* the view's page used body/html/:root for its own styles: point them at the wrapper inside the shadow root */
      const css = a.css.replace(/(^|[\s,}])(:root|html)(?=[\s,{.:\[#>+~)]|$)/g, "$1:host")
                       .replace(/(^|[\s,}])body(?=[\s,{.:\[#>+~)]|$)/g, "$1.vbody");
      root.innerHTML = a.links.map(h => `<link rel="stylesheet" href="${esc(h)}">`).join("")
        + `<style>${css}</style><style>${v.hide || ""}${PRINT_CSS}</style>`
        + `<div class="vbody booting" id="vbody">${a.body}</div>`;
      if (!root.getElementById("app")) root.getElementById("vbody").insertAdjacentHTML("afterbegin", `<div id="app"></div>`);
      const api = await window.__runView(a.cfg, root.getElementById("app"), a.scripts, v.expose, viewDoc(root, root.getElementById("vbody")));
      root.getElementById("vbody").classList.remove("booting");
      return api;
    } catch(e){
      root.innerHTML = `<div style="max-width:760px;margin:80px auto;padding:28px 32px;background:#fff;border:1px solid #e6e9ef;border-radius:12px;font:14px/1.6 Satoshi,Inter,Segoe UI,sans-serif;color:#d0342c">Could not load the ${esc(v.label)} view: ${esc(e.message)}</div>`;
      throw e;
    }
  })();
  return handles[id];
}
/* evaluate an expression against a view's exposed values (live getters), e.g. "SECS[0]" */
function evalIn(id, expr){
  return load(id).then(api => { try { return JSON.parse(new Function("__A", "with (__A) { return (" + expr + "); }")(api)); } catch(e){ console.warn(id, e); return null; } }, e => { console.warn(id, e); return null; });
}

/* ---------- navigation ---------- */
function navHtml(cur){
  const vb = v => `<button data-go="${v.id}" class="${cur===v.id?"on":""}">${icon(v.icon)}${esc(v.label)}</button>`;
  return VIEWS.filter(v => v.id===HOME).map(vb).join("") + `<button data-go="overview" class="${cur==="overview"?"on":""}">${icon(`<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>`)}Overview</button>` +
    VIEWS.filter(v => v.id!==HOME).map(vb).join("") +
    `<button class="soon" disabled title="${esc(SOON.desc)}">${icon(`<path d="M12 5v14M5 12h14"/>`)}${esc(SOON.label)}</button>`;
}
function go(id){
  if (id!=="overview" && !VIEWS.some(v => v.id===id)) id = HOME;
  $("#nav").innerHTML = navHtml(id);
  document.querySelectorAll(".pane").forEach(p => p.classList.remove("on"));
  if (id==="overview"){ $("#ov").classList.add("on"); }
  else { load(id); $("#p-"+id).classList.add("on"); }
  if (location.hash.slice(1)!==id) history.replaceState(null, "", "#"+id);
}
document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b){ go(b.dataset.go); } });
window.addEventListener("hashchange", () => go(location.hash.slice(1) || HOME));

/* ---------- overview ---------- */
const sk = `<span class="sk"></span>`;
function tile(label, v, sub, d, dir, prog){
  return `<div class="tile"><div class="t"><span>${label}</span>${d==null?"":chip(d,dir)}</div><div class="v">${v}</div><div class="c">${sub||"&nbsp;"}</div>${prog!=null?`<div class="bar2"><i class="${prog>=1?"over":prog<0.9?"low":""}" style="width:${Math.min(100,prog*100).toFixed(1)}%"></i></div>`:""}</div>`;
}
function ovShell(){
  $("#ov").innerHTML = `<div class="ovw">
    <div class="hero fade"><div><h1>Overview</h1><p>Headline numbers from each view. Open a view for the full detail.</p></div></div>
    <div class="card fade" id="ovMonth"><div class="sec-h"><h3>This month to date</h3><span class="sub" id="ovMonthSub">Loading…</span><button class="go" data-go="daily">Open daily view →</button></div><div class="tiles" style="--n:6">${tile("Cost",sk)}${tile("Orders",sk)}${tile("CPO",sk)}${tile("SG Growth Orders",sk)}${tile("Activations",sk)}${tile("CPGA",sk)}</div></div>
    <div class="two">
      <div class="card fade" id="ovWeek"><div class="sec-h"><h3>Latest week</h3><span class="sub" id="ovWeekSub">Loading…</span><button class="go" data-go="weekly">Open weekly view →</button></div><div class="tiles" style="--n:3">${tile("Cost",sk)}${tile("GA4 Orders",sk)}${tile("CPO",sk)}${tile("SG Orders",sk)}${tile("SG GAs",sk)}${tile("CPGA",sk)}</div></div>
      <div class="card fade" id="ovAct"><div class="sec-h"><h3>Activations</h3><span class="sub" id="ovActSub">Loading…</span><button class="go" data-go="activation">Open activation view →</button></div><div class="tiles" style="--n:2">${tile("Gross activations",sk)}${tile("Activation rate",sk)}${tile("Orders",sk)}${tile("CPGA",sk)}</div></div>
    </div>
    <div class="sec-h" style="padding:6px 2px 0;border:0"><h3>Views</h3><span class="sub">Pick a view, or use the tabs at the top</span></div>
    <div class="views">${VIEWS.map(v => `<div class="card vc fade" data-go="${v.id}"><div class="ic">${icon(v.icon)}</div><h4>${esc(v.label)}</h4><p>${esc(v.desc)}</p><ul>${v.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul><span class="open">Open ${esc(v.label.toLowerCase())} view →</span></div>`).join("")}
      <div class="card vc soon"><div class="ic">${icon(`<path d="M12 5v14M5 12h14"/>`)}</div><h4>${esc(SOON.label)}</h4><p>${esc(SOON.desc)}</p></div></div>
  </div>`;
}
/* a block whose view could not read its data: say so instead of leaving skeletons on screen */
function ovNoData(card, sub){
  const t = $(card + " .tiles"); if (t) t.innerHTML = `<div style="padding:18px 20px;color:#6b7280;font-size:13px">No data: the view could not load its sheet tabs. Open the view for the error.</div>`;
  const s = $(sub); if (s) s.textContent = "No data";
}
const fdS = s => { const [y,m,d] = s.split("-").map(Number); return d+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m-1]; };
async function ovFill(){
  /* month to date: the daily view's own functions, so the figures match it */
  const d = await evalIn("daily", `(() => { const s = SECS[0], f = mFirst(mKey(LAST)), t = LAST, [pf,pt] = compareFor(f,t,"month"); const o = {}; ["Cost","Orders","CPO","SG Growth Orders","Activations","CPGA"].forEach(n => { o[n] = {v:valR(s,f,t,n), t:tgtR(s,f,t,n), p:valR(s,pf,pt,n), sum:meta(n).k==="sum", dir:meta(n).dir}; }); return JSON.stringify({f, t, pf, pt, mon:MONF[pd(t).getMonth()]+" "+pd(t).getFullYear(), o}); })()`);
  if (d){
    $("#fresh").innerHTML = `Data through <b>${fdS(d.t)} ${d.t.slice(0,4)}</b>` + (window.__EXPORT ? ` · snapshot exported ${new Date(window.__EXPORT.when).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})}` : "");
    $("#ovMonthSub").textContent = `${d.mon} · ${fdS(d.f)} – ${fdS(d.t)} · change vs ${fdS(d.pf)} – ${fdS(d.pt)}`;
    const F = {"Cost":C(0),"Orders":N,"CPO":C(2),"SG Growth Orders":N,"Activations":N,"CPGA":C(2)};
    $("#ovMonth .tiles").innerHTML = Object.entries(d.o).map(([n,x]) => tile(n, F[n](x.v), x.t!=null ? (x.sum ? `${(x.v/x.t*100).toFixed(0)}% of MTD target <b>${F[n](x.t)}</b>` : `Target <b>${F[n](x.t)}</b>`) : "", chg(x.v,x.p), x.dir, x.sum && x.t ? x.v/x.t : null)).join("");
  }
  else ovNoData("#ovMonth", "#ovMonthSub");
  /* latest full week */
  const w = await evalIn("weekly", `(() => { const c = weeks[lf], p = weeks[lf-1]; const a = Object.assign(agg(c.from,c.to,()=>true), sgAgg(c.from,c.to)), b = Object.assign(agg(p.from,p.to,()=>true), sgAgg(p.from,p.to)); const r = {}; ["cost","ord","cpo","so","sga","cpga"].forEach(k => r[k] = {l:M[k].l, v:M[k].f(a), p:M[k].f(b), t:M[k].t?M[k].t(a):null, dir:M[k].dir}); return JSON.stringify({w:c.id, f:c.from, t:c.to, pw:p.id, r}); })()`);
  if (w){
    $("#ovWeekSub").textContent = `${w.w} · ${fdS(w.f)} – ${fdS(w.t)} · change vs ${w.pw}`;
    const F = {cost:C(0),ord:N,cpo:C(2),so:N,sga:N,cpga:C(2)}, L = {so:"SG Orders",sga:"SG GAs"};
    $("#ovWeek .tiles").innerHTML = Object.entries(w.r).map(([k,x]) => tile(L[k]||x.l, F[k](x.v), x.t!=null ? `Target <b>${F[k](x.t)}</b>` : `${w.pw}: <b>${F[k](x.p)}</b>`, chg(x.v,x.p), k==="cost"?0:x.dir)).join("");
  }
  else ovNoData("#ovWeek", "#ovWeekSub");
  /* latest activation month (all growth channels, matching the sheet) */
  const a = await evalIn("activation", `(() => { const ps = M.periods, p = ps[ps.length-1], q = p-1, A = total(new Set([p])), B = ps.includes(q) ? total(new Set([q])) : null; return JSON.stringify({p:pFull(p), q:B?pFull(q):null, A, B, ar:ar(A), arb:B?ar(B):null, cp:cpga(A), cpb:B?cpga(B):null, gcs:[...S.gc].map(gcName)}); })()`);
  if (a){
    $("#ovActSub").textContent = `${a.p}${a.q?` · change vs ${a.q.split(" ")[0]}`:""}`;
    $("#ovAct .tiles").innerHTML = tile("Gross activations", N(a.A.ga), a.B?`${a.q.split(" ")[0]}: <b>${N(a.B.ga)}</b>`:"", a.B?chg(a.A.ga,a.B.ga):null, 1)
      + tile("Activation rate", P(1)(a.ar), a.B?`${a.q.split(" ")[0]}: <b>${P(1)(a.arb)}</b>`:"gross activations ÷ orders", a.B?chg(a.ar,a.arb):null, 1)
      + tile("Orders", N(a.A.o), a.B?`${a.q.split(" ")[0]}: <b>${N(a.B.o)}</b>`:"", a.B?chg(a.A.o,a.B.o):null, 1)
      + tile("CPGA", C(2)(a.cp), a.B&&a.cpb?`${a.q.split(" ")[0]}: <b>${C(2)(a.cpb)}</b>`:"cost ÷ gross activations", a.cpb?chg(a.cp,a.cpb):null, -1);
  }  else ovNoData("#ovAct", "#ovActSub");
}

/* ---------- export: the hub, every view and the sheet data as it is now, in one HTML file ---------- */
async function exportHtml(){
  const b = $("#xbtn"), lbl = b.innerHTML; b.disabled = true; b.textContent = "Preparing…";
  try {
    await Promise.all(VIEWS.map(v => load(v.id)));                       /* every view has read its tabs */
    const sheets = {};
    for (const [k,p] of Object.entries(window.__sheetCache)) { try { sheets[k] = await p; } catch(e){} }
    const get = u => fetch(u, {cache:"no-store"}).then(r => { if (!r.ok) throw new Error(u + " (" + r.status + ")"); return r.text(); });
    const logo = await fetch("logo.png").then(r => r.blob()).then(bl => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(bl); }));
    const [hub, config, loader, hubJs, xlsxJs] = await Promise.all([get("index.html"), get("config.js"), get("js/loader.js"), get("js/hub.js"), get("js/xlsx.js")]);
    const safe = s => s.replace(/<\/script/gi, "<\\/script").replace(/<!\-\-/g, "<\\!--");   /* keep embedded code from closing its <script> */
    const views = {};                                                     /* each view: its styles, links, config and script files */
    for (const v of VIEWS) views[v.id] = await viewAssets(v);
    const when = new Date();
    const head = "<script>window.__LOGO=" + JSON.stringify(logo) + ";window.__EXPORT=" + safe(JSON.stringify({when: when.toISOString(), views})) + ";"
      + "window.__NOTES=" + safe(JSON.stringify(window.__NOTES || {})) + ";"
      + "window.__sheetCache=Object.fromEntries(Object.entries(" + safe(JSON.stringify(sheets)) + ").map(function(e){return [e[0],Promise.resolve(e[1])];}));<\/script>\n";
    let out = hub.replace(/<link rel="icon"[^>]*>/, () => '<link rel="icon" href="' + logo + '">').split('src="data:image/png; charset=utf-8;base64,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"').join('src="' + logo + '"');
    out = out.replace('<script src="js/xlsx.js"></script>', () => "<script>" + safe(xlsxJs) + "<\/script>")
             .replace('<script src="js/loader.js"></script>', () => "<script>" + safe(loader) + "<\/script>")
             .replace('<script src="js/hub.js"></script>', () => "<script>" + safe(hubJs) + "<\/script>")   /* hub code inline */
             .replace('<script src="config.js"></script>', () => "<script>" + safe(config) + "<\/script>")
             .split('src="logo.png"').join('src="' + logo + '"')
             .replace("</head>", () => head + "</head>");
    const a = document.createElement("a"), pad = n => String(n).padStart(2,"0");
    a.href = URL.createObjectURL(new Blob([out], {type:"text/html"}));
    a.download = `Circles_Performance_Hub_${when.getFullYear()}-${pad(when.getMonth()+1)}-${pad(when.getDate())}.html`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  } catch(e){ alert("Export failed: " + e.message); console.error(e); }
  b.disabled = false; b.innerHTML = lbl;
}

/* ---------- export: PDF, Excel or CSV for one section (or the whole open view) ----------
   Tables are read as the page holds them, so rows inside scrolling boxes are included. */
const PRINT_CSS = "@media print{.top .r{display:none!important}.A .side{display:none!important}.A{display:block!important;min-height:0!important}}";
function excelCell(td){
  const t = td.textContent.replace(/\s+/g, " ").trim();
  if (t === "" || t === "–" || t === "-") return "";
  const m = t.match(/^([-+]?)\$?([\d,]+(?:\.\d+)?)(%?)$/);
  if (!m) return t;
  const n = (m[1] === "-" ? -1 : 1) * Number(m[2].replace(/,/g, ""));
  return m[3] ? {pct: n} : n;
}
function sectionTables(el){
  const out = [];
  el.querySelectorAll("table").forEach((t, i) => {
    if (!t.getClientRects().length) return;                        /* hidden tables are skipped */
    const rows = [...t.rows].map(tr => [...tr.cells].map(excelCell)).filter(r => r.some(v => v !== ""));
    const text = [...t.rows].map(tr => [...tr.cells].map(td => td.textContent.replace(/\s+/g, " ").trim())).filter(r => r.some(v => v !== ""));
    if (!rows.length) return;
    let h = null;                                                   /* the nearest heading above the table */
    for (let node = t.parentElement, up = 0; node && !h && up < 6; node = node.parentElement, up++){
      const hs = [...node.querySelectorAll("h1, h2, h3, h4")].filter(x => x.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (hs.length) h = hs[hs.length - 1];
    }
    out.push({name: h && h.textContent.trim() ? h.textContent.trim() : "Table " + (i + 1), rows, text});
  });
  return out;
}
function saveBlob(blob, name){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
const csvEsc = s => /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
/* kind: "pdf" | "xlsx" | "csv". el: the section (or the whole view) to export. */
/* a standalone HTML page of one section: its markup and the view's own styles (static: charts and buttons are not live) */
function sectionHtml(el, title){
  const root = el.getRootNode();
  const css = [...root.querySelectorAll("style")].map(s => s.textContent).join("\n").replace(/:host\b/g, ".vbody");
  const links = [...root.querySelectorAll("link[rel=stylesheet]")].map(l => l.outerHTML).join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>${links}<style>${css}</style><style>.vbody .A{display:block!important;min-height:0!important}.vbody .top .r,.vbody .exp{display:none!important}</style></head><body><div class="vbody"><div class="A">${el.outerHTML}</div></div></body></html>`;
}
window.__exportSection = function(el, kind, title){
  const slug = String(title || "section").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "") || "section";
  const when = new Date(), pad = n => String(n).padStart(2, "0");
  const stamp = `${when.getFullYear()}-${pad(when.getMonth()+1)}-${pad(when.getDate())}`;
  if (kind === "pdf"){ window.print(); return; }
  if (kind === "html"){ saveBlob(new Blob([sectionHtml(el, title)], {type: "text/html;charset=utf-8"}), `Circles_${slug}_${stamp}.html`); return; }
  const tables = sectionTables(el);
  if (!tables.length){ alert("This section has no tables to export."); return; }
  if (kind === "xlsx"){
    saveBlob(window.makeXlsx(tables.map(t => ({name: t.name, rows: t.rows}))), `Circles_${slug}_${stamp}.xlsx`);
    return;
  }
  const lines = [];
  tables.forEach((t, i) => { if (i) lines.push(""); lines.push(csvEsc(t.name)); t.text.forEach(r => lines.push(r.map(csvEsc).join(","))); });
  saveBlob(new Blob(["﻿" + lines.join("\r\n")], {type: "text/csv;charset=utf-8"}), `Circles_${slug}_${stamp}.csv`);
};

/* ---------- start: sign-in, the sheet snapshot and the shared notes, then the hub ---------- */
const TABS_NEEDED = ["TARGETS", "SG"];
function gridToCsv(grid){
  return grid.map(r => r.map(c => { const s = String(c == null ? "" : c); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\n");
}
function ago(isoStr){
  const m = Math.round((Date.now() - new Date(isoStr)) / 60000);
  if (!isFinite(m)) return "";
  if (m < 1) return "just now";
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60); return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
}
/* small corner badge: who is signed in, when the sheet last synced, sign-out link (kept from the previous dashboard) */
function badge(user, syncedAt){
  const el = document.createElement("div");
  el.id = "session-badge";
  el.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:50;padding:8px 14px;background:#fff;border:1px solid #e6e9ef;border-radius:999px;box-shadow:0 2px 10px rgba(20,30,60,.08);font:12px/1.4 Satoshi,Inter,Segoe UI,sans-serif;color:#6c7487;max-width:calc(100vw - 32px)";
  el.innerHTML = `Synced ${esc(ago(syncedAt))} · ${esc(user.email)} · <a href="/api/auth/logout" style="color:#3a4354">Sign out</a>`;
  el.title = "Last sync: " + new Date(syncedAt).toLocaleString();
  document.body.appendChild(el);
}
/* a view saves a note here: POST to /api/notes (logged on the server). Views call it through the parent hub. */
window.__saveNote = async function(key, note){
  const section = key.slice(key.lastIndexOf("|") + 1);
  const r = await fetch("/api/notes", {method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({key, section, cur: (note && note.cur) || "", cmp: (note && note.cmp) || "", wh: (note && note.wh) || "", na: (note && note.na) || ""})});
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Save failed (${r.status})`);
  return body.note;
};
function showHubError(html){
  $("#stage").innerHTML = `<div style="max-width:760px;margin:80px auto;padding:28px 32px;background:#fff;border:1px solid #e6e9ef;border-radius:12px;font:14px/1.6 Satoshi,Inter,Segoe UI,sans-serif;color:#d0342c">${html}</div>`;
}
async function boot(){
  if (!window.__EXPORT){                                   /* hosted: the data comes from the API */
    let data;
    try {
      const r = await fetch("/api/data", {cache:"no-store", credentials:"same-origin"});
      if (r.status === 401){ location.href = "/login.html"; return; }
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || `Data API returned ${r.status}.`);
      data = body;
    } catch(e){ showHubError("<b>Could not load the dashboard</b><br>" + esc(e.message)); console.error(e); return; }
    window.__NOTES = data.notes || {};
    window.__USER = data.user;
    const sheets = data.sheets || {};
    const T = CONFIG.TABS || {};
    const missing = TABS_NEEDED.filter(k => !sheets[T[k]]).map(k => k === "TARGETS" ? "BOFU-Targets" : "Daily-SG-Growth");
    if (missing.length){
      showHubError(`<b>No data for ${missing.join(" and ")} yet</b><br>In the sheet, run <b>Dashboard &gt; Sync now</b>. The Apps Script sends each tab by its tab id (set in apps-script/Code.gs and public/config.js).`);
      return;
    }
    /* the views read this shared store (window.__sheetCache) instead of the sheet: one CSV per tab id */
    for (const [gid, grid] of Object.entries(sheets)){
      const csv = Promise.resolve(gridToCsv(grid));
      window.__sheetCache[gid] = csv; window.__sheetCache[gid + ":x"] = csv;
    }
    badge(data.user, data.syncedAt);
  }
  ovShell();
  go(location.hash.slice(1) || HOME);
  /* load the views in the background so switching tabs is instant, then fill the overview */
  (async () => { for (const v of VIEWS) await load(v.id).catch(()=>{}); })();
  ovFill();
}
boot();
