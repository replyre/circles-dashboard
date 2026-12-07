# Circles.Life WoW Dashboard

Week-on-week dashboard. Data is **pushed** from the Google Sheet by Apps Script, and only people with a Circles Google Workspace account can see it.

```
Google Sheet ── Apps Script (on change + every 5 min + "Sync now") ──POST /api/sync──► Vercel
                                                                                       │ stores snapshot (Upstash Redis)
Browser ── Google sign-in (Circles only) ── GET /api/data ◄────────────────────────────┘
```

Why push and not pull: Circles' Workspace blocks "Anyone" web-app deployments, so Vercel can't call the sheet. Apps Script can still send data out.

## Files
| Path | What |
|---|---|
| `public/index.html` | The hub (Overview + Daily, Weekly, Monthly, Activation). Shows the signed-in user, the sync time and the Export HTML button. |
| `public/js/hub.js` | Hub logic: loads `/api/data` and `/api/notes`, opens the views in iframes, Overview tiles, export. |
| `public/js/loader.js` | Turns each tab's CSV into the data a view needs (column matching, dates, targets vs actuals). |
| `public/views/` | The four views (`daily.html`, `weekly.html`, `monthly.html`, `activation.html`) and their scripts (`tracker.js`, `weekly.js`, `activation.js`). |
| `public/config.js` | Tab ids (`TABS`), date order, column names (`COLS`) and channel names. |
| `public/login.html` | The sign-in page. |
| `api/sync.js` | Receives the sheet tabs from Apps Script (gzipped). Needs header `X-Sync-Secret`. |
| `api/data.js` | Returns the latest tabs (`sheets`, keyed by tab id) and the shared notes to signed-in users only. |
| `api/notes.js` | Shared commentary: GET all notes, POST to save/clear. Every save is logged with who and when. |
| `api/notes-log.js` | Notes log for the Apps Script (`X-Sync-Secret`). |
| `api/auth/*` | Google sign-in, callback (checks Workspace domain), logout. |
| `lib/` | Session cookie, storage (Redis on Vercel, `data/snapshot.json` locally), helpers. |
| `apps-script/Code.gs` | Paste into the sheet (Extensions > Apps Script). |
| `scripts/` | `make-sample.js` and `push-csv.js` still build and send the **old two-tab** format. The hub needs the four tabs above, so update them before use. |
| `dev-server.js` | Local server that runs `public/` + `api/` like Vercel. |

No npm dependencies. Node 20+.

## Run locally
```
cp .env.example .env.local      # fill SYNC_SECRET, SESSION_SECRET; set AUTH_DISABLED=1 to skip sign-in
npm run dev                     # http://localhost:3000
npm run sample                  # in a second terminal: loads fake data
```
Real data locally: download both tabs as CSV (File > Download > CSV) into `data/`, then
`node scripts/push-csv.js data/<main>.csv data/<sg>.csv`.

## Deploy to Vercel
1. **Import** this folder as a Vercel project (Framework preset: Other). Any Vercel account works.
2. **Storage:** Project > Storage > Marketplace > **Upstash Redis** (free) > connect. It adds `KV_REST_API_URL` / `KV_REST_API_TOKEN`.
3. **Google sign-in keys:** Google Cloud Console > APIs & Services
   - OAuth consent screen: **Internal** if the project is in Circles' Google Cloud (best), otherwise External + Publish app. Scopes: email, profile, openid only.
   - Credentials > Create OAuth client ID > Web application. Authorised redirect URI: `https://<your-app>.vercel.app/api/auth/callback` (add `http://localhost:3000/api/auth/callback` to test locally).
4. **Environment variables** (Project > Settings > Environment Variables): `SYNC_SECRET`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_DOMAINS` (e.g. `circles.co`), optionally `APP_URL`. Redeploy.
5. **Apps Script:** paste `apps-script/Code.gs` into the sheet. Script properties: `SYNC_URL` = `https://<your-app>.vercel.app/api/sync`, `SYNC_SECRET` = same as Vercel. Run `setup` once.
6. Open the site, sign in with a Circles account. Badge at bottom-right shows the last sync time.
7. **Turn off "Publish to web"** on the sheet (File > Share > Publish to web > Stop publishing). It is no longer needed.

## Sheet tabs the hub reads
Apps Script sends four tabs, each identified by its **tab id** (the number after `#gid=` in the browser address bar), so renaming a tab is safe:

| Tab | Tab id | Used for | Required |
|---|---|---|---|
| BOFU-Targets | 974806155 | Targets, every view | yes |
| Daily-SG-Growth | 1973108592 | SG Growth Orders, SG GAs | yes |
| Combined BOFU-TOFU | 332432165 | Daily actuals (cost, impressions, clicks, orders, sessions...), campaign tables | no |
| Monthly-Activations | 217972368 | Activation view (orders, gross activations) | no |

The ids are in two places that must match: `SHEET_IDS` in `apps-script/Code.gs` and `TABS` in `public/config.js`.
Each sync sends the tabs gzipped (`{ gz: base64 }`), because the activation tab is several MB as text.
Column headers are matched by name (see `COLS` in `public/config.js`); a missing column shows which header was not found.

## Notes ("Save notes")
- Saved on the server, so everyone sees the same commentary. The status shows who saved it and when.
- Each save (or clear) is appended to a log in Redis that is never edited.
- Each Apps Script sync (every 5 min, or **Dashboard > Sync now**) copies new log entries into a separate spreadsheet, **"Circles Dashboard - Notes Log"**, created in the Drive of whoever ran `setup`:
  - **Log**: one row per save (Log #, time, email, name, action, section, week, compared with, what happened, next actions)
  - **Current notes**: the latest note per week and section
- Open it from the sheet: **Dashboard > Open notes log**. To log into an existing spreadsheet instead, set Script property `NOTES_SPREADSHEET_ID` before running setup.
- The sheet is a copy for tracking. Editing it does not change the dashboard.
- Notes saved in the old version lived only in each person's browser and are not carried over.

## Security notes
- `/api/data` checks the session itself, so skipping the page doesn't expose data. Static files hold no data.
- Sign-in requires the Google `hd` (Workspace) claim to match `ALLOWED_DOMAINS`, so personal Google accounts using a work email are rejected.
- `AUTH_DISABLED` is ignored on Vercel.
- Rotating `SESSION_SECRET` signs everyone out. Rotating `SYNC_SECRET` needs the same change in Script properties.

## If something fails
- Sheet menu **Dashboard > Show last sync** shows the last error from Apps Script.
- "Sync failed … UrlFetchApp" permission error: Circles' admin blocks external calls from Apps Script. Fallback is the Google Sheets API with an approved service account.
- "This app is blocked" at sign-in: Circles' admin blocks outside OAuth apps. Create the OAuth client in a Circles Google Cloud project (Internal).
- Column errors on the dashboard: add the header name to `public/config.js`.
