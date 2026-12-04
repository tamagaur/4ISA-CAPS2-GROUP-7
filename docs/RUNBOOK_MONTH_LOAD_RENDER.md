# Runbook: deploy the team branch "Main-Front-&-Back" to Render and Vercel (kelvin-be until the rename of 2026-12-03), then load a month on live from the Data Management page (morning of 2026-12-01)

Dated record (2026-11-30, written for Yuan, who clicks the dashboards; Kelvin's brief of 2026-11-30). No value of any secret appears here, only
variable names. Background and the full variable table: `docs/DEPLOY_AND_TEST_2026-11-13.md` (section 2). The load itself:
`docs/MONTH_LOAD_RUNBOOK.md`. What was proven the night before, on a restored copy of live and through the same HTTP routes the page calls: STATE.md,
"DATA MANAGEMENT AND SUMMARY V2".

Every step says what to click or type and how to tell whether it worked. If a step does not look like "Worked", stop at that step: the
"Stop signs" section at the end lists what to do.

## 0. Before you start (5 minutes)

| # | Do | Worked |
|---|---|---|
| 0.1 | On GitHub, open `https://github.com/tamagaur/4ISA-CAPS2-GROUP-7/commits/Main-Front-&-Back` (since 2026-12-03; kelvin-be is kept identical to it) | The newest commit is the one Kelvin named in the session report. Write down its first 12 characters: this is **THE COMMIT** below |
| 0.2 | Have the month's sales file ready. Without a real SSM file, make the generated March file on a machine with the repo and the live `.env`: `python -m scripts.make_demo_sales_file --month 2026-03` (read-only) | It prints `709 generated 2026-03 rows written to ...local\demo\sales_2026-03.csv` (or the path you gave with `--out`) |
| 0.3 | Agree who is the only person loading. One load at a time; nobody decides orders on the Reorder page while it runs | Everyone on the call has said yes |

## 1. Supabase: take a backup BEFORE anything else

| # | Do | Worked |
|---|---|---|
| 1.1 | On the machine with the live `.env`, in the repo folder: `python -m scripts.backup_everything` (read-only; several minutes) | Its last line is `RESULT: PASS - every table's rows and structure are backed up, and every file matches its manifest`, and a new folder `backups/full_backup_<stamp>/` exists with a `README.txt` |
| 1.2 | Write the folder name down | You have it on paper or in the chat |
| 1.3 | (Optional, a second copy) Supabase dashboard > the project > **Database** > **Backups**: note the newest automatic backup's time, if the plan has them | A time from the last 24 hours, or the page says the plan has none (then 1.1 is the only backup, and it is enough) |

The load also saves its own rollback point inside the database (schema `demo_revert_m202603`) before it writes anything. That is what the page's
Roll back button restores. The backup in 1.1 is for the case where the page itself cannot be used.

## 1b. Supabase: apply migration 0082 (added 2026-11-30; Yuan, after 1.1)

0082 adds two tables, `month_upload` (the files uploaded on the Data Management page) and `batch_run` (each load's stage timing). Without them the page
still works, but it keeps the files and the timing on Render's own disk, which Render empties on every restart or redeploy, and the page says so in an
orange note. Additive only: 2 tables created, no row of any other table touched. Tested 2026-11-30 on a local restore of that morning's Mumbai dump
(applied, applied again as a no-op, rehearsed); never applied to live by a session.

| # | Do | Worked |
|---|---|---|
| 1b.1 | On the machine with the live `.env`, in the repo folder, at THE COMMIT: `python -m scripts.run_canonical_load --schema public --target-public --schema-only --rehearse --lock-timeout-ms 5000 --statement-timeout-ms 60000` | It lists `applied (uncommitted) ...0082_month_upload_and_batch_run.sql` and ends `ROLLBACK complete. 'public' is UNCHANGED. No schema_migrations row written.` |
| 1b.2 | The same without `--rehearse` and the two timeouts: `python -m scripts.run_canonical_load --schema public --target-public --schema-only` | It lists `skipped ...` for 0001 to 0081, then `applied ...0082_month_upload_and_batch_run.sql`, then `--schema-only: 'public' is migrated. No loads. Exiting.` |
| 1b.3 | Tell Kelvin it is applied | He updates STATE.md's migration line (0082 moves from "written and NOT applied" to the ledger: 83 rows) in the next commit; until then `check.sh --live` fails that one line, by design |

If 1b is skipped, everything below still works; files uploaded before a Render restart must then be uploaded again.

## 2. Render: deploy the backend from "Main-Front-&-Back"

| # | Do | Worked |
|---|---|---|
| 2.1 | Render dashboard > the backend web service (`fourisa-caps2-group-7`) > **Settings** > **Build & Deploy** > **Branch**: `Main-Front-&-Back` (set by the team on 2026-12-03, the repository's default branch; it was `kelvin-be` before). The repository must be `tamagaur/4ISA-CAPS2-GROUP-7`. Nothing to change if it already says so | The Settings page shows Branch `Main-Front-&-Back` |
| 2.2 | Same page: Build command `pip install -r requirements.txt`; Start command `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`; Health check path `/health` | As written |
| 2.3 | **Settings** > **Instance type**: at least **Starter** (512 MB, 0.5 CPU). Measured 2026-11-30 in a Linux container with that limit (API running and polled, cold cache), on the code of this runbook: March and April each finish with no process killed, holding about 325 MB that cannot be given back (process memory 308-314 MB plus about 14 MB kernel), and they also finish under a hard 400 MB cap (and a 350 MB cap) with every table identical. The Free type (0.1 CPU) finished in 413 s on 2026-11-29, and it sleeps when idle. One size up (Standard, 2 GB) gives room if you can | The instance type shows Starter or larger |
| 2.4 | **Environment**: these names must exist (values from the existing service or from Kelvin; never paste them in a chat): `SUPABASE_DB_URL` (transaction pooler, port 6543), `SUPABASE_DIRECT_URL` (same, port 5432: the load's long reads use it), `JWT_SECRET_KEY`, `CORS_ALLOWED_ORIGINS` (= `https://ssm-dsd.vercel.app`, no trailing slash), `FRONTEND_URL`, `APP_ENV` (= `production`), `MFA_ENCRYPTION_KEY` (copy, never replace). Optional: `MFA_ENABLED`, `MFA_REQUIRED_ROLES`, the five `SMTP_*`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ALGORITHM`, `JWT_EXPIRY_HOURS` | All seven required names are listed |
| 2.5 | The same page must NOT have: `MONTHLY_BATCH_ENABLED`, `DM_DEMO_ENABLED`. `SUPABASE_KEY` is read by nothing and may stay or go | Neither of the first two is there. **If `MONTHLY_BATCH_ENABLED` is there, delete it**: with it, the page goes back to "practice" mode rules |
| 2.6 | Top right: **Manual Deploy** > **Deploy latest commit** | The Events tab shows "Deploy started" for THE COMMIT |
| 2.7 | Wait for **Deploy live** (Logs tab: `Application startup complete.` then `Uvicorn running on http://0.0.0.0:...`) | "Live" with a green dot, usually 3 to 8 minutes for a build |
| 2.8 | In a browser: `https://fourisa-caps2-group-7.onrender.com/health` | `{"status":"ok","commit":"<12 characters>"}` and the 12 characters equal THE COMMIT. `unknown` or another commit: the deploy did not take, go back to 2.6 |

## 3. Vercel: point the frontend at Render

| # | Do | Worked |
|---|---|---|
| 3.1 | Vercel > the project (`ssm-dsd`) > **Settings** > **Git** > Production Branch: `Main-Front-&-Back` (set by the team on 2026-12-03; `kelvin-be` before); **Root Directory** `frontend` | As written |
| 3.2 | **Settings** > **Environment Variables**: `VITE_API_URL` = `https://fourisa-caps2-group-7.onrender.com` (the Render address, no trailing slash), for Production | Shown on the list. The build refuses to finish without it or with a trailing slash, and says so |
| 3.3 | **Deployments** > the newest > **...** > **Redeploy** (the variable is read when the site is BUILT, so a change needs a redeploy) | Status "Ready" |
| 3.4 | Open `https://ssm-dsd.vercel.app/login`, sign in as an admin without two-step sign-in | The Dashboard opens. If the server was asleep, the login page says "the server is waking up" for up to about a minute and a half, then opens |

## 4. Check the Data Management page before loading

| # | Do | Worked |
|---|---|---|
| 4.1 | Click **Data Management** in the menu | "Loading monthly processing..." for up to about 15 s, then the Monthly Data Processing panel. **Not** "Not Found" |
| 4.2 | Read the panel's top | No orange "Loading is switched off on this server" note. That note means the month-load attestation does not match the deployed code: stop (see stop signs) |
| 4.3 | Look at the processing month and Loaded months | Processing month **March 2026**; Loaded months: none |
| 4.3b | Look at step 1, **Upload files** | No orange note "Uploaded files are kept on this server only until it restarts" (that note means 1b was not applied: fine, but upload and run on the same day). An orange reminder at the top, "March 2026 closed on 31 March 2026: 0 of 1 files uploaded", is expected until the file is in |
| 4.4 | Open Reorder in another tab | Cycle Mar 2026, 108 rows, 323,868 pieces (the plan before the load; the merged re-codes, live since 2026-12-03. It was 115 / 330,212 before that) |

## 5. The live load, step by step

| # | Do | Worked |
|---|---|---|
The page has two buttons since 2026-11-30: **Upload files** (step 1, any time, as often as needed) and **Run analytics** (step 3). They are used
separately: uploading never loads anything; only Run analytics does.

| # | Do | Worked |
|---|---|---|
| 5.1 | Step 1 > **Upload files** > pick the file of step 0.2 (one file, or several files that together make the month, in one go or in several uploads) | Within about 30 s per file the list under the button shows each file: its name, when and by whom it was uploaded, and its check: **Passed**, "709 products for March 2026" (for one whole file). Under the list: "Every required file for March 2026 is uploaded (1 of 1)". The reminder at the top disappears. A refusal shows "<file> was not accepted." and the reason in words (wrong month, already loaded, a product already in another uploaded file, a malformed file): nothing was changed |
| 5.1b | (Only if a file was wrong) Upload the corrected file **under the same name** (it replaces the old one), or press **Remove** beside the wrong file | The list shows the right files only |
| 5.2 | (Optional) Step 2 > **Check the Files Again** | Every file is read and checked against the database again; each row's check is updated. The checklist turns green except the step that needs decisions; it names "61 orders of the 2026-03 plan still await a decision" (64 before the merged re-codes of 2026-12-03) |
| 5.3 | Step 3: choose Calendar factor **On** (the only choice live accepts), then **Run analytics**. In the dialog, check it reads "Calendar factor: On (as the live forecast)", tick **Accept the 61 orders that still wait for a decision, at the recommended quantity.**, then **Confirm and Run** | The dialog closes; the steps start and show elapsed time; a "Stage timing so far" table appears under the step and grows as stages finish. If **Run analytics** is greyed out, the lines under it say why: a required file still missing (named), the month not closed yet (with the date it becomes available, Asia/Manila time), the calendar factor not chosen |
| 5.4 | Wait. Do not reload or click anything else. Watch Render > the service > **Logs** and **Metrics** | See "What normal looks like" below |
| 5.5 | When the steps finish | The panel says the month is loaded; Loaded months lists **March 2026** with a Roll back button; a banner appears on every page: "Generated sales. Sales for March 2026 is generated: SSM has not sent that month..." |
| 5.6 | Reorder page | Cycle **Apr 2026**, **126 rows, 96 ordering, 1,004,464 pieces**: what Render (Linux) should show, from the Linux rehearsal of 2026-12-03 (the March file of step 0.2 loaded into a restore of the merged copy, code 17057de, in a Linux container of 512 MB / 0.5 CPU like Render Starter; local/infra_capacity_2026-11-29/linux_1203/). The Windows rehearsal of the same data gave 126 rows / 987,558 pieces (97 ordering): the difference is XGBoost's sampling, which draws differently on Windows (STATE.md MEMORY AND PLATFORM). Report the figure before using it |

**What normal looks like.**
- Duration: 1 to 4 minutes on a local copy (2026-11-30: the HTTP rehearsal, 100 to 230 s per load on Windows; the 512 MB / 0.5 CPU Linux container, 72 to 196 s; on the merged data, 2026-12-03: 193 s in that Linux container, of which the forecast 91 s and the plan with its summary tables 79 s, and 402 s for the first load over HTTP on Windows).
  Render's CPU and the network to Supabase add time that was never measured. Up to about 10 minutes is plausible; see the stop signs for when to stop waiting.
- Render's log shows the API's own request lines, about one `GET /batch/job` every 2 seconds, each answered 200. The load's own output goes to its
  job file, not to Render's log. The page shows its stages in this order:
  1. `[load] running: 2026-03 (709 products ...)`
  2. `rollback point saved`
  3. `61 waiting orders ... accepted`
  4. `709 sales rows ... written`
  5. `[abc] running`, `[forecast] running`, `[lp] running`, `[marts] refreshed`
  6. `[load] 2026-03 is loaded: the 2026-04 plan is ... rows, ... pieces`
- Memory (Render > Metrics > Memory): it rises during the forecast step. What Render's meter shows depends on whether it counts file cache:
  measured 2026-11-30 in the 512 MB Linux container, the memory that cannot be given back peaks at about 325 MB; counted the way `docker stats`
  counts (with the cache the kernel keeps active), about 421-427 MB; with all cache, the full 512 MB, which is normal and harmless (the kernel
  hands cache back on demand). The load also completed inside a hard 400 MB limit. Stop only on an "Out of memory" event or a restart (stop signs).

## 6. Rolling back (admin only)

| # | Do | Worked |
|---|---|---|
| 6.1 | Data Management > Loaded months > **Roll back March 2026** > **Yes, roll back** | The steps run; about 30 s on the copy |
| 6.2 | When it ends | Loaded months: none; no banner; the processing month is March 2026 again |
| 6.3 | Reorder page | Cycle Mar 2026, **108 rows, 323,868 pieces**: exactly the plan before the load (proven on the merged copy 2026-12-03, 11 of 11 steps exact) |

Rolling back March also removes any month loaded after it (the dialog says so). Decisions made on the Reorder page after the load are put back too;
the Audit Log keeps their entries.

## 6b. After the first live load: record the stage timing as the benchmark (added 2026-11-30)

Every load and rollback started from the page records when each stage started and ended. The table is under step 3 ("Stage timing of the last
load"), and the earlier loads are listed under it ("Earlier loads, for comparison"). The first load on Render is the first time these stages
are timed on Render and Supabase. Keep it as the benchmark later loads are compared with.

| # | Do | Worked |
|---|---|---|
| 6b.1 | Right after 5.5, on Data Management, scroll to step 3 > **Stage timing of the last load** | A table: one row per stage with its start, end and duration, then Total, Database writes (all), Summary tables (all) and Not in any stage |
| 6b.2 | Save it twice: a screenshot of the table, and the same figures from the API: in the browser, while signed in, open `https://fourisa-caps2-group-7.onrender.com/batch/runs?limit=1` (or ask Kelvin to fetch it with the token) and save the page as `benchmark_first_live_load.json` | The JSON's `runs[0].timing.rows` are the rows of the table; `storage` says `database` (1b applied) or `server_disk` |
| 6b.3 | Send both to Kelvin for STATE.md | The benchmark is on record with its date and THE COMMIT |

**How to read the table.**
- Rows run in time order. An indented row ran inside the step above it, in another process. Example: the forecast writes its rows and
  refreshes the summary tables itself, and the LP refreshes them again.
- **Validation** has two rows: the page's checks before the run starts, and the load re-reading its file before it writes anything.
- **Database writes** rows are the writes: the rollback point, the accepted orders, the sales rows, the classification rows, the forecast
  rows and the plan rows. "Database writes, all" is their sum.
- **Summary tables refreshed** appears three times (inside the forecast, inside the LP, and at the end). "Summary tables, all" is their sum.
- **XGBoost** is the time spent inside XGBoost's training and prediction, summed over its calls (the row says how many). Its start and end
  are the first and last call, so its duration is shorter than end minus start: the routing of other products runs between the calls.
- **Not in any stage** is start-up of the processes and the reads between stages.
- **Total** is the whole job, from the page's checks to the last line.

**What the local rehearsal measured (2026-11-30, Windows, local Postgres; not Render).** These are for comparison only.

| Load | Total | Forecast | of which XGBoost | LP step | Summary tables, all | Database writes, all |
|---|---|---|---|---|---|---|
| March (first load of the copy) | 139 s | 61 s | 6 s | 43 s | 63 s | 13 s |
| April (the rehearsal's last load) | 146 s | 45 s | 6 s | 63 s | 52 s | 16 s |

Totals across the eleven loads and rollbacks: March loads 103 to 139 s, April loads 146 to 232 s, rollbacks 24 to 36 s (evidence
`local/http_rehearsal/20261130T192732/runs.json`, git-ignored). On Render expect longer: 0.5 CPU, and every query crosses the network to
Supabase.

## 7. Stop signs: abort, and what to do

| You see | Meaning | Do |
|---|---|---|
| `/health` shows a commit other than THE COMMIT, or `unknown` | Render runs another build | Do not load. Redeploy (2.6). If it repeats, check the branch (2.1) |
| Data Management says "This server has no monthly processing (it answered "Not Found")..." | The backend is an older build without `/batch` (what happened on b9e2be4) | Do not load. Redeploy the backend from "Main-Front-&-Back" |
| "Loading is switched off on this server: ..." | The attestation (`docs/MONTH_LOAD_REHEARSAL.json`) does not match the deployed code | Do not load. Tell Kelvin; it needs a rehearsal on a restored copy (about 25 minutes) |
| The upload is refused | The file is for another month, is already loaded, holds a product another uploaded file holds, or cannot be read: nothing changed | Read the reason; fix the file; do not force anything |
| **Run analytics** stays greyed out | The lines under it say why (a file missing, the month not closed, the calendar factor not chosen) | Do what the line says. Never work around a "has not closed yet": the month's sales are incomplete until then |
| An upload worked yesterday and today the list is empty | Render restarted, and 1b was not applied (files were on its disk) | Upload again; apply 1b when Yuan can |
| Steps stop with a red failed stage | The load stopped partway; the month reads "started, not finished" | Do not load another month. Roll back March (6.1); it returns to the state before the load. Keep the screen text for Kelvin |
| No stage change for 20 minutes, or an "Out of memory" event on Render, or Render restarts the service (Events: "Instance failed" / a new "Deploy live" during the load) | Stalled or killed | Wait 2 minutes, reload Data Management. If it shows March "started, not finished": Roll back March. If the page cannot roll back, stop and call Kelvin; the full backup of step 1 is the last resort (restoring it is a destructive step: never without Yuan and Kelvin agreeing) |
| After the load, the Reorder page is not 126 / 1,004,464 (the Linux rehearsal of the merged data, 2026-12-03) | A different result from the rehearsal | Do not present it, do not retry. Press **Roll back March 2026** (section 6) and send Kelvin the screen |
| After the rollback, the Reorder page is not 108 / 323,868 | The rollback did not restore the plan | Stop. Do not load again. Call Kelvin with the backup folder name from 1.2 |

## What this runbook does not prove

Render's cold start, its own request timeouts, its CPU speed and the network latency to Supabase were not measured: the first load on Render is
also the first measurement. The load runs as a background job that the page polls every 2 seconds, so no single browser request lasts for the
whole load. The longest single request is `GET /batch/status`, about 15 s on live (measured 2026-11-29). Whether SSM's next real file parses is
untested, because none exists yet.

## Appendix: every request the Data Management page makes (traced 2026-11-30 on kelvin-be)

All 11 `/batch` paths of 2026-11-30 morning (14 since the two buttons, the same day) exist on kelvin-be (`backend/routers/monthly_batch.py`, mounted always at `backend/main.py`). Every one needs `upload.run`, except
the rollback, which needs `data.rollback` (admins only). On b9e2be4, the commit Render was deploying, the router was mounted only when
`MONTHLY_BATCH_ENABLED=true` AND the database was the local throwaway server (`backend/main.py:151` there), so on Render every path below answered
FastAPI's bare 404 "Not Found". That is what the page showed.

| UI action | Method + path | Handler | Writes |
|---|---|---|---|
| Open the page; "Try again" | GET /batch/status | `monthly_batch.status` → `_live_status` (child: `scripts.demo_session status`, `scripts.batch_status`) | nothing |
| Panel opens; after each action | GET /batch/checklist | `checklist` → `checklist_for` | nothing |
| While a step runs (every 2 s) | GET /batch/job | `job` | nothing |
| Upload files (one request per chosen file) | POST /batch/files | `upload_file` → `_live_upload` (child: `scripts.month_inputs check`, which runs `demo_session.check_file`) | `app.audit_log`; the file in `public.month_upload` (0082 applied) or under git-ignored `local/monthly_batch/uploads/` on the server's disk |
| The file list, the missing files, the reminder (added 2026-11-30) | GET /batch/files | `list_files` → `month_files` | nothing |
| Remove beside a file (added 2026-11-30) | DELETE /batch/files/{id}?month= | `remove_file` | the file removed; `app.audit_log` |
| Stage timing, earlier loads (added 2026-11-30) | GET /batch/runs | `runs` → `month_store.runs` | nothing (each run is recorded when its job ends, in `public.batch_run` or `local/monthly_batch/runs/`) |
| Run Validation | POST /batch/validate | `validate` → `_validate_live` (child: `demo_session check-file`) | `app.audit_log`; a validation note under `local/monthly_batch/validation/` |
| Run the Month → Confirm and Run | POST /batch/run | `run` → `_run_live` → child `scripts.demo_session load --target-public [--accept-waiting]` | rollback-point schema `demo_revert_m<YYYYMM>`; accepted orders (`lp_recommendation`, `mart.planning_mart`, `expected_receipt`); `unilever_sku_demand_fact` (is_demo rows); then `scripts.run_month`: `abc_classification`, `forecast_result`, `mart.forecast_run`, `lp_recommendation` (safety stock `ss_i`, target `rop_i`, order `q_i`), `lp_run`, every `mart.*` table; `app.audit_log` |
| Roll back <month> → Yes, roll back | POST /batch/rollback | `rollback` → child `demo_session rollback --yes --target-public` | every changed table in app, public, mart and demo restored from the rollback point in one transaction (not `audit_log`, `month_upload`, `batch_run` or, since 2026-12-04, any account table); the point dropped; `app.audit_log` |
| Practice server only | GET /batch/feedback, POST /batch/signoff, /batch/practice-month, /batch/close | practice mode (409 `batch_local_only` on live, except feedback) | the practice copy only |
| After a load or rollback ends | GET /data-mode, GET /auth/me | `data_mode`, `auth.me` | nothing |

What the page shows when a request fails (since 2026-11-30, `frontend/src/utils/batchErrors.js`): the server's own sentence; for a bare 404,
"This server has no monthly processing (it answered "Not Found"): its backend is an older build than this page..."; for a gateway error page with no
reason (502/503/504), that a started step keeps running and to reload in a minute; for no answer at all, "The server could not be reached...".

## Rollback step 3 on Render (Dated record (2026-12-03))

A rollback on Render (cfb4f92) stopped at step 3, "PINNED FIGURES DO NOT REPRODUCE: ... hash differs": the pinned input hashes were taken on a
Windows checkout with CRLF line endings, and Render's checkout has LF. The tables were already back (step 1 commits first); only the rollback
point was left. It was cleared from Windows the same night (4 of 4 steps, plan 108 / 323,868). From 8470e09 the hashes ignore line endings,
so step 3 passes on Linux too (proven in a 512 MB / 0.5 CPU Linux container), and a rollback's stage table shows which of its four checks
failed ("Rollback 1/4" to "Rollback 3/4", then "rollback point dropped"). If a rollback ever stops again: do not load; send Kelvin the stage table.
