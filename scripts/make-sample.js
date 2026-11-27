// Writes fake but realistic CSVs (same headers as the real tabs) for local testing.
//   node scripts/make-sample.js   -> data/sample-main.csv, data/sample-sg.csv
const fs = require("fs");
const path = require("path");

const out = path.join(__dirname, "..", "data");
fs.mkdirSync(out, { recursive: true });

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jitter = (v, p = 0.15) => v * (1 + (rnd() * 2 - 1) * p);
const money = v => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = v => Math.round(v).toLocaleString("en-US");
const dmy = d => String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
const csv = rows => rows.map(r => r.map(c => (/[",\n]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n");

// name, channel, daily cost, CPM-ish impressions per $, CTR, CVR
const CATS = [
  ["Brand Search", "Google", 900, 40, 0.12, 0.09],
  ["Generic", "Google", 1400, 90, 0.04, 0.02],
  ["Google Competitors", "Google", 300, 70, 0.035, 0.015],
  ["PMax", "Google", 1100, 300, 0.012, 0.02],
  ["Meta", "Meta Ads", 1600, 450, 0.01, 0.012],
  ["Bing", "Bing Ads", 250, 60, 0.05, 0.03],
  ["TikTok", "TikTok Ads", 700, 800, 0.006, 0.006],
];

const start = new Date(2026, 9, 5); // Mon 5 Oct 2026
const days = 49;
const main = [["Circles.Life BOFU targets (SAMPLE DATA)"], [], ["Date", "Week", "Campaign Category", "Channel", "Cost", "Impressions", "Clicks", "GA4 Orders", "Sessions", "Engaged Sessions", "Add to Cart", "View Item List", "Impression Share", "Target Cost", "Target Impressions", "Target Clicks", "Target Orders", "Target GAs", "Target Sessions"]];
const sg = [["Date", "Week", "Daily Orders", "Daily GAs"]];

for (let i = 0; i < days; i++) {
  const d = new Date(start); d.setDate(d.getDate() + i);
  const wk = "W" + (Math.floor(i / 7) + 41);
  let orders = 0;
  for (const [name, ch, cost, ipd, ctr, cvr] of CATS) {
    const c = jitter(cost), imp = c * jitter(ipd), clk = imp * jitter(ctr), ord = clk * jitter(cvr), ses = clk * jitter(0.85);
    orders += ord;
    main.push([dmy(d), wk, name, ch, money(c), int(imp), int(clk), int(ord), int(ses), int(ses * 0.6), int(ses * 0.08), int(ses * 0.4),
      name.includes("Search") || name === "Generic" || name === "Google Competitors" ? (jitter(0.55, 0.3) * 100).toFixed(1) + "%" : "",
      money(cost), int(cost * ipd), int(cost * ipd * ctr), int(cost * ipd * ctr * cvr), int(cost * ipd * ctr * cvr * 0.7), int(cost * ipd * ctr * 0.85)]);
  }
  sg.push([dmy(d), wk, int(orders * jitter(1.1)), int(orders * jitter(0.75))]);
}

fs.writeFileSync(path.join(out, "sample-main.csv"), csv(main));
fs.writeFileSync(path.join(out, "sample-sg.csv"), csv(sg));
console.log(`Wrote ${main.length} + ${sg.length} rows to data/sample-*.csv`);
