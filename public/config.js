/* =====================================================================
   SHEET SETTINGS: edit this block only
   ===================================================================== */
window.CONFIG = {
  /* Data comes from /api/data (pushed there by the Apps Script in the sheet).
     Tab names are set in apps-script/Code.gs. */

  /* Date format used when the sheet writes dates like 03/04/2026: "DMY" or "MDY" */
  DATE_ORDER: "DMY",

  /* Column headers. Matching ignores case, spaces and symbols.
     If a header in your sheet is named differently, add its name to the list. */
  MAIN: {
    date:     ["Date","Day"],
    week:     ["Week"],
    category: ["Campaign Category","Category","Campaign Type"],
    channel:  ["Channel","Platform"],
    cost:     ["Cost","Spend","Amount Spent"],
    imp:      ["Impressions","Impr"],
    clk:      ["Clicks"],
    ord:      ["GA4 Orders","Orders","Transactions","Purchases"],
    ses:      ["Sessions"],
    es:       ["Engaged Sessions"],
    atc:      ["Add to Cart","ATC"],
    vil:      ["View Item List","VIL"],
    v:        ["Views","Video Views"],
    cv:       ["Completed Views","Video Completions"],
    is:       ["Impression Share","Impr Share","Search Impr Share","Search Impression Share","IS"],
    t_cost:   ["Target Cost","Cost Target","Target Spend","Budget"],
    t_imp:    ["Target Impressions","Impressions Target"],
    t_clk:    ["Target Clicks","Clicks Target"],
    t_ord:    ["Target Orders","Target GA4 Orders","Orders Target"],
    t_ga:     ["Target GAs","Target SG GAs","GAs Target","Target GA"],
    t_ses:    ["Target Sessions","Sessions Target"]
  },
  SG: {
    date:     ["Date","Day"],
    week:     ["Week"],
    so:       ["Daily Orders","SG Orders"],
    ga:       ["Daily GAs","SG GAs"]
  },

  /* Channel shown on each category page when the sheet has no Channel column */
  CHANNELS: {"Bing":"Bing Ads","Brand Search":"Google","Generic":"Google","Google Competitors":"Google","Meta":"Meta Ads","PMax":"Google","DSA":"Google","Demand Gen":"Google","TikTok":"TikTok Ads","Taboola":"Taboola Ads","Affiliate":"Affiliate","Branding":"Google Brand"}
};
/* ===================================================================== */
