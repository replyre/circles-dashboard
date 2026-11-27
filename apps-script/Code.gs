/**
 * Circles WoW Dashboard: sheet -> dashboard sync.
 *
 * Pushes the two dashboard tabs to the Vercel app. No web-app deployment is
 * needed, so the "Anyone within Circles" restriction does not matter.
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
 * Keeping secrets in Script properties (not in this code) means anyone who can
 * view the script still cannot see the secret.
 */

// Tab names in this spreadsheet
const TAB_MAIN = 'BOFU-Targets';
const TAB_SG = 'Daily-SG-Growth';

// Skip change-triggered syncs that come within this many seconds of the last one
// (the 5-minute timer always catches up).
const MIN_SECONDS_BETWEEN_SYNCS = 20;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Dashboard')
    .addItem('Sync now', 'syncNow')
    .addItem('Show last sync', 'showLastSync')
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
  ScriptApp.newTrigger('syncFromTrigger').timeBased().everyMinutes(5).create();
  const r = sync_(true);
  Logger.log('Setup done. First sync: ' + JSON.stringify(r));
}

/** Menu item: sync and show the result. */
function syncNow() {
  const ui = SpreadsheetApp.getUi();
  try {
    const r = sync_(true);
    ui.alert('Dashboard synced', 'Rows sent: ' + r.rows.main + ' (' + TAB_MAIN + '), ' + r.rows.sg + ' (' + TAB_SG + ').', ui.ButtonSet.OK);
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
    const payload = { tabs: { main: grid_(ss, TAB_MAIN), sg: grid_(ss, TAB_SG) } };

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
    return JSON.parse(text);
  } catch (e) {
    props.setProperty('LAST_ERROR', new Date().toString() + ': ' + (e.message || e));
    throw e;
  } finally {
    lock.releaseLock();
  }
}

/** Tab values exactly as displayed (same as a CSV download). */
function grid_(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Tab not found: "' + name + '". Fix TAB_MAIN / TAB_SG at the top of the script.');
  if (sh.getLastRow() === 0) return [];
  return sh.getDataRange().getDisplayValues();
}
