/* Loads the sheet snapshot from /api/data and builds the data the dashboard uses. Column settings are in config.js. */
let D, ISD;
(function(){
  const app = document.getElementById("app");
  const msg = (h, err) => app.innerHTML = `<div style="max-width:720px;margin:80px auto;padding:28px 32px;background:#fff;border:1px solid #e6e9ef;border-radius:12px;font:14px/1.6 Satoshi,Inter,Segoe UI,sans-serif;color:${err?"#d0342c":"#3a4354"}">${h}</div>`;
  msg("Loading dashboard data…");

  const norm = s => String(s||"").toLowerCase().replace(/[^a-z0-9]/g, "");
  function mapCols(rows, spec, required, tab){
    /* header row = first of the top 15 rows holding the date header */
    const dateAl = spec.date.map(norm);
    const hi = rows.slice(0, 15).findIndex(r => r.some(c => dateAl.includes(norm(c))));
    if (hi < 0) throw new Error(`${tab}: no "Date" header found in the first 15 rows.`);
    const hdr = rows[hi].map(norm), idx = {};
    for (const k in spec){ const al = spec[k].map(norm); const j = hdr.findIndex(h => al.includes(h)); if (j >= 0) idx[k] = j; }
    const miss = required.filter(k => idx[k] == null);
    if (miss.length) throw new Error(`${tab}: missing column(s) ${miss.map(k => `"${spec[k][0]}"`).join(", ")}.<br><span style="color:#6c7487">Headers found: ${rows[hi].filter(Boolean).map(h => `“${h}”`).join(", ")}</span><br><span style="color:#6c7487">Add your header name to CONFIG.${tab==="Main tab"?"MAIN":"SG"} in the file.</span>`);
    return {idx, data: rows.slice(hi+1)};
  }
  const num = v => {
    if (v == null) return 0; let s = String(v).trim(); if (!s || s === "-" || s[0] === "#") return 0;
    const pc = s.endsWith("%"); s = s.replace(/[^0-9.\-eE]/g, ""); const n = parseFloat(s);
    return isFinite(n) ? (pc ? n/100 : n) : 0;
  };
  const MO = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  const isoOf = (y,m,d) => y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
  function pdate(v){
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
    return null;
  }

  /* ---------- build the data model the dashboard uses ---------- */
  function build(mainRows, sgRows){
    const M = mapCols(mainRows, CONFIG.MAIN, ["date","category","cost"], "Main tab");
    const S = mapCols(sgRows, CONFIG.SG, ["date","so","ga"], "SG tab");
    const g = (r, k, ix) => ix[k] == null ? 0 : num(r[ix[k]]);
    const recs = [], sgr = [], cats = [], ci = {}, wl = {};
    const wkOf = (r, ix, d) => { if (ix.week == null) return; const w = String(r[ix.week]||"").trim(); if (w && !wl[d]) wl[d] = /^\d+$/.test(w) ? "W"+w : w; };
    M.data.forEach(r => {
      const d = pdate(r[M.idx.date]), name = String(r[M.idx.category]||"").trim(); if (!d || !name) return;
      wkOf(r, M.idx, d);
      if (ci[name] == null){ ci[name] = cats.length; cats.push({name, channel: (M.idx.channel!=null && String(r[M.idx.channel]).trim()) || CONFIG.CHANNELS[name] || ""}); }
      const x = k => g(r, k, M.idx);
      recs.push({d, c: ci[name], v: [x("t_cost"),x("t_imp"),x("t_clk"),x("t_ord"),x("t_ga"),x("t_ses"),x("cost"),x("imp"),x("clk"),x("ord"),x("ses"),x("es"),x("atc"),x("vil"),x("v"),x("cv")], is: x("is")});
    });
    S.data.forEach(r => { const d = pdate(r[S.idx.date]); if (d) wkOf(r, S.idx, d); if (d) sgr.push({d, ga: g(r,"ga",S.idx), so: g(r,"so",S.idx)}); });
    if (!recs.length) throw new Error("Main tab: no rows with a date and campaign category.");

    const all = recs.map(r => r.d).concat(sgr.map(r => r.d)).sort();
    const dates = [], weeks = [], dIdx = {};
    const pd = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
    const iso = t => isoOf(t.getFullYear(), t.getMonth(), t.getDate());
    let wk = 1;
    for (let t = pd(all[0]), end = pd(all[all.length-1]); t <= end; t.setDate(t.getDate()+1)){
      if (dates.length && t.getDay() === 1) wk++;              /* fallback: weeks run Monday to Sunday */
      dIdx[iso(t)] = dates.length; dates.push(iso(t)); weeks.push(wl[iso(t)] || "W"+wk);   /* sheet Week column wins */
    }
    /* sum duplicate date + category rows */
    const key = {}, bofu = [];
    recs.forEach(r => { const k = r.d+"|"+r.c; let o = key[k]; if (!o){ o = key[k] = [dIdx[r.d], r.c].concat(new Array(16).fill(0)); bofu.push(o); } r.v.forEach((v,i) => o[2+i] += v); });
    bofu.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    const sg = {};
    sgr.forEach(r => { if (!r.ga && !r.so) return; const i = dIdx[r.d]; const o = sg[i] || (sg[i] = [0,0]); o[0] += r.ga; o[1] += r.so; });
    const isd = {};
    recs.forEach(r => { if (!(r.is > 0) || !r.v[7]) return; const n = cats[r.c].name; (isd[n] || (isd[n] = {}))[r.d] = [r.v[7], r.is > 1 ? r.is/100 : r.is]; });
    return {D: {dates, weeks, cats, bofu, sg}, ISD: isd};
  }

  /* Data comes from our own API, which only answers signed-in Circles users */
  async function getData(){
    const r = await fetch("/api/data", {cache: "no-store", credentials: "same-origin"});
    if (r.status === 401){ location.href = "/login.html"; throw new Error("Redirecting to sign-in…"); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `Data API returned ${r.status}.`);
    return body;
  }

  function ago(isoStr){
    const m = Math.round((Date.now() - new Date(isoStr)) / 60000);
    if (!isFinite(m)) return "";
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    const h = Math.round(m / 60); return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
  }

  /* Small corner badge: who is signed in, when the sheet last synced, sign-out link */
  function badge(user, syncedAt){
    const el = document.createElement("div");
    el.id = "session-badge";
    el.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:50;padding:8px 14px;background:#fff;border:1px solid #e6e9ef;border-radius:999px;box-shadow:0 2px 10px rgba(20,30,60,.08);font:12px/1.4 Satoshi,Inter,Segoe UI,sans-serif;color:#6c7487;max-width:calc(100vw - 32px)";
    const esc = s => String(s||"").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
    el.innerHTML = `Synced ${esc(ago(syncedAt))} · ${esc(user.email)} · <a href="/api/auth/logout" style="color:#3a4354">Sign out</a>`;
    el.title = "Last sync: " + new Date(syncedAt).toLocaleString();
    document.body.appendChild(el);
  }

  window.__loadDashboard = async function(){
    try {
      const data = await getData();
      ({D, ISD} = build(data.tabs.main, data.tabs.sg));
      window.__NOTES = data.notes || {};
      window.__USER = data.user;
      const el = document.createElement("script");
      el.src = "dashboard.js";
      el.onload = () => badge(data.user, data.syncedAt);
      document.body.appendChild(el);
    } catch(e){ msg("<b>Could not load the dashboard</b><br>" + (e && e.message || e), true); console.error(e); }
  };
})();
