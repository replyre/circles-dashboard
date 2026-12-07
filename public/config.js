/* =====================================================================
   SHEET SETTINGS: the only file you normally edit
   ===================================================================== */
window.CONFIG = {
  /* The sheet link (normal link shared as "Anyone with the link can view", or the File > Share > Publish to web link) */
  SHEET_URL: "https://docs.google.com/spreadsheets/d/1Rls7jDRusEFwEWhHRXaUJpUlhNr1JcG8s5sOC16TZu4/edit?",

  /* Tab ids: open the tab in Google Sheets and copy the number after "#gid=" in the address bar. Numbers only, not tab names. */
  TABS: {
    TARGETS:  "974806155",          // BOFU-Targets        (required) targets + daily actuals by campaign category
    SG:       "1973108592",         // Daily-SG-Growth     (required) Daily Orders (SG Growth Orders) and Daily GAs
    COMBINED: "332432165",    // Combined BOFU-TOFU  (recommended) impression share, campaign tables, activation-view cost
    ACTIVATIONS: "217972368" // Monthly-Activations (Activation view) one row per transaction with ACTIVATION_FLAG
  },

  /* How dates like 03/04/2026 are written: "DMY" (3 April) or "MDY" (4 March) */
  DATE_ORDER: "DMY",

  /* Monthly-Activations writes dates like 3/1/2026 = 1 March ("MDY"). Its MONTH column is used when present. */
  ACT_DATE_ORDER: "MDY",

  /* Where the Daily, Weekly and Monthly views take their actual numbers (Cost, Impressions, Clicks, Orders, Sessions, ...):
     "combined" = the Combined BOFU-TOFU tab (default), "targets" = the actual columns of BOFU-Targets.
     Targets always come from BOFU-Targets; SG Growth Orders and Activations always come from Daily-SG-Growth. */
  ACTUALS_FROM: "combined",

  /* Activation view, matching the sheet: orders = SUM of TRANSACTIONS, gross activations = SUM of ACTIVATION_FLAG.
     "transactions" (default) adds up TRANSACTIONS; "rows" counts every row as one order instead. */
  ACT_ORDER_COUNT: "transactions",

  /* Daily and Monthly trackers, "Activations" (and CPGA = cost ÷ activations):
     "activations" = SUM of ACTIVATION_FLAG per day from the Monthly-Activations tab (default);
     "sg" = the Daily GAs column of Daily-SG-Growth. SG Growth Orders always come from Daily-SG-Growth. */
  TRACKER_GA_FROM: "activations",

  /* Activation view cost (for CPO and CPGA): taken from Combined BOFU-TOFU. For any month where Combined has no cost,
     use the Cost column of BOFU-Targets instead (true), or leave that month without cost (false). */
  ACT_COST_FALLBACK: true,

  /* Daily-SG-Growth writes dates without a year ("Mar 1"). Its first row is taken to be in this year;
     leave null to use the year of the first BOFU-Targets date. The year moves on when the month goes back (Dec -> Jan). */
  SG_START_YEAR: null,

  /* Column headers. Matching ignores case, spaces and symbols. If a header in your sheet is named differently, add it to the list. */
  COLS: {
    TARGETS: {
      date:["Date","Day"], week:["Week"], funnel:["Funnel Stage","Funnel Type","Funnel"],
      category:["Campaign Category","Category"], channel:["Channel","Platform"], crm:["CRM Match"],
      cost:["Cost","Spend"], imp:["Impressions","Impr"], clk:["Clicks"],
      ord:["Orders","GA4 Orders"],                       // GA4 orders
      ses:["Sessions"], es:["Engaged Sessions"], atc:["ATC","Add to Cart","Add to Carts"], vil:["VIL","View Item List","Item-list view events"],
      v:["Views","Video Views"], cv:["Completed Views","Video Completions"],
      t_cost:["Target Cost"], t_imp:["Target Impressions"], t_clk:["Target Clicks"], t_ord:["Target Orders"], t_ga:["Target GAs"], t_ses:["Target Sessions"]
    },
    SG: {
      date:["Date","Day"], week:["Week"],
      so:["Daily Orders"],                               // column L: SG Growth Orders
      ga:["Daily GAs"]                                   // gross activations (SG GAs)
    },
    COMBINED: {
      date:["Date","Day"], funnel:["Funnel Type","Funnel Stage"], channel:["Channel"], crm:["CRM Match"],
      category:["Campaign Category","Category"], campaign:["Campaign","Campaign Name"],
      cost:["Cost"], imp:["Impressions"], clk:["Clicks"],
      is:["Impr share","Impression Share","Search Impr Share"], tis:["Impr. Share (Top)","Top Impression Share","Search Top IS"],
      ses:["Sessions"], es:["Engaged sessions"], vil:["Item-list view events"], atc:["Add to carts"],
      ord:["Ecommerce purchases","GA4 Orders"],          // GA4 orders (the ads "Conversions" column is not used)
      v:["Views","Video Views"], cv:["Completed Views","Video Completions","Video played to 100%"]
    },
    ACTIVATIONS: {
      date:["DATE","Date"], month:["MONTH","Month"], category:["Campaign Category"],
      source:["SESSION_SOURCE_MEDIUM","Source / Medium"], campaign:["SESSION_CAMPAIGN_NAME","Campaign"],
      trans:["TRANSACTIONS"], flag:["ACTIVATION_FLAG"], gc:["GROWTH_CHANNEL_TAGGING","Growth Channel"]
    }
  },

  /* Channel shown on each category page when the sheet has no Channel column */
  CHANNELS: {"Bing":"Bing Ads","Brand Search":"Google","Generic":"Google","Google Competitors":"Google","Meta":"Meta Ads","PMax":"Google","DSA":"Google","Demand Gen":"Google","TikTok":"TikTok Ads","Taboola":"Taboola Ads","Affiliate":"Affiliate","Branding":"Google Brand"}
};
