/**
 * Circles WoW Dashboard: sheet -> dashboard sync.
 *
 * Pushes the dashboard tabs (by tab id) to the Vercel app, gzipped. No web-app
 * deployment is needed, so the "Anyone within Circles" restriction does not matter.
 *
 * SETUP (once)
 * 1. In the sheet: Extensions > Apps Script. Paste this file over Code.gs and save.
 * 2. Project Settings (gear icon) > Script properties > Add:
 *      SYNC_URL     https://<your-app>.vercel.app/api/sync
 *      SYNC_SECRET  <same value as SYNC_SECRET in Vercel>
 * 3. Select the function "setup" in the toolbar and click Run. Approve access.
 *    This adds the auto-sync triggers and runs the first sync.
 * 4. Reload the sheet: a "Dashboard" menu appears with "Sync now".
 *
 * NOTES LOG
 * Every "Save notes" on the dashboard is logged on the server. Each sync also
 * pulls new entries into a separate spreadsheet, "Circles Dashboard - Notes Log"
 * (created in your Drive on the first run; menu Dashboard > Open notes log):
 *   Log            one row per save, never edited (audit trail)
 *   Current notes  the latest note for each week/section, rebuilt each pull
 * To use an existing spreadsheet instead, set Script property NOTES_SPREADSHEET_ID.
 *
 * Keeping secrets in Script properties (not in this code) means anyone who can
 * view the script still cannot see the secret.
 */

// The tabs the dashboard reads, by tab id: the number after "#gid=" in the address bar.
// Must match TABS in public/config.js. TARGETS and SG are required; the others are sent when present.
const SHEET_IDS = { TARGETS: 974806155, SG: 1973108592, COMBINED: 332432165, ACTIVATIONS: 217972368 };
const SHEET_NAMES = { TARGETS: 'BOFU-Targets', SG: 'Daily-SG-Growth', COMBINED: 'Combined BOFU-TOFU', ACTIVATIONS: 'Monthly-Activations' };
const REQUIRED_SHEETS = ['TARGETS', 'SG'];

// Skip change-triggered syncs that come within this many seconds of the last one
// (the daily 11 am and 2 pm timer runs always catch up).
const MIN_SECONDS_BETWEEN_SYNCS = 20;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dashboard')
    .addItem('Sync now', 'syncNow')
    .addItem('Show last sync', 'showLastSync')
    .addItem('Open notes log', 'openNotesLog')
    .addToUi();
}

/** Run once from the editor: installs triggers and does a first sync. */
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'syncFromTrigger') ScriptApp.deleteTrigger(t);
  });
  const ss = SpreadsheetApp.getActive();
  ScriptApp.newTrigger('syncFromTrigger').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('syncFromTrigger').forSpreadsheet(ss).onEdit().create();
  // Daily timer runs: Apps Script starts these within the hour, so 2:30 pm runs between 2 and 3 pm
  ScriptApp.newTrigger('syncFromTrigger').timeBased().everyDays(1).atHour(11).create();
  ScriptApp.newTrigger('syncFromTrigger').timeBased().everyDays(1).atHour(14).create();
  const r = sync_(true);
  Logger.log('Setup done. First sync: ' + JSON.stringify(r));
  Logger.log('Notes log: ' + notesBook_().getUrl());
}

/** Menu item: sync and show the result. */
function syncNow() {
  const ui = SpreadsheetApp.getUi();
  try {
    const r = sync_(true);
    ui.alert('Dashboard synced', 'Rows sent per tab id: ' + JSON.stringify((r && r.rows) || {}) + '.', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Sync failed', String(e.message || e), ui.ButtonSet.OK);
  }
}

function showLastSync() {
  const p = PropertiesService.getScriptProperties();
  SpreadsheetApp.getUi().alert('Last sync: ' + (p.getProperty('LAST_SYNC') || 'never') + '\nLast error: ' + (p.getProperty('LAST_ERROR') || 'none'));
}

/** Called by the change / edit / timer triggers. */
function syncFromTrigger(e) {
  const isTimer = e && e.triggerUid && !e.source && !e.changeType && !e.range;
  try {
    sync_(isTimer);
  } catch (err) {
    console.error(err); // also saved to LAST_ERROR inside sync_
  }
}

function sync_(force) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('SYNC_URL');
  const secret = props.getProperty('SYNC_SECRET');
  if (!url || !secret) throw new Error('Set SYNC_URL and SYNC_SECRET in Project Settings > Script properties.');

  // Throttle bursts of edits
  const now = Date.now();
  const lastAt = Number(props.getProperty('LAST_SYNC_MS') || 0);
  if (!force && now - lastAt < MIN_SECONDS_BETWEEN_SYNCS * 1000) return { skipped: true };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { skipped: true };
  try {
    const ss = SpreadsheetApp.getActive();
    const sheets = {};
    Object.keys(SHEET_IDS).forEach(k => {
      const g = gridById_(ss, SHEET_IDS[k], SHEET_NAMES[k], REQUIRED_SHEETS.indexOf(k) >= 0);
      if (g) sheets[SHEET_IDS[k]] = g;
    });
    // Gzipped (base64 inside JSON): the tabs are several MB as plain text
    const zipped = Utilities.gzip(Utilities.newBlob(JSON.stringify({ sheets: sheets }), 'application/json'));
    const payload = { gz: Utilities.base64Encode(zipped.getBytes()) };

    const res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'X-Sync-Secret': secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const code = res.getResponseCode();
    const text = res.getContentText();
    if (code !== 200) throw new Error('Dashboard returned ' + code + ': ' + text.slice(0, 300));

    props.setProperties({ LAST_SYNC: new Date().toString(), LAST_SYNC_MS: String(now), LAST_ERROR: '' });
    const out = JSON.parse(text);
    // Notes problems must never stop the data sync
    try {
      out.notesPulled = pullNotes_(url, secret);
      props.setProperty('LAST_NOTES_ERROR', '');
    } catch (ne) {
      props.setProperty('LAST_NOTES_ERROR', new Date().toString() + ': ' + (ne.message || ne));
      out.notesError = String(ne.message || ne);
    }
    return out;
  } catch (e) {
    props.setProperty('LAST_ERROR', new Date().toString() + ': ' + (e.message || e));
    throw e;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Tab values exactly as displayed (same as a CSV download).
 * Looked up by tab id first; if this spreadsheet has no tab with that id, by tab name.
 */
function gridById_(ss, id, name, required) {
  const all = ss.getSheets();
  let sh = all.filter(s => s.getSheetId() === id)[0];
  if (!sh) {
    const want = String(name).trim().toLowerCase();
    sh = all.filter(s => s.getName().trim().toLowerCase() === want)[0];
  }
  if (!sh) {
    if (required) {
      throw new Error('Tab not found: "' + name + '" (tab id ' + id + '). Tabs in this spreadsheet: ' +
        all.map(s => '"' + s.getName() + '" (' + s.getSheetId() + ')').join(', ') +
        '. Update SHEET_IDS / SHEET_NAMES at the top of the script to match.');
    }
    return null;
  }
  if (sh.getLastRow() === 0) return [];
  return sh.getDataRange().getDisplayValues();
}

/* ======================= notes log ======================= */

const LOG_HEADERS = ['Log #', 'Saved at', 'Saved by', 'Name', 'Action', 'Section', 'Week', 'Compared with', 'What happened', 'Next actions'];
const CUR_HEADERS = ['Section', 'Week', 'Compared with', 'Last saved', 'Saved by', 'What happened', 'Next actions'];

/** The separate notes spreadsheet; created with both tabs on first use. */
function notesBook_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('NOTES_SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);

  const book = SpreadsheetApp.create('Circles Dashboard - Notes Log');
  const log = book.getSheets()[0].setName('Log');
  prepTab_(log, LOG_HEADERS, [60, 140, 200, 140, 80, 160, 80, 110, 420, 420]);
  prepTab_(book.insertSheet('Current notes'), CUR_HEADERS, [160, 80, 110, 140, 200, 420, 420]);
  props.setProperty('NOTES_SPREADSHEET_ID', book.getId());
  return book;
}

function prepTab_(sh, headers, widths) {
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#eef1f6');
  sh.setFrozenRows(1);
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));
}

/** Pull new log entries after LAST_NOTE_ID; append to Log and rebuild Current notes. */
function pullNotes_(syncUrl, secret) {
  const props = PropertiesService.getScriptProperties();
  const base = syncUrl.replace(/\/api\/sync\/?$/, '');
  let after = Number(props.getProperty('LAST_NOTE_ID') || 0);
  const book = notesBook_();
  const log = book.getSheetByName('Log');
  let pulled = 0, current = null;

  // Pages of up to 500 entries
  for (let page = 0; page < 20; page++) {
    const res = UrlFetchApp.fetch(base + '/api/notes-log?after=' + after, { headers: { 'X-Sync-Secret': secret }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Notes log returned ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
    const body = JSON.parse(res.getContentText());
    current = body.current;
    if (!body.entries.length) break;

    const rows = body.entries.map(e => [e.id, new Date(e.at), cell_(e.by), cell_(e.byName), e.action, cell_(e.section), cell_(e.cur), cell_(e.cmp), cell_(e.wh), cell_(e.na)]);
    const start = log.getLastRow() + 1;
    log.getRange(start, 1, rows.length, LOG_HEADERS.length).setValues(rows).setVerticalAlignment('top').setWrap(true);
    log.getRange(start, 2, rows.length, 1).setNumberFormat('dd MMM yyyy HH:mm');
    after = body.entries[body.entries.length - 1].id;
    props.setProperty('LAST_NOTE_ID', String(after)); // saved per page so a failure never duplicates rows
    pulled += rows.length;
  }

  if (pulled && current) {
    const cur = book.getSheetByName('Current notes');
    if (cur.getLastRow() > 1) cur.getRange(2, 1, cur.getLastRow() - 1, CUR_HEADERS.length).clearContent();
    if (current.length) {
      const rows = current.map(n => [cell_(n.section), cell_(n.cur), cell_(n.cmp), new Date(n.at), cell_(n.byName || n.by), cell_(n.wh), cell_(n.na)]);
      cur.getRange(2, 1, rows.length, CUR_HEADERS.length).setValues(rows).setVerticalAlignment('top').setWrap(true);
      cur.getRange(2, 4, rows.length, 1).setNumberFormat('dd MMM yyyy HH:mm');
    }
  }
  return pulled;
}

/** Sheets cells hold at most 50,000 characters; a leading = would become a formula. */
function cell_(t) {
  t = String(t || '');
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t.length > 49000 ? t.slice(0, 49000) + ' …(truncated)' : t;
}
