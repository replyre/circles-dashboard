/* Monthly view: loaded after tracker.js; swaps the date picker for a month picker (whole months, month-on-month). */
/* =================== Monthly view: whole months, month-on-month =================== */
/* compare: previous month (same days when the month is still in progress) or any other month */
S.mode = "prevm"; S.cmpM = null;
const prevMonthKey = k => { const [y,m] = k.split("-").map(Number); const d = new Date(y, m-2, 1); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"); };
function monthCompare(k, mode, other){
  if (mode==="custom" && other){ return [mFirst(other), mLast(other)]; }
  const pk = prevMonthKey(k); if (mFirst(pk) < FIRST) return [mFirst(k), mLast(k)];
  if (partial(k)){ const days = dIdx[mLast(k)] - dIdx[mFirst(k)]; const pEnd = iso(new Date(+pk.slice(0,4), +pk.slice(5,7)-1, 1 + days)); return [mFirst(pk), pEnd > mLast(pk) ? mLast(pk) : pEnd]; }
  return [mFirst(pk), mLast(pk)];
}
function resolve(){ if (!S.cmpOn){ S.pf = S.cf; S.pt = S.ct; return; } [S.pf,S.pt] = monthCompare(mKey(S.cf), S.mode, S.cmpM); }
modeTxt = () => S.mode==="custom" ? "Custom month" : (partial(mKey(S.cf)) ? "Previous month, same days" : "Previous month");
const monLbl = k => MONF[+k.slice(5,7)-1]+" "+k.slice(0,4);
function datePop(){
  const k = mKey(S.cf), dm = S.dmon || k, dmode = S.dmode || S.mode, dcmp = S.dcmp || S.cmpM || prevMonthKey(dm), don = S.don==null ? S.cmpOn : S.don;
  const [pf,pt] = monthCompare(dm, dmode, dcmp);
  return `<div class="dp"><button class="dp-btn" data-act="pop">${ICAL}<div><div class="a">${monLbl(k)}${partial(k)?` · MTD to ${fd(S.ct)}`:""}</div><div class="b">${S.cmpOn ? (S.pf===S.cf && S.pt===S.ct ? "No earlier month in the data" : `vs ${rng(S.pf,S.pt)} ${S.pf.slice(0,4)} · ${modeTxt()}`) : "No comparison"}</div></div>${ICHEV}</button>
  <div class="card pop mpop ${S.pop?"open":""}" id="pop">
    <div class="pre"><div class="lbl" style="padding:4px 10px 8px">Month</div><div class="mlist" style="max-height:330px">${MONTHS.map(m => `<button data-mon="${m}" class="${m===dm?"on":""}">${mLabel(m)}${partial(m)?` <span>MTD</span>`:""}</button>`).join("")}</div></div>
    <div class="body">
      <div class="cmph"><span class="lbl">Compare to</span><label class="sw"><input type="checkbox" id="mCmp" ${don?"checked":""}><span class="tr"></span><span class="tx">${don?"On":"Off"}</span></label></div>
      <div id="cmpBox" class="${don?"":"off"}">
        <div class="radio">${[["prevm", partial(dm) ? "Previous month (same days)" : "Previous month"],["custom","Another month"]].map(([v,l]) => `<label class="${dmode===v?"on":""}"><input type="radio" name="mm" value="${v}" ${dmode===v?"checked":""}> ${l}</label>`).join("")}</div>
        <select class="inp" id="mOther" style="width:100%" ${dmode!=="custom"?"disabled":""}>${MONTHS.filter(m => m!==dm).map(m => `<option value="${m}" ${m===dcmp?"selected":""}>${monLbl(m)}${partial(m)?" (MTD)":""}</option>`).join("")}</select>
      </div>
      <div class="pv"><span class="pill c">${mLabel(dm)}</span>${don ? `<span>vs</span><span class="pill p">${rng(pf,pt)}</span>` : `<span>No comparison</span>`}</div>
      <div class="ft"><button class="btn" data-act="popcancel">Cancel</button><button class="btn pri" data-act="mapply">Apply</button></div>
    </div></div></div>`;
}
function refreshMPop(){ const p = document.querySelector(".dp"); if (!p) return; const tmp = document.createElement("div"); tmp.innerHTML = datePop(); p.replaceWith(tmp.firstElementChild); }
function mDraftReset(){ S.dmon = null; S.dmode = null; S.dcmp = null; S.don = null; }
document.addEventListener("click", e => {
  const mb = e.target.closest("[data-mon]");
  if (mb){ e.stopPropagation(); S.dmon = mb.dataset.mon; if (S.dcmp===S.dmon) S.dcmp = null; refreshMPop(); return; }
  const ab = e.target.closest('[data-act="mapply"]');
  if (ab){ e.stopPropagation();
    const k = S.dmon || mKey(S.cf); S.mode = S.dmode || S.mode; S.cmpM = S.mode==="custom" ? (S.dcmp || S.cmpM || prevMonthKey(k)) : null; S.cmpOn = S.don==null ? S.cmpOn : S.don;
    S.cf = mFirst(k); S.ct = mLast(k); S.bm = null; resolve(); mDraftReset(); S.pop = false; render(true); return; }
  const pb = e.target.closest('[data-act="pop"],[data-act="popcancel"]'); if (pb) mDraftReset();
}, true);
document.addEventListener("change", e => {
  if (e.target.id==="mCmp"){ S.don = e.target.checked; refreshMPop(); e.stopPropagation(); return; }
  if (e.target.name==="mm"){ S.dmode = e.target.value; if (S.dmode==="custom" && !S.dcmp) S.dcmp = prevMonthKey(S.dmon || mKey(S.cf)); refreshMPop(); e.stopPropagation(); return; }
  if (e.target.id==="mOther"){ S.dcmp = e.target.value; refreshMPop(); e.stopPropagation(); return; }
}, true);
