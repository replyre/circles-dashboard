/* =========================================================================
   Circles.Life dashboards: sheet loader
   Reads the three base tabs (settings in config.js) and builds the data each view needs.

   Which tab feeds what
   - BOFU-Targets      targets for every view (Target Cost, Target Impressions, Target Clicks, Target Orders,
                       Target GAs, Target Sessions). Its actual columns are used only when CONFIG.ACTUALS_FROM is
                       "targets" or the Combined tab cannot be read (Views / Completed Views too, when Combined has none).
   - Daily-SG-Growth   SG Growth Orders = "Daily Orders" (column L) and
                       Activations / SG GAs = "Daily GAs". Account level only.
   - Combined BOFU-TOFU  campaign-level rows: the daily actuals for the Daily, Weekly and Monthly views
                       (Cost, Impressions, Clicks, GA4 Orders, Sessions, Engaged sessions, Item-list views,
                       Add to carts), added up by date and campaign category; Impression Share and Top
                       Impression Share, the campaign tables, and cost for the Activation view.
                       In a BOFU category only its BOFU rows count. Orders always means GA4 orders.
                       Its own week numbers are not used; weeks come from BOFU-Targets / Daily-SG-Growth.
   - Monthly-Activations  one row per transaction: orders and gross activations (ACTIVATION_FLAG)
                       by month, category, source, growth channel and campaign (Activation view).
   ========================================================================= */
/* Each view is loaded into its own container by hub.js. window.__runView builds that view's data and runs its
   script in a private function scope, so the views never share variables (or the document). */
window.__runView = async function(VIEW, app, scripts, expose, document){
  let D, ISD, CAMPS;
  const msg = (h, err) => app.innerHTML = `<div style="max-width:760px;margin:80px auto;padding:28px 32px;background:#fff;border:1px solid #e6e9ef;border-radius:12px;font:14px/1.6 Satoshi,Inter,Segoe UI,sans-serif;color:${err?"#d0342c":"#3a4354"}">${h}</div>`;
  msg("Loading data from Google Sheets…");

  /* ---------- helpers ---------- */
  /* exp = true: the plain CSV export (every cell exactly as shown in the sheet). The gviz link guesses one type per column
     and blanks cells of the other type (for example a date typed as text), which silently drops rows. */
  function csvUrl(url, gid, exp){
    url = String(url||"").trim();
    if (/output=csv/.test(url)) return /gid=/.test(url) ? url.replace(/gid=\d+/, "gid="+gid) : url+"&gid="+gid;
    let m = url.match(/\/spreadsheets\/d\/e\/([\w-]+)/);
    if (m) return `https://docs.google.com/spreadsheets/d/e/${m[1]}/pub?gid=${gid}&single=true&output=csv`;
    m = url.match(/\/spreadsheets\/d\/([\w-]+)/);
    if (m) return exp ? `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}` : `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&gid=${gid}`;
    throw new Error("SHEET_URL in config.js is not a Google Sheets link.");
  }
  function parseCSV(t){
    const rows = []; let row = [], f = "", q = false;
    t = t.replace(/^﻿/, "");
    for (let i = 0; i < t.length; i++){
      const c = t[i];
      if (q){ if (c === '"'){ if (t[i+1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === ","){ row.push(f); f = ""; }
      else if (c === "\n" || c === "\r"){ if (c === "\r" && t[i+1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f !== "" || row.length){ row.push(f); rows.push(row); }
    return rows;
  }
  const norm = s => String(s||"").toLowerCase().replace(/[^a-z0-9]/g, "");
  function mapCols(rows, spec, required, tab, cfgName){
    const dateAl = spec.date.map(norm);
    const hi = rows.slice(0, 15).findIndex(r => r.some(c => dateAl.includes(norm(c))));
    if (hi < 0) throw new Error(`${tab}: no "Date" header found in the first 15 rows.`);
    const hdr = rows[hi].map(norm), idx = {};
    for (const k in spec){ const al = spec[k].map(norm); const j = hdr.findIndex(h => al.includes(h)); if (j >= 0) idx[k] = j; }
    const miss = required.filter(k => idx[k] == null);
    if (miss.length) throw new Error(`${tab}: missing column(s) ${miss.map(k => `"${spec[k][0]}"`).join(", ")}.<br><span style="color:#6c7487">Headers found: ${rows[hi].filter(Boolean).map(h => `“${h}”`).join(", ")}</span><br><span style="color:#6c7487">Add your header name to CONFIG.COLS.${cfgName} in config.js.</span>`);
    return {idx, data: rows.slice(hi+1)};
  }
  const num = v => {
    if (v == null) return 0; let s = String(v).trim(); if (!s || s === "-" || s[0] === "#") return 0;
    const pc = s.endsWith("%"); s = s.replace(/[^0-9.\-eE]/g, ""); const n = parseFloat(s);
    return isFinite(n) ? (pc ? n/100 : n) : 0;
  };
  const pctv = v => { const n = num(v); return n > 1 ? n/100 : n; };       /* "35.43%" or 35.43 or 0.3543 */
  const MO = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  const isoOf = (y,m,d) => y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
  const pd = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
  const iso = t => isoOf(t.getFullYear(), t.getMonth(), t.getDate());
  /* dates: 2026-03-01, 01/03/2026 (DATE_ORDER), 1 Mar 2026, Mar 1, 2026, serial numbers;
     dates without a year ("Mar 1") take the year from yearCtx and roll over when the month goes backwards */
  function pdate(v, yearCtx){
    const s = String(v||"").trim(); if (!s) return null; let m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return isoOf(+m[1], m[2]-1, +m[3]);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))){
      let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
      let d, mo; if (a > 12){ d = a; mo = b; } else if (b > 12){ d = b; mo = a; } else if (CONFIG.DATE_ORDER === "MDY"){ mo = a; d = b; } else { d = a; mo = b; }
      return isoOf(y, mo-1, d);
    }
    if ((m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*[\s\-,]+(\d{2,4})/))) return isoOf(+m[3] < 100 ? +m[3]+2000 : +m[3], MO[m[2].toLowerCase()], +m[1]);
    if ((m = s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})/))) return isoOf(+m[3], MO[m[1].toLowerCase()], +m[2]);
    if (/^\d{5}(\.\d+)?$/.test(s)){ const dt = new Date(Date.UTC(1899,11,30) + parseFloat(s)*864e5); return isoOf(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()); }
    if (yearCtx){
      let mo = null, d = null;
      if ((m = s.match(/^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2})$/))){ mo = MO[m[1].toLowerCase()]; d = +m[2]; }
      else if ((m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*$/))){ mo = MO[m[2].toLowerCase()]; d = +m[1]; }
      if (mo != null){ if (yearCtx.prev != null && mo < yearCtx.prev) yearCtx.y++; yearCtx.prev = mo; return isoOf(yearCtx.y, mo, d); }
    }
    return null;
  }
  const monthKeyName = s => ["January","February","March","April","May","June","July","August","September","October","November","December"][+s.slice(5,7)-1]+" "+s.slice(0,4);

  /* ---------- fetching (shared across the views when they sit inside the hub) ---------- */
  const store = (() => { try { if (window.parent !== window && window.parent.__sheetCache) return window.parent.__sheetCache; } catch(e){} return (window.__sheetCache = window.__sheetCache || {}); })();
  function tab(gid, label, exp){
    const key = gid + (exp ? ":x" : "");
    if (exp && !store[key]) store[key] = (async () => {         /* plain export first; fall back to the gviz link if it is refused */
      try {
        const r = await fetch("/sheet?u=" + encodeURIComponent(csvUrl(CONFIG.SHEET_URL, gid, true)), {cache:"no-store"});
        const t = r.ok ? await r.text() : "";
        if (r.ok && !/^\s*<(!doctype|html)/i.test(t)) return t;
      } catch(e){}
      console.warn(label + ": plain CSV export not available, using the gviz link");
      return tab(gid, label).then(() => store[gid]);
    })();
    if (exp) return store[key].then(parseCSV);
    if (!store[gid]) store[gid] = (async () => {
      const r = await fetch("/sheet?u=" + encodeURIComponent(csvUrl(CONFIG.SHEET_URL, gid)), {cache:"no-store"});
      if (!r.ok) throw new Error(`${label}: Google Sheets returned ${r.status}. Check SHEET_URL and the tab gid, and that the sheet is published or shared by link.`);
      const t = await r.text();
      if (/^\s*<(!doctype|html)/i.test(t)) throw new Error(`${label}: Google returned a web page instead of data. Publish the sheet (File > Share > Publish to web) or share it as "Anyone with the link can view".`);
      return t;
    })();
    return store[gid].then(parseCSV);
  }
  const hasGid = g => g && !/PASTE/i.test(String(g));

  /* ---------- read the three tabs into plain records ---------- */
  function readTargets(rows){
    const T = mapCols(rows, CONFIG.COLS.TARGETS, ["date","category","cost"], "BOFU-Targets tab", "TARGETS"), ix = T.idx;
    const g = (r,k) => ix[k] == null ? 0 : num(r[ix[k]]);
    const out = [];
    T.data.forEach(r => {
      const d = pdate(r[ix.date]), cat = String(r[ix.category]||"").trim(); if (!d || !cat) return;
      out.push({d, cat, week: ix.week!=null ? String(r[ix.week]||"").trim() : "",
        funnel: ix.funnel!=null ? String(r[ix.funnel]||"").trim().toUpperCase() : "BOFU",
        channel: ix.channel!=null ? String(r[ix.channel]||"").trim() : "", crm: ix.crm!=null ? String(r[ix.crm]||"").trim() : "",
        v: {t_cost:g(r,"t_cost"), t_imp:g(r,"t_imp"), t_clk:g(r,"t_clk"), t_ord:g(r,"t_ord"), t_ga:g(r,"t_ga"), t_ses:g(r,"t_ses"),
            cost:g(r,"cost"), imp:g(r,"imp"), clk:g(r,"clk"), ord:g(r,"ord"), ses:g(r,"ses"), es:g(r,"es"), atc:g(r,"atc"), vil:g(r,"vil"), v:g(r,"v"), cv:g(r,"cv")}});
    });
    if (!out.length) throw new Error("BOFU-Targets tab: no rows with a date and campaign category.");
    return out;
  }
  function readSG(rows, baseYear){
    const S = mapCols(rows, CONFIG.COLS.SG, ["date","so","ga"], "Daily-SG-Growth tab", "SG"), ix = S.idx;
    const yc = {y: baseYear, prev: null}, out = [];
    S.data.forEach(r => { const d = pdate(r[ix.date], yc); if (!d) return; out.push({d, week: ix.week!=null ? String(r[ix.week]||"").trim() : "", so: num(r[ix.so]), ga: num(r[ix.ga])}); });
    return out;
  }
  function readCombined(rows){
    const C = mapCols(rows, CONFIG.COLS.COMBINED, ["date","category","cost"], "Combined BOFU-TOFU tab", "COMBINED"), ix = C.idx;
    const g = k => r => ix[k] == null ? 0 : num(r[ix[k]]);
    const out = [];
    C.data.forEach(r => {
      const d = pdate(r[ix.date]), cat = String(r[ix.category]||"").trim(); if (!d || !cat) return;
      const imp = g("imp")(r), is = ix.is!=null ? pctv(r[ix.is]) : 0, tis = ix.tis!=null ? pctv(r[ix.tis]) : 0;
      out.push({d, cat, camp: ix.campaign!=null ? String(r[ix.campaign]||"").trim() || "(not set)" : "(not set)",
        crm: ix.crm!=null ? String(r[ix.crm]||"").trim() : "", channel: ix.channel!=null ? String(r[ix.channel]||"").trim() : "",
        funnel: ix.funnel!=null ? String(r[ix.funnel]||"").trim().toUpperCase() : "BOFU",
        cost: g("cost")(r), imp, clk: g("clk")(r), ses: g("ses")(r), es: g("es")(r), vil: g("vil")(r), atc: g("atc")(r), ord: g("ord")(r), v: g("v")(r), cv: g("cv")(r),
        isIm: is > 0 ? imp : 0, isEl: is > 0 ? imp/is : 0, tisIm: tis > 0 ? imp : 0, tisEl: tis > 0 ? imp/tis : 0});
    });
    return out;
  }
  /* actuals from the Combined BOFU-TOFU tab: targets stay on the BOFU-Targets rows (their actual columns are zeroed),
     and every Combined row becomes an actuals-only row for its date and campaign category */
  function mergeActuals(tg, cb){
    if (String(CONFIG.ACTUALS_FROM || "combined").toLowerCase() !== "combined") return tg;
    if (!cb || !cb.length){ console.warn("Combined BOFU-TOFU tab not available: actuals come from BOFU-Targets"); return tg; }
    const take = ["cost","imp","clk","ord","ses","es","atc","vil"].concat(cb.some(r => r.v || r.cv) ? ["v","cv"] : []);
    const bofuCat = new Set(tg.filter(r => r.funnel === "BOFU").map(r => r.cat));
    const zero = {t_cost:0,t_imp:0,t_clk:0,t_ord:0,t_ga:0,t_ses:0,cost:0,imp:0,clk:0,ord:0,ses:0,es:0,atc:0,vil:0,v:0,cv:0};
    const out = tg.map(r => { const v = Object.assign({}, r.v); take.forEach(k => v[k] = 0); return Object.assign({}, r, {v}); });
    cb.forEach(r => {
      if (bofuCat.has(r.cat) && r.funnel && r.funnel !== "BOFU") return;     /* TOFU rows of a BOFU category stay out */
      const v = Object.assign({}, zero); take.forEach(k => v[k] = r[k] || 0);
      out.push({d: r.d, cat: r.cat, week: "", funnel: r.funnel || "BOFU", channel: "", v});
    });
    return out;
  }
  const weekLabel = w => /^\d+$/.test(w) ? "W"+w : w;
  function dateSpan(first, last){ const out = []; for (let t = pd(first), e = pd(last); t <= e; t.setDate(t.getDate()+1)) out.push(iso(t)); return out; }
  function lastActual(tg, sg){
    let L = ""; tg.forEach(r => { if ((r.v.cost || r.v.imp || r.v.ord) && r.d > L) L = r.d; }); sg.forEach(r => { if ((r.so || r.ga) && r.d > L) L = r.d; });
    return L;
  }
  function catChannel(tg){ const ch = {}; tg.forEach(r => { if (ch[r.cat] == null) ch[r.cat] = r.channel || CONFIG.CHANNELS[r.cat] || ""; }); return ch; }

  /* ---------- weekly model (same shape the week-on-week view has always used) ---------- */
  function buildWeekly(tg, sg, cb){
    const L = lastActual(tg, sg);
    const all = tg.map(r => r.d).concat(sg.map(r => r.d)).filter(d => d <= L).sort();
    const wl = {}; tg.forEach(r => { if (r.week && !wl[r.d]) wl[r.d] = weekLabel(r.week); }); sg.forEach(r => { if (r.week && !wl[r.d]) wl[r.d] = weekLabel(r.week); });
    const dates = dateSpan(all[0], L), dIdx = {}, weeks = [];
    let wk = 1; dates.forEach((d,i) => { if (i && pd(d).getDay() === 1) wk++; dIdx[d] = i; weeks.push(wl[d] || "W"+wk); });   /* sheet Week column wins */
    const cats = [], ci = {}, ch = catChannel(tg);
    const key = {}, bofu = [];
    tg.forEach(r => {
      if (dIdx[r.d] == null && r.d > L) return;
      if (ci[r.cat] == null){ ci[r.cat] = cats.length; cats.push({name: r.cat, channel: ch[r.cat]}); }
      if (dIdx[r.d] == null) return;
      const k = r.d+"|"+r.cat; let o = key[k];
      if (!o){ o = key[k] = [dIdx[r.d], ci[r.cat]].concat(new Array(16).fill(0)); bofu.push(o); }
      const v = r.v; [v.t_cost,v.t_imp,v.t_clk,v.t_ord,v.t_ga,v.t_ses,v.cost,v.imp,v.clk,v.ord,v.ses,v.es,v.atc,v.vil,v.v,v.cv].forEach((x,i) => o[2+i] += x);
    });
    bofu.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const sgo = {}; sg.forEach(r => { const i = dIdx[r.d]; if (i == null || (!r.ga && !r.so)) return; const o = sgo[i] || (sgo[i] = [0,0]); o[0] += r.ga; o[1] += r.so; });
    /* impression share by category and date, from the campaign tab: [impressions, aggregated IS] */
    const isd = {};
    (cb || []).forEach(r => { if (!r.isEl || dIdx[r.d] == null) return; const a = (isd[r.cat] || (isd[r.cat] = {})); const o = a[r.d] || (a[r.d] = [0,0]); o[0] += r.isIm; o[1] += r.isEl; });
    for (const c in isd) for (const d in isd[c]){ const o = isd[c][d]; isd[c][d] = [o[0], o[0]/o[1]]; }
    return {D: {dates, weeks, cats, bofu, sg: sgo}, ISD: isd};
  }

  /* ---------- daily / monthly tracker model ---------- */
  /* metric sets: base sums (with their target column) and calculated rates */
  const BASE = [["Impressions","imp","t_imp"],["Clicks","clk","t_clk"],["Cost","cost","t_cost"],["Sessions","ses","t_ses"],["Engaged Sessions","es",null],
    ["View Item List","vil",null],["Add To Cart","atc",null],["Orders","ord","t_ord"],["Views","v",null],["Completed Views","cv",null]];
  const SGBASE = [["SG Growth Orders","so","t_ord"],["Activations","ga","t_ga"]];
  const HIDDEN = ["_ISim","_ISel","_TISim","_TISel"];
  const RATES = [ // name, a, b, multiplier, direction (+1 higher is better, -1 lower is better)
    ["CTR","Clicks","Impressions",1,1],["CPC","Cost","Clicks",1,-1],["CPM","Cost","Impressions",1000,-1],
    ["Session Rate","Sessions","Clicks",1,1],["Session to View Item List","View Item List","Sessions",1,1],["View Item to ATC","Add To Cart","View Item List",1,1],
    ["ATC to Orders","Orders","Add To Cart",1,1],["Conv Rate (Orders/clicks)","Orders","Clicks",1,1],["CPO","Cost","Orders",1,-1],["Conv. rate (Orders/sessions)","Orders","Sessions",1,1],
    ["SG Growth CPO","Cost","SG Growth Orders",1,-1],["Activation Rate","Activations","SG Growth Orders",1,1],["CPGA","Cost","Activations",1,-1],["Conv. rate (Growth Orders/sessions)","SG Growth Orders","Sessions",1,1],
    ["View Completion Rate","Completed Views","Views",1,1],["Impr Share","_ISim","_ISel",1,1],["Top Impr Share","_TISim","_TISel",1,1]];
  const SOCIAL = /meta|tiktok|taboola|demand|branding|youtube/i;

  function buildTracker(tg, sg, cb){
    const L = lastActual(tg, sg);
    const first = tg.map(r => r.d).concat(sg.map(r => r.d)).sort()[0];
    const dates = dateSpan(first, L), dIdx = {}; dates.forEach((d,i) => dIdx[d] = i);
    const N = dates.length, ch = catChannel(tg);
    const ORDER = ["Brand Search","Generic","Google Competitors","PMax","DSA","Demand Gen","Meta","Bing","TikTok","Taboola","Affiliate","Branding"];
    const catNames = [...new Set(tg.map(r => r.cat))].sort((a,b) => (ORDER.indexOf(a)+1||99) - (ORDER.indexOf(b)+1||99));
    const bofuCats = new Set(tg.filter(r => r.funnel === "BOFU").map(r => r.cat));
    const secDefs = [{key:"summary", name:"BOFU Summary", cats:bofuCats, sg:true}].concat(catNames.map(c => ({key: c.toLowerCase().replace(/[^a-z0-9]+/g,"-"), name:c, cats:new Set([c]), sg:false, channel:ch[c]})));
    const monthsAll = [...new Set(tg.map(r => r.d.slice(0,7)).concat(dates.map(d => d.slice(0,7))))].sort();

    const secs = secDefs.map(def => {
      const arr = {}, tarr = {}, tmon = {};                               /* daily actuals, daily targets (to LAST), full-month targets */
      const z = () => new Array(N).fill(0);
      BASE.concat(def.sg ? SGBASE : []).forEach(([n]) => { arr[n] = z(); });
      HIDDEN.forEach(n => arr[n] = z());
      const addT = (n, d, v) => { if (!v) return; const k = d.slice(0,7); (tmon[n] || (tmon[n] = {}))[k] = (tmon[n][k] || 0) + v; const i = dIdx[d]; if (i != null){ (tarr[n] || (tarr[n] = z()))[i] += v; } };
      tg.forEach(r => {
        if (!def.cats.has(r.cat)) return; const i = dIdx[r.d], v = r.v;
        BASE.forEach(([n,k,tk]) => { if (i != null) arr[n][i] += v[k]; if (tk) addT(n, r.d, v[tk]); });
        if (def.sg){ addT("SG Growth Orders", r.d, v.t_ord); addT("Activations", r.d, v.t_ga); }
      });
      if (def.sg) sg.forEach(r => { const i = dIdx[r.d]; if (i == null) return; arr["SG Growth Orders"][i] += r.so; arr["Activations"][i] += r.ga; });
      (cb || []).forEach(r => {
        const i = dIdx[r.d]; if (i == null) return;
        if (def.key === "summary" ? r.funnel !== "BOFU" : !def.cats.has(r.cat)) return;
        arr._ISim[i] += r.isIm; arr._ISel[i] += r.isEl; arr._TISim[i] += r.tisIm; arr._TISel[i] += r.tisEl;
      });
      const any = n => arr[n] && arr[n].some(v => v);
      const has = n => arr[n] != null && (any(n) || tmon[n]);
      const sumR = (a, i0, i1) => { let s = 0; for (let i=i0;i<=i1;i++) s += a[i]; return s; };
      const ms = [];
      /* sums */
      BASE.concat(def.sg ? SGBASE : []).forEach(([n]) => {
        if (!has(n)) return;
        const o = {n, d: arr[n].slice(), t:{}, p:{}};
        if (tarr[n]) o.td = tarr[n];
        if (tmon[n]) for (const k in tmon[n]) o.t[monthKeyName(k+"-01")] = tmon[n][k];
        ms.push(o);
      });
      /* hidden sums for impression share */
      if (any("_ISel") || any("_TISel")) HIDDEN.forEach(n => ms.push({n, d: arr[n].slice(), t:{}, p:{}}));
      /* rates */
      const isSocial = def.key !== "summary" && SOCIAL.test(def.name + " " + (def.channel||""));
      RATES.forEach(([n,a,b,x,dir]) => {
        if (!arr[a] || !arr[b] || !any(b)) return;
        if (n === "CPM" && !isSocial) return;
        if (/^SG|Activation|CPGA|Growth/.test(n) && !def.sg) return;
        const o = {n, d: arr[b].map((bv,i) => bv ? arr[a][i]/bv*x : null), t:{}, p:{}};
        const ta = tmon[a], tb = tmon[b];
        if (ta && tb) for (const k in ta) if (tb[k]) o.t[monthKeyName(k+"-01")] = ta[k]/tb[k]*x;
        o._r = [a,b,x,dir];
        ms.push(o);
      });
      /* bounce rate = 1 - engaged sessions / sessions */
      if (any("Sessions") && any("Engaged Sessions")) ms.push({n:"Bounce Rate", d: arr["Sessions"].map((s,i) => s ? 1 - arr["Engaged Sessions"][i]/s : null), t:{}, p:{}});

      /* month pacing: Target, MTD Target, MTD Achieved, Target DRR, Achieved DRR, DRR Delta (positive = favourable) */
      const byN = {}; ms.forEach(o => byN[o.n] = o);
      monthsAll.forEach(k => {
        const mStart = k+"-01"; if (mStart > L) return;
        const mEndFull = iso(new Date(+k.slice(0,4), +k.slice(5,7), 0)), mEnd = mEndFull > L ? L : mEndFull;
        const i0 = dIdx[mStart] != null ? dIdx[mStart] : 0, i1 = dIdx[mEnd]; if (i1 == null) return;
        const dim = +mEndFull.slice(8,10), el = i1 - i0 + 1, key = monthKeyName(mStart);
        ms.forEach(o => {
          if (o.n[0] === "_") return;
          if (o._r){
            const [a,b,x,dir] = o._r, A = byN[a], B = byN[b]; if (!A || !B || !A.td || !B.td || !tmon[a] || !tmon[b] || !tmon[a][k] || !tmon[b][k]) return;
            const T = tmon[a][k]/tmon[b][k]*x, mt = sumR(B.td,i0,i1) ? sumR(A.td,i0,i1)/sumR(B.td,i0,i1)*x : null;
            const ach = sumR(arr[b],i0,i1) ? sumR(arr[a],i0,i1)/sumR(arr[b],i0,i1)*x : null;
            o.p[key] = [T, mt, ach, T, ach, ach!=null && T ? (ach-T)/T*(dir<0?-1:1) : null];
          } else if (o.td && tmon[o.n] && tmon[o.n][k]){
            const T = tmon[o.n][k], mt = sumR(o.td,i0,i1), ach = sumR(o.d,i0,i1), tdrr = T/dim, adrr = ach/el;
            o.p[key] = [T, mt, ach, tdrr, adrr, tdrr ? (adrr-tdrr)/tdrr : null];
          }
        });
      });
      ms.forEach(o => delete o._r);
      return {key: def.key, name: def.name, channel: def.channel || "", m: ms};
    }).filter(s => s.m.some(o => o.n === "Cost" && o.d.some(v => v)) || s.key === "summary");

    /* campaign rows for the campaign tables */
    const camps = {cats:[], camps:[], rows:[]}, cIx = {}, kIx = {};
    (cb || []).forEach(r => {
      const i = dIdx[r.d]; if (i == null) return;
      if (cIx[r.cat] == null){ cIx[r.cat] = camps.cats.length; camps.cats.push(r.cat); }
      if (kIx[r.camp] == null){ kIx[r.camp] = camps.camps.length; camps.camps.push(r.camp); }
      camps.rows.push([i, cIx[r.cat], kIx[r.camp], r.funnel === "BOFU" ? 1 : 0, r.cost, r.imp, r.clk, r.ses, r.ord, r.isIm, r.isEl]);
    });
    return {D: {dates, secs}, CAMPS: cb ? camps : null};
  }

  /* ---------- activation model (Monthly-Activations tab + cost from the Combined tab) ---------- */
  /* Monthly-Activations: one row per transaction. Orders = transactions, gross activations = ACTIVATION_FLAG 1.
     Cost: Combined tab by month, category, growth channel (CRM Match) and channel; campaign cost matched by campaign name. */
  const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  function actPeriod(dateStr, monthStr){
    const s = String(dateStr||"").trim(); let y = null, mo = null, m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))){ y = +m[1]; mo = +m[2]-1; }
    else if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))){ y = +m[3]; if (y < 100) y += 2000; const a = +m[1], b = +m[2]; mo = (CONFIG.ACT_DATE_ORDER || "MDY") === "MDY" ? (a > 12 ? b : a) - 1 : (b > 12 ? a : b) - 1; }
    else { const d = pdate(s); if (d){ y = +d.slice(0,4); mo = +d.slice(5,7)-1; } }
    const mi = MONTHS.indexOf(String(monthStr||"").trim().toLowerCase().slice(0,3) ? MONTHS.find(x => x.startsWith(String(monthStr).trim().toLowerCase().slice(0,3))) : "");
    if (mi >= 0) mo = mi;                                        /* the MONTH column wins when present */
    return y == null || mo == null ? null : y*12 + mo;
  }
  /* a Monthly-Activations date (3/1/2026 = 1 March with ACT_DATE_ORDER "MDY") as yyyy-mm-dd */
  function actDay(v){
    const s = String(v||"").trim(); let m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return isoOf(+m[1], m[2]-1, +m[3]);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))){
      let a = +m[1], b = +m[2], y = +m[3], d, mo; if (y < 100) y += 2000;
      if (a > 12){ d = a; mo = b; } else if (b > 12){ d = b; mo = a; } else if ((CONFIG.ACT_DATE_ORDER || "MDY") === "MDY"){ mo = a; d = b; } else { d = a; mo = b; }
      return isoOf(y, mo-1, d);
    }
    return pdate(s);
  }
  /* gross activations per day from Monthly-Activations (SUM of ACTIVATION_FLAG, every growth channel tag), for the trackers */
  function readActDaily(rows){
    const A = mapCols(rows, CONFIG.COLS.ACTIVATIONS, ["date","flag"], "Monthly-Activations tab", "ACTIVATIONS"), ix = A.idx, m = new Map();
    A.data.forEach(r => { const d = actDay(r[ix.date]); if (!d) return;
      const v = /^(true|yes)$/i.test(String(r[ix.flag]||"").trim()) ? 1 : Math.max(0, num(r[ix.flag])); m.set(d, (m.get(d)||0) + v); });
    return m;
  }
  const chanOf = s => /bing|microsoft/i.test(s) ? "Bing" : /meta|facebook|instagram|\bfb\b|\big\b/i.test(s) ? "Meta" : /tiktok/i.test(s) ? "TikTok" : /taboola/i.test(s) ? "Taboola" : /google|youtube/i.test(s) ? "Google" : "Other";
  function buildActivation(rows, cb, tg){
    const A = mapCols(rows, CONFIG.COLS.ACTIVATIONS, ["date","category","source","campaign","flag","gc"], "Monthly-Activations tab", "ACTIVATIONS"), ix = A.idx;
    const cats = [], srcs = [], gcs = [], camps = [], at = (arr, v) => { let i = arr.indexOf(v); if (i < 0){ arr.push(v); i = arr.length-1; } return i; };
    const agg = new Map(), periods = new Set(), stats = {rows:0, noDate:0};
    const bySum = String(CONFIG.ACT_ORDER_COUNT||"transactions").toLowerCase() !== "rows" && ix.trans != null;
    /* each cell adds its own value, the same as SUM() in the sheet ("$1", "1.00" and TRUE count as 1) */
    const val = v => /^(true|yes)$/i.test(String(v||"").trim()) ? 1 : Math.max(0, num(v));
    A.data.forEach(r => {
      if (!r.some(c => String(c||"").trim())) return;             /* blank line */
      stats.rows++;
      const p = actPeriod(r[ix.date], ix.month!=null ? r[ix.month] : ""); if (p == null){ stats.noDate++; return; }
      const cat = String(r[ix.category]||"").trim() || "Unmapped", src = String(r[ix.source]||"").split("/")[0].trim().toLowerCase(), gc = String(r[ix.gc]||"").trim() || "Others", camp = String(r[ix.campaign]||"").trim() || "(not set)";
      /* orders = SUM(TRANSACTIONS) (ACT_ORDER_COUNT "transactions", the default) or one per row ("rows"); GAs = SUM(ACTIVATION_FLAG) */
      const k = [p, at(cats,cat), at(srcs,src), at(gcs,gc), at(camps,camp)].join("|");
      const a = agg.get(k) || [0,0]; a[0] += bySum ? val(r[ix.trans]) : 1; a[1] += val(r[ix.flag]); agg.set(k, a); periods.add(p);
    });
    if (!agg.size) throw new Error("Monthly-Activations tab: no rows with a date.");
    const out = {cats, camps, srcs, gcs, rows: [...agg].map(([k,a]) => k.split("|").map(Number).concat(a)), cost: [], ccost: [], src: "Google Sheets", stats};
    if (cb){
      const cm = new Map(), cc = new Map();
      cb.forEach(r => {
        const p = +r.d.slice(0,4)*12 + (+r.d.slice(5,7)-1); if (!r.cost) return;
        const gc = r.crm || null; if (gc && !gcs.includes(gc)) gcs.push(gc);
        const key = [p, r.cat, gc||"", chanOf(r.channel + " " + r.cat)].join("|"); cm.set(key, (cm.get(key)||0) + r.cost);
        const ck = p+"|"+r.camp.toLowerCase(); cc.set(ck, (cc.get(ck)||0) + r.cost);
      });
      /* campaign cost as [period, campaign name as spelt in Monthly-Activations, cost] */
      const nameOf = new Map(); camps.forEach(n => { const k = n.toLowerCase(); if (!nameOf.has(k)) nameOf.set(k, n); });
      out.ccost = [...cc].map(([k,v]) => { const i = k.indexOf("|"), n = k.slice(i+1); return [+k.slice(0,i), nameOf.get(n) || n, v]; });
      out.cost = [...cm].map(([k,v]) => { const [p,cat,gc,ch] = k.split("|"); return [+p, cat, v, gc||null, ch]; });
    }
    /* months with no cost in Combined BOFU-TOFU: category cost from BOFU-Targets (CONFIG.ACT_COST_FALLBACK) */
    const pOf = d => +d.slice(0,4)*12 + (+d.slice(5,7)-1);
    const cbP = new Set(out.cost.filter(r => r[2] > 0).map(r => r[0])), tgP = new Set();
    if (tg && CONFIG.ACT_COST_FALLBACK !== false){
      const tm = new Map();
      tg.forEach(r => { const p = pOf(r.d); if (cbP.has(p) || !(r.v.cost > 0)) return; tgP.add(p);
        const gc = r.crm || null; if (gc && !gcs.includes(gc)) gcs.push(gc);
        const key = [p, r.cat, gc||"", chanOf(r.channel + " " + r.cat)].join("|"); tm.set(key, (tm.get(key)||0) + r.v.cost); });
      tm.forEach((v,k) => { const [p,cat,gc,ch] = k.split("|"); out.cost.push([+p, cat, v, gc||null, ch]); });
    }
    out.costSrc = {combined: [...cbP].sort((a,b)=>a-b), targets: [...tgP].sort((a,b)=>a-b)};
    return {D: out};
  }

  /* ---------- start ---------- */
  /* Runs the view's script in a private function scope (its top-level names stay inside it). `expose` lists the names
     the hub may read afterwards, as live getters. The script's own window.__start (draw the page) runs straight after. */
  function runScript(list){
    /* a view's files share one scope, as their <script> tags did before (e.g. monthly.js extends tracker.js) */
    const parts = list.map(name => { if (scripts[name] == null) throw new Error("Could not load " + name); return scripts[name]; });
    const getters = (expose || []).map(n => `get ${n}(){ return ${n}; }`).join(",");
    const fn = new Function("document", "D", "ISD", "CAMPS", parts.join("\n;\n") + "\n;return {" + getters + "};");
    window.VIEW = VIEW;                         /* read by the script while it runs (synchronous, so views cannot mix) */
    const api = fn(document, D, ISD, CAMPS);
    if (typeof window.__start === "function"){ const start = window.__start; window.__start = null; start(); }
    return api;
  }
  try {
      const T = CONFIG.TABS || {};
      if (VIEW.mode === "activation"){
        if (/PASTE/i.test(CONFIG.SHEET_URL) || !hasGid(T.ACTIVATIONS)) throw new Error("Open public/config.js and fill in TABS.ACTIVATIONS (the Monthly-Activations tab gid). TABS.COMBINED is needed for cost, CPO and CPGA.");
        const [aRows, cRows, tRows] = await Promise.all([tab(T.ACTIVATIONS, "Monthly-Activations tab", true),
          hasGid(T.COMBINED) ? tab(T.COMBINED, "Combined BOFU-TOFU tab").catch(e => { console.warn(e); return null; }) : Promise.resolve(null),
          hasGid(T.TARGETS) && CONFIG.ACT_COST_FALLBACK !== false ? tab(T.TARGETS, "BOFU-Targets tab").catch(e => { console.warn(e); return null; }) : Promise.resolve(null)]);
        let cb = null; if (cRows){ try { cb = readCombined(cRows); } catch(e){ console.warn("Combined tab skipped:", e.message); } }
        let tg = null; if (tRows){ try { tg = readTargets(tRows); } catch(e){ console.warn("BOFU-Targets skipped for cost:", e.message); } }
        ({D} = buildActivation(aRows, cb, tg));
        return runScript(VIEW.scripts || []);
      }
      if (/PASTE/i.test(CONFIG.SHEET_URL) || !hasGid(T.TARGETS) || !hasGid(T.SG)) throw new Error("Open public/config.js and fill in SHEET_URL and the TABS gids (TARGETS and SG are required, COMBINED is recommended).");
      const gaFromAct = VIEW.mode === "tracker" && String(CONFIG.TRACKER_GA_FROM || "activations").toLowerCase() !== "sg" && hasGid(T.ACTIVATIONS);
      const [tgRows, sgRows, cbRows, aRows] = await Promise.all([
        tab(T.TARGETS, "BOFU-Targets tab"), tab(T.SG, "Daily-SG-Growth tab"),
        hasGid(T.COMBINED) ? tab(T.COMBINED, "Combined BOFU-TOFU tab").catch(e => { console.warn(e); return null; }) : Promise.resolve(null),
        gaFromAct ? tab(T.ACTIVATIONS, "Monthly-Activations tab", true).catch(e => { console.warn(e); return null; }) : Promise.resolve(null)]);
      const tg = readTargets(tgRows);
      const baseYear = CONFIG.SG_START_YEAR || +tg.map(r => r.d).sort()[0].slice(0,4);
      let sg = readSG(sgRows, baseYear);
      if (aRows){                                                        /* Activations: Monthly-Activations; SG Growth Orders: Daily-SG-Growth */
        try { const am = readActDaily(aRows); sg = sg.map(r => Object.assign({}, r, {ga: 0})); am.forEach((ga, d) => sg.push({d, week: "", so: 0, ga})); }
        catch(e){ console.warn("Monthly-Activations skipped, Activations come from Daily-SG-Growth:", e.message); }
      }
      let cb = null; if (cbRows){ try { cb = readCombined(cbRows); } catch(e){ console.warn("Combined tab skipped:", e.message); } }
      const ta = mergeActuals(tg, cb);                                   /* targets: BOFU-Targets; actuals: Combined BOFU-TOFU */
      if (VIEW.mode === "tracker"){ ({D, CAMPS} = buildTracker(ta, sg, cb)); }
      else { ({D, ISD} = buildWeekly(ta, sg, cb)); }
      return runScript(VIEW.scripts || []);
  } catch(e){ msg("<b>Could not load the dashboard</b><br>" + (e && e.message || e), true); console.error(e); throw e; }
};
