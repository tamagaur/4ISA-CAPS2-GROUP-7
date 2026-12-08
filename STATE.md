# STATE (current state only; reference lives in CLAUDE.md / ARCHITECTURE.md). Last verified 2026-12-03 (merged re-codes Phase 2b: check.sh --fast on the local merged copy, month load re-rehearsed EVERY STEP EXACT and 11 of 11 over HTTP; before that 2026-12-02: D6-D8 and the Data Management timer: check.sh --full on the local copy; before that Dashboard fixes D1-D5: check.sh --full on the local copy after re-pinning the pytest totals, month load re-rehearsed EVERY STEP EXACT; before that 2026-11-30 (two buttons, stage timing and local checks: 11 of 11 over HTTP with March in two uploads, outputs identical to 6187fd0; before that the memory pass: both loads fit a 400 MB cap, every table identical, re-rehearsed 11 of 11; earlier that day Data Management over HTTP 11 of 11 EXACT, Summary v2 routes, morning runbook; before that 2026-11-29 (memory and platform run: the load plus the API fits 450 MiB on Linux, Render shows the Linux plan, re-rehearsed 11 of 11 EXACT; before that 2026-11-18, close-it-out run: FSN blank captures, staff badge, Category Trends labels, closure read and re-rehearsal; master fix-and-audit sweep; scenario audit; figure provenance and demo runs 10-12 of 2026-11-17).
# Keep the `plan:` line exact: tests/invariants/test_a_plan_agreement.py fails if it disagrees with live.

CLAUDE.MD OPENING-STOCK SENTENCE CORRECTED (Dated record (2026-12-08), Kelvin's brief; docs only: no code, no database, no deploy needed). An
  accepted order counts as incoming stock in the next cycle only if due after that cycle's opening stock count; one due on or before it is
  assumed to be in the count (analytics/db/migrations/0069_rollover_ledger.sql, analytics/receipt_settlement.py). Of the record below:
  f00dc0d9 was pushed to team "Main-Front-&-Back" and team kelvin-be, Vercel status success. This commit: figure-provenance check only,
  check.sh not run.

TEMPORARY HIDE FOR THE DEFENSE, REVERT AFTER (Dated record (2026-12-09), Kelvin's brief; frontend only: no backend, route, database or Render).
  HIDE_FOR_DEFENSE in frontend/src/defenseHide.js hides the top bar's "Include sample data" switch (data mode held at real, a tab's stored choice
  not read) and the Dashboard's "Data notes" card. Nothing deleted, no test skipped. Undo: revert the one commit that added that file.
  Checked 2026-12-09, none of it on live: frontend tests 521 of 521 before and after, npm run build passes. check.sh --full not run.

UNDO ACCEPT IS ADMIN ONLY (Dated record (2026-12-08), Kelvin's brief; replaces "the same rule as Accept and Dismiss" and the 403 sentence in
  the record below). "Undo accept" is now offered only to the admin role holding lp.decide, the reverse route's own rule; a non-admin who holds
  lp.decide no longer sees it. CLAUDE.md's "a decision is made once" sentence replaced with the reversal rule. Of the record below: d85d4cc9 was
  pushed to team "Main-Front-&-Back" and team kelvin-be, Vercel status success. No backend change; Render needs no deploy. Not checked on live,
  and not clicked through in a browser again: the rule is held by frontend tests. scripts/check.sh --full on the local copy ssm_check: GREEN, 14
  of 14 steps (718 s); frontend 521 of 521 tests (71 files), Python 3,303 collected, 3,285 passed, 18 skipped (the allow-listed opt-ins, not
  run), 0 failed; run before these result lines were added. Evidence: local/check_runs/20261208T225758. Pushes of this commit authorised by
  Yuan in the brief.

UNDO ACCEPT ON THE REORDER PAGE (Dated record (2026-12-08), Kelvin's brief; frontend only: no backend, script, migration or live access).
  An accepted row now has "Undo accept" in its menu and review drawer, shown by the same rule as Accept and Dismiss (lp.decide). The Dismiss
  dialog asks for a reason (required, the same minimum as Dismiss), calls the existing POST /recommendations/{key}/reverse, and the row goes
  back to pending without a reload; a refusal shows the server's sentence. The route also requires the admin role, so a non-admin holding
  lp.decide would see the item and be answered 403. A dismissed row still has no button (docs/LIMITATIONS.md item 1).
  One older test changed on purpose: reorderView.test.js "an accepted or dismissed row has nothing left to decide" now expects the new item.
  Checked 2026-12-08, none of it on live: clicked through in a browser against the real backend on a throwaway clone of ssm_check (accept, undo
  from the menu and from the drawer, a 409; the clone dropped after). scripts/check.sh --full on the local copy ssm_check (from
  full_backup_20261206T062448Z): GREEN, 14 of 14 steps (755 s); frontend 521 of 521 tests (71 files), Python 3,303 collected, 3,285 passed, 18
  skipped (the allow-listed opt-ins, not run), 0 failed; run before these result lines were added. Evidence: local/check_runs/20261208T221101.
  Render needs no deploy for this: the route is older. Pushes to team
  "Main-Front-&-Back" and team kelvin-be authorised by Yuan in the brief; Vercel builds from the first.

DEC 7 FRONTEND PUSHED, ROUTES ANSWERING (Dated record (2026-12-08), Kelvin's brief; replaces "nothing pushed or deployed" in the record below).
  0cc4cd36 pushed fast-forward from 57ea9e0e to team "Main-Front-&-Back" and team kelvin-be. Render deployed by hand before the push: /health
  57ea9e0eabcb. Vercel status for 0cc4cd36: success. Unsigned GET on Render: /product-trend/products, /forecast-pesos and /stock-days answer 401
  (the routes exist; a made-up path answers 404). NOT checked: signed-in answers, how the new screens look, which commit Vercel production serves.

INTEGRATE/MAICA CHECKED, LOCAL ONLY (Dated record (2026-12-08), Kelvin's brief; no code change, nothing pushed or deployed). Local branch
  integrate/maica is team "Main-Front-&-Back" 57ea9e0e fast-forwarded to team maica-current-edit; tested tip 36ddd922. scripts/check.sh --full on
  the local copy ssm_check (from full_backup_20261206T062448Z; not live): GREEN, 14 of 14 steps (605 s). Frontend 504 of 504 tests (70 files),
  build passes. Python 3,303 collected, 3,285 passed, 18 skipped (the allow-listed opt-ins, not run), 0 failed. Pinned figures 51/51, evaluation
  figures 180/180, plan 108 rows / 323,868 pieces (lp_run 11). Manuscript: 265 statements, 141 agree, 124 disagree, each on record (not passed).
  Evidence: local/check_runs/20261208T190642. NOT checked: how the new screens look, against live, or on Render (/health read 6d4c3057 today,
  which has no Dec 7 routes).

DEC 7 REVISIONS, BACKEND (Dated record (2026-12-08), Kelvin's brief; branch backend/dec7-revisions from "Main-Front-&-Back" 6d4c3057; committed there,
  NOT pushed, nothing deployed; no migration, no stored data, no live access, no frontend file, nothing in the month-load closure). Four new GET
  routes (backend/routers/dec7.py: /product-trend/products, /product-trend/{sku_id}, /forecast-pesos, /stock-days) and one optional `sku` on
  GET /dashboard/stock-bridge. The expected-expiry route is NOT built: no shelf life in months and no stock age exist. Parameters and examples:
  "API for Dec 7 revisions" at the end of this file. Routes 102 to 106 (sign-in 92 to 96, named permission 77 to 81) and the pytest totals
  re-pinned in docs/CHAPTER4_CODE_FIGURES.json: the manuscript's Chapter 4 prints them, so it follows this commit only if the branch is taken.
  Checked on the local copy ssm_check (restored 2026-12-06): the 52 existing GET answers captured before the change are identical after it; plan
  108 rows / 323,868 pieces unchanged.
  CHECK RESULT (2026-12-08): `scripts/check.sh --full` on the tree committed as a335403f, on the local copy ssm_check (not live): GREEN, 14 of 14
  steps (883 s); 3,285 passed, 18 skipped (the opt-in tests), 0 failed of 3,303; frontend 498 of 498, build passes; pins 51/51.
  Evidence: local/check_runs/20261208T014709. NOT run: against live, on Render, or by the frontend against the new routes.
  PUSHED (2026-12-08, Kelvin's approval): merge f87c4418 and this note to team "Main-Front-&-Back" and team kelvin-be (fast-forward, no force). Render NOT deployed.

DATA MANAGEMENT: ONE batch_status RUN PER PAGE LOAD, AND ONE DATABASE CONNECTION IN IT (Dated record (2026-12-06), Kelvin's brief; backend and one script,
  no frontend, no migration, no live write, nothing in the month-load closure: scripts.demo_rehearsal.FILES, 110 files today, holds neither
  backend/routers/monthly_batch.py nor scripts/batch_status.py, and tests/test_demo_rehearsal.py still passes). (1) GET /batch/status and GET
  /batch/checklist on the live database wait on ONE run of scripts.batch_status (backend/shared_run.py SharedRun; read_status in
  backend/routers/monthly_batch.py shares only while those two GET routes answer), kept in memory 60 s (TTL_S), cleared by a job starting, a job
  ending, an upload, a removal and a validation; every read that decides something (the checks before a run, validate, rollback) is fresh; each
  asker gets its own deep copy, so the checklist's added `unfinished_load` never reaches the status answer. The practice copy is not shared. The
  Reorder page's accept/dismiss does NOT clear it: the decision counts in /batch/status can be up to 60 s old; POST /batch/run asks again.
  (2) scripts/batch_status.py asks on one connection and one read-only transaction (it opened six): run_month's functions are used as they are, only
  run_month._read is swapped in that process. Same JSON on live before and after (17 keys, compared once). Measured on this machine against live,
  GET only, one page load = status and checklist started together: batch_status runs 2 before, 1 after; status 18.0 s to 10.6 s, checklist 21.7 s to
  12.9 s (wall 21.7 s to 12.9 s); a second load a second later 7.8 s with 0 batch_status runs; scripts.batch_status alone 11.1-13.1 s to 4.2-4.5 s. Both
  routes' bodies equal before and after except job.server_now. Still 3 `scripts.demo_session status` runs per load (read_loaded, twice in the checklist
  once the page asks without a month); not touched. Not measured: Render. Tests: tests/backend/test_shared_status.py (17), tests/test_batch_status_one_connection.py (2).
  CHECK RESULT: `scripts/check.sh --full` at 97925384 (16:43, 759 s), on the local copy ssm_check (not live): GREEN, 14 of 14 steps; pytest 3,204 passed,
  18 skipped (the opt-in tests), 0 failed in the suite, 3,246 passed of 3,264 with the invariants (was 3,227 of 3,245: +19 new tests, re-pinned in
  docs/CHAPTER4_CODE_FIGURES.json, only those four totals changed); frontend 498 of 498, build passes; pins 51/51, evaluation figures 180/180.
  Evidence: local/check_runs/20261206T164334. Pushed to team/Main-Front-&-Back and team/kelvin-be (fast-forward, same commit). Render NOT deployed: Yuan
  presses Deploy, then checks the live page. The local branch kelvin-be (01761e62) was not moved.

DATA MANAGEMENT PAGE: THE THREE READS START TOGETHER, THE LAST ANSWERS SHOW AT ONCE (Dated record (2026-12-06), Kelvin's brief; frontend only:
  no backend, no script, no database, no Render; what /batch/status and /batch/checklist compute is unchanged). DataUpload.jsx starts GET /batch/status,
  /batch/checklist (no month: the server answers for the month in play) and /batch/runs?limit=10 in the same moment (api/monthlyBatch.js startBatchPage
  through utils/batchPage.js startTogether); before, the panel asked checklist and runs only after the status had answered. The three answers are
  kept by the existing GET cache (api/cache.js, NOT changed: DEFAULT_TTL_MS stays 0 and every other page is as before) through a per-call
  ttlMs, BATCH_KEEP_MS (a choice made here, not a measurement), so a repeat visit draws them on the first frame and reads again; invalidateCache()
  after a load or rollback, and sign-out, drop them. While the status or the checklist is being read again the panel says "Refreshing…" and every
  button that acts (Run analytics, Validate, Rollback, upload, remove, Close) is off; act() refuses too; a failed status read replaces the kept page
  with the error, so an old status is never left to act on. This is a deliberate exception to the 2026-09-23 rule in api/cache.js (nothing kept):
  this page's status is shown stale on purpose, and says so. Measured once each on this machine (headless Edge, local API on live, GET only, the
  deployed Render API not measured): first visit, mount to panel 16.7 s before, 18.6 and 21.7 s after (no change beyond the spread of single runs);
  checklist answered at 52.7 s before, 19.2 s after; repeat visit, mount to panel 15.4 s before, 0 ms after, checklist answered 32.7 s before, 19.1 s
  after. The three requests start within 1 ms of each other. Not a benchmark; says nothing about Render to Supabase. Test: utils/batchPage.test.js.
  CHECK RESULT: `scripts/check.sh --full` at e6a905ee (16:10, 872 s), on the local copy ssm_check (not live): GREEN, 14 of 14 steps; frontend 498 of 498
  node tests (487 before, 11 new in utils/batchPage.test.js), build passes; pytest unchanged (3185 passed, 18 skipped, 0 failed; 3227 of 3245 with the
  invariants); pins 51/51, evaluation figures 180/180. Evidence: local/check_runs/20261206T161030. NOT measured: the page in the deployed Render/Vercel
  build; two `batch_status` children now run at once on the server for a page load (each peaked about 32 MB working set on Windows; Render not measured).

LOCAL SCRATCH DATABASES DROPPED, RETENTION NOTE (Dated record (2026-12-06), Kelvin's brief; local only: no live, no Render, no code, no migration).
  On the local server (local/pg_throwaway, 127.0.0.1:55432) DROP DATABASE of ssm_rehearsal, ssm_http_rehearsal, ssm_recode_rehearsal,
  ssm_recode_merge and ssm_resume_test (no connection to any of them first; plain DROP, not FORCE). local/pg_throwaway 7,260,094 KB to
  4,642,580 KB by du (2,617,514 KB freed). The four kept databases (ssm_check, ssm_practice, ssm_local, ssm_challenger) connect read only;
  restoring one from a backup was not exercised. scripts/month_load_rehearsal.py, month_load_http_rehearsal.py and apply_recode_merge.py
  re-create their own copy; scripts/data_management_app.py --rehearsal names ssm_rehearsal as its default and needs --restore after this.
  Still on the server, not named by the brief: 10 scratch databases (ssm_rb_test, ssm_recode_impact, ssm_recode_final, ssm_recode_v2,
  ssm_live_standin, ssm_recode_undo, ssm_grid_recode, ssm_screens, ssm_fe_items, ssm_pre0083). docs/DATA_GOVERNANCE.md section 5 gained a
  dated note: the schedule is adopted, not built; the build is after the defence; sessions keep open rows; demo runs and failed sign-in
  audit rows stay under the section's existing rows. CHECK RESULT: check.sh --fast after the drop, on the local copy ssm_check (not live): GREEN, 9 of 9 steps,
  156 s, 0 connections beyond this machine; one run, after the doc edits.

FULL CHECK ON THE REBUILT COPY: GREEN (Dated record (2026-12-06), Yuan's brief; no code or test change, no live write).
  dd38c0f4 pushed to team/Main-Front-&-Back. `scripts/check.sh --full` started at dd38c0f4 (14:38:52, 663 s), on ssm_check restored from
  full_backup_20261206T062448Z (taken 06:28 UTC): 14 of 14 steps PASS; database: LOCAL COPY (127.0.0.1/ssm_check), not live.
  Python: 3203 collected, 3185 passed, 18 skipped (the opt-in tests), 0 failed in the whole suite, plus 42 of 42 invariants: 3245
  collected, 3227 passed, 18 skipped, 0 failed (3 of 3 real-data tests ran). Pinned figures 51 of 51; evaluation figures 180 of 180.
  Frontend 487 of 487, build passes. Evidence: local/check_runs/20261206T143853, log local/check_full_dd38c0f4_2026-12-06/.
  A doc-only commit a4a82646 (DATA_GOVERNANCE, STATE.md; another session) landed at 14:45 during the run: the tested commit is
  dd38c0f4, and the pytest step may have read either version of those two files. Proves the suite, not live itself.

CHECK COPY REBUILT FROM A FRESH LIVE BACKUP (Dated record (2026-12-06), Yuan's brief; read-only on live, no live write, no code change).
  Audit Log commit 5d64a995 is on team/Main-Front-&-Back; Vercel commit status: success. `python -m scripts.backup_everything` (read-only,
  PASS, every file matches its manifest) wrote backups/full_backup_20261206T062448Z (taken 2026-12-06 06:28 UTC; a folder, not a .dump:
  pg_dump is not installed here). ssm_check restored from it with `check_copy make --from` (plain `make` picks the newest .dump, the stale
  2026-11-30 one): 67 tables, 703,362 rows. It holds lp_run 11, cycle 2026-03-01, 108 rows, 323,868 pieces = the plan: line.
  check.sh --fast on that copy: GREEN, 9 of 9 steps. Before the rebuild the copy held lp_run 10 (115 rows) and 4 steps failed on that alone.
  The last GREEN full run on record is 2026-12-05 22:21 (d044287), on a copy from full_backup_20261202T133946Z: 51/51 and 180/180.

AUDIT LOG "WHO" CELL (Dated record (2026-12-06), Kelvin's brief; frontend only: no backend, no stored row, no database, no Render).
  A failed sign-in is stored with the actor "sha256:<hex>" (backend/routers/auth.py _email_digest) and no name. The page now shows
  "Unrecognised email" (muted) for that, the full value in the cell's tooltip; named users unchanged. Export CSV is UNCHANGED: it keeps
  the stored value in its Email column. Search also finds "unrecognised". Test: frontend/src/components/AuditWho.test.js (4 tests).
  Checked once: frontend tests 487 of 487, oxlint 0 errors, build passes. Display only; what is stored is not changed.
  NOTE: the record below says the merge c32de01 is NOT PUSHED; team/Main-Front-&-Back was d4901657 when this was written (fetched), so it is.

STOCK BRIDGE: NO TOP FIVE, PUSHED TO maica-current-edit (Dated record (2026-12-08), Audrey: "the checking should be by product instead of
  top"; Sir Catubag, Dec 7 #1.2: "wag yung ilagay yung top five, papiliin sila ng produkto"). On "All products" the Stock
  bridge card (DashboardPieces.jsx StockBridgeCard) no longer draws "Top products by stock change" (the five small bridges
  from the served top_products); it says to pick a product in "Stock on hand and pieces sold, by product" above, whose pick
  already draws that product's bridge. Their styles removed from StockBridgeChart.css; StockBridgeCard.test.js now expects
  them gone. Backend unchanged (it still serves top_products). Checked once: frontend 504 of 504, oxlint 0 errors, build.
  Committed on top of 18ea8bb and pushed to maica-current-edit (fast-forward; unprotected, no rules, read 2026-12-08).
DEC 7 FRONTEND ON KELVIN'S ROUTES, COMMITTED AND PUSHED TO maica-current-edit (Dated record (2026-12-08), Audrey: "the back
  end should follow kelvin's commit and not mine"; then "can u push this to the maica-current-edit tab"). Committed as
  ba62748 on thea-dashboardedits on top of 57ea9e0 with the #1.1 record below, and pushed to the team's maica-current-edit (unprotected,
  no rules, read 2026-12-08), a fast-forward from b2eec54, so that branch now also carries Kelvin's commits up to 57ea9e0.
  Main-Front-&-Back and kelvin-be NOT pushed. Also in it: Audrey's 6 Dec Category Trends change (no sort buttons on "Growing or
  slowing", CategoryTrends.jsx, ui/cardParts.jsx, ui/DivergingBarsSort.test.js). Staff see every fix: the staff preset holds
  dashboard.view and lp.view, the one staff account on live has no override, and the staff screenshots of all 11 places equal
  the admin ones. Fast-forwarded 6d4c305 -> 57ea9e0 (Kelvin's six commits, the Dec 7 backend); STATE.md merged
  without a conflict. Every backend change of this workspace's Dec 7 work was dropped before the merge (a stock_bridge
  `product_key`, pesos in backend/forecast_tested.py, a backend/not_counted.py, their tests; a copy is in the session's
  scratch folder only), so backend/ and tests/backend/ are exactly 57ea9e0. The frontend reads Kelvin's routes
  (frontend/src/api/dashboard.js getProductTrendProducts / getProductTrend / getForecastPesos / getStockDays):
  #1.2/#1.3 Summary card "Stock on hand and pieces sold, by product" above "Stock bridge": his drop-down (Class A first),
  GET /product-trend/{sku} for 12 or 6 months, and the picked product's bridge from GET /dashboard/stock-bridge?sku= over
  the same months; clicking a month sets the bridge's month. #1.7 "Forecast vs actual" View in: Pieces / Pesos (₱), pesos
  from GET /forecast-pesos (each product-month at its own selling price), asked only when Pesos is picked. #1.11 "Orders
  for <month>" Status line from GET /stock-days: "N days left" (his rule: stock / (plan month's forecast / its days),
  rounded down; 0 reads "under 1 day left") and "out of stock since the <month> count" (no number of days). Frontend
  only, also kept: #1.1, #1.4 heatmap/line view, #1.5 drops red, #1.6 ABC headline, #1.7 neutral lines with pink/green,
  #1.8 the evidence boxes kept with a line that their figures are read from the database and the model rule's reason
  (router.py:20-23, DEC-26), #1.10 "months of sales history (not a target)", #2.2 SKU Forecast range bar. Kelvin's pesos
  rule and "out of stock since" wording stay OPEN in his API notes. Checked once: frontend 504 of 504, build, lint 0
  errors, backend 186 passed on the merged tree (his Dec 7 tests, the stock bridge, forecast_tested, dashboard,
  test_demo_rehearsal), figure_provenance GREEN, and his three routes plus the cards read on live through a read-only API
  copy (screenshots). Render NOT redeployed: his routes answer only on a server running 57ea9e0.
DEC 7 #1.1 REALITY OVER WEEKS OF COVER, COMMITTED WITH THE RECORD ABOVE (Dated record (2026-12-07), Sir Catubag's meeting of the day; Audrey:
  "undo it and do it on the how fast card"). A first try split "Pieces sold and stock on hand" into stacked panels; it was the
  wrong card and was undone (git checkout, that card is as at 6d4c305). Now "How fast is stock moving?" (DashboardPieces.jsx
  HowFastCard) draws the reality on top, stock on hand at month end (line) and pieces sold per week, each month's average
  (bars), on one pieces axis, and the weeks-of-cover chart stacked under it, same month slots, shared hover. Frontend only,
  same served points and the existing weekly computation: no figure moves. Comments carry "Dec 7 #1.1". Checked once:
  frontend 500 of 500, build, no unused name, figure_provenance GREEN, and a headless screenshot on a read-only API copy.
PULLED AGAIN, NOT COMMITTED (Dated record (2026-12-07), Audrey: "check for any conflict in the latest push that kelvin had").
  Fast-forward d490165 -> 6d4c305 (9 commits); the only overlap was this file, both sides adding records at the top: the
  records below down to RETENTION BUILD were written in this workspace on 2026-12-06 and kept, under Kelvin's.
MAIN-FRONT-&-BACK PULLED INTO thea-dashboardedits, AND THE RECORD BELOW IS OUT OF DATE (Dated record (2026-12-06), Audrey: "check
  the main front and back for any conflicts before pulling and merging it to the current workspace"; no database, no code edit).
  Fast-forward b2eec54 -> d490165: b2eec54 is an ancestor of Main-Front-&-Back, so no conflict was possible. Since the record
  below, Kelvin pushed c32de01, c9cd093 and d490165 to the team's Main-Front-&-Back; Render /health reports d490165 (Vercel
  deploys that branch on push, not checked). d490165 makes the test expect 413, and it passes. Checked once: frontend 483 of 483,
  build, no unused name, backend 53 passed (test_sku_category, test_profile, test_sku, test_demo_rehearsal), figure_provenance
  GREEN; check.sh --full not re-run.
CHECK RUN ON d490165 (same record, later; Audrey: "run everything"; live read-only, no write). check.sh --full --live: RED on 2 of
  13 (pytest 7 failed, 3,169 passed, 21 skipped (the allow-listed opt-ins), 1 error; Chapter 4 totals: failed pinned 0, ran 8);
  every other step PASS (51 pinned figures, 180 evaluation figures, Chapter 4 code figures, invariants 42, manuscript statements,
  frontend tests and build, provenance). 6 of the 8 were dropped live connections or a failed DNS lookup: each passed when re-run
  (test_marts x2, test_planning_mart x3, test_published_snapshot). The other 2, tests/test_check_upload.py (a sales header with a
  line break in a cell is not matched), fail on this laptop at d044287, 24f5697 and 6813846 too; the code and test are unchanged
  since 09d3f16 (2026-11-04) and Kelvin's run of the day did not list them, so the cause is on this laptop (UNVERIFIED which).
CATEGORY TRENDS SORT BUTTONS REMOVED, NOT COMMITTED (Dated record (2026-12-06), Audrey: "yes remove it"; frontend only, no figure
  moves). "Growing or slowing" no longer offers Biggest first / Rises first / Drops first: with its few categories, all on
  screen, the first two gave the same order whenever every rise outsized the drops. It shows one fixed order, largest rise to
  largest drop (CategoryTrends.jsx sort="up" sorts={null}; cardParts.jsx DivergingBars draws no sort row when sorts is null).
  The Dashboard's cards keep their sort buttons. New test ui/DivergingBarsSort.test.js. Checked once: frontend 485 of 485,
  build, no unused name.
SPEED AUDIT, READ ONLY, NOTHING CHANGED (Dated record (2026-12-06), Audrey's pasted performance and retention brief, phases 1-3;
  live read inside one READ ONLY transaction, rolled back; no code edit). Measurements and scripts in local/perf_audit_2026-12-06/
  (git-ignored), taken from this laptop with the response cache bypassed, so every time is a first visit. 54 GET routes:
  34 under 1 s, 18 at 1-5 s, /dashboard 9.2 s (51 statements), /recommendations?cycle=all 36.3 s. The Reorder page's form
  (unilever, 2025-03..2026-02) 16.1 s, 14.7 s of it inside statements, most of that recommendations.py _attach_avg_pieces running
  once per cycle (0.8-1.1 s each). Month load on record 493 s, 229 s of it summary-table refreshes. Render /docs answers 200.
  The fixes and who can make them are in the session's report; none is made. recommendations.py, deps.py, marts.py and
  response_cache.py are in the month-load closure.
RETENTION BUILD DEFERRED TO AFTER THE DEFENCE (Dated record (2026-12-06), Kelvin's reply: estimate 24-37 h, no Render redeploy
  before the live demo; he writes the DATA_GOVERNANCE note). Audrey's local cleanup: local/pg_throwaway (795 MB) holds only
  postgres, ssm_local (176 MB) and ssm_practice (179 MB), none of the five to drop, so nothing was dropped; server started to list
  and stopped again. No ssm_check here, so check.sh --fast stops at its first step ("no local copy"), not from any drop.

MAICA-CURRENT-EDIT MERGED LOCALLY, NOT PUSHED: ONE TEST FAILS (Dated record (2026-12-06), Kelvin's brief; no live write, no
  migration, no analytics file). Merge commit c32de01 (b2eec546 into d044287) on the local Main-Front-&-Back; team's is still
  d044287, so Vercel and Render are unchanged. One conflict, STATE.md, both sides' records kept. The records below that say NOT
  COMMITTED or NOT PUSHED are as written on 2026-12-05. Test totals re-pinned (clean clone 3,217 to 3,239 collected).
  check.sh --full on the local copy: RED. tests/backend/test_profile.py::test_bad_pictures_are_refused[too_long] gets 413 where
  it expects 422: the branch's 1 MB JSON body cap (backend/input_guard.py, audit BE-1) answers before the route's own picture
  limit (backend/profile.py MAX_AVATAR_DATA_URL_CHARS, above the cap). It passes at d044287 and fails on b2eec546 alone. The
  profile page sends a 192 x 192 JPEG, so the page does not reach the cap. The pytest totals step fails for the same one test.
  Every other step passed; pins 51/51 and the 180 evaluation figures equal. OPEN: which answer is right (Audrey / Kelvin).
  WHEN PUSHED AND RENDER IS DEPLOYED, screen values move (Unilever, Feb 2026, compared on the local copy): pieces sold against
  Jan -31.1% to -23.8% a day; pieces above the 3-week rule 2,536,372 to 2,533,219; the ABC page's Class B tile gives B alone.
  Reference Guide 46 to 47 entries (the Chapter 4 draft says 40). kelvin-be left at d044287 (the brief named two branches).

PUSHED TO maica-current-edit, NOT DEPLOYED (Dated record (2026-12-05) night, Audrey: "push this current workspace to this
  branch .../tree/maica-current-edit"). Commit 387887a holds the work of the records below that say NOT COMMITTED (67 files),
  pushed as a fast-forward from ae230a1 to tamagaur maica-current-edit (unprotected, no rules: public API read that night).
  Main-Front-&-Back stays at d044287, so Vercel and Render serve none of it. Kelvin's f9b3d90, a890b04, fce2c09 and d044287
  are still not merged into this branch. Left out on purpose: docs/ADVISER_FEEDBACK_PLAN.md, docs/SESSION_HANDOFF_2026-11-30.md,
  package-lock.json.

LOCAL COPY MADE THE ONE TO SHOW THE ADVISER, NOT COMMITTED (Dated record (2026-12-05) night, Audrey: "do 1-3 to make my local
  copy better one to show because i will push it later to the repo, wait for my instructions"; no database write, no live
  read, no month-load closure file, the plan untouched). (1) Two of Maica's 3176d22 cuts undone, overriding her "neutral
  headline" choice: the "Changes in the top sellers" headline again says better or worse and whether price or pieces drove
  it (adviser B1), shortened later that night at Audrey's ask to one line, "Largest decrease: <product>, worse · mostly fewer
  pieces sold" (changeHeadline.causeShort; the figures stay on the row), with "How this is measured" to match; the weeks card is again "How fast is stock moving?" tagged "Supporting: speed, not amount"
  (A2 option b, A7). (2) Screen text matched to the code: the Reference Guide no longer says SKU Forecast shows the forecast
  without the calendar adjustment (it shows the adjusted one, the figure before it in Show details); "orders each SKU up to its
  target stock" is now the month's forecast plus enough to end the month at target stock, minus on hand (lp.py need_i =
  F + T - S; Reorder page, review drawer, Reference Guide); the Reorder label reads "Out of stock: not in the [day] count
  (counted as 0)" and its Act now tile "Out of stock: not counted, order waiting for a decision", so the state has one name
  across pages; against SSM's 3-week rule the Summary says "cash held in stock" / "may run short", leaving "Money tied up" and
  "Could run out" to the tiles' own measures. (3) Tonight's bugs: together_lower/upper are withheld on generated-sales months
  (STORED_ACCURACY_KEYS, test); together_lower adds each product's floored lower bound (test: 900, not 860); the card calls
  it a likely range; AN-3 undone (count check back on derived_receipt_fact, the bridge note says the two can differ) because
  on the local copy ssm_local (backup of 2026-11-06, read only) it left 29 of 38 Unilever months 2023-01..2026-02 blank,
  mostly from sales rows with a blank quantity, against 37 with a figure before. Checked once: frontend 475 of 475, build, no
  unused or undefined name, backend 267 passed (10 files incl. test_demo_rehearsal), ruff correctness rules,
  figure_provenance GREEN. Still open from the re-audit: BE-N1 multipart/chunked bypass, BE-7 /docs. BE-10 closed by
  going back to the old 15-minute lock (record below).

RE-AUDIT, READ ONLY (Dated record (2026-12-05) night, Audrey: "run audit again for everything in my system and check whether the
  changes now satisfy sir catubag's comments"; no file changed by it, no database, no live data). Six read-only reviews (frontend,
  backend, analytics, forecast and plan, month load, the adviser's 29 Nov and 9 Nov asks). Deployed tonight: Render fce2c09
  (/health), Vercel d044287; Kelvin's f9b3d90, a890b04, fce2c09, d044287 are not merged into thea-dashboardedits. Defects in the
  night's own uncommitted work: the forecast card's together_lower/upper are not withheld on generated-sales months
  (practice_copy.STORED_ACCURACY_KEYS) and its lower bound should sum each product's floored bound; the count check's receipts
  (AN-3) blank a month when any counted product has no pack size (how many on live UNVERIFIED) and drop the generated-month
  mark; the sign-in pause still refuses a correct password and is cheaper to hold than the old lock. Maica's local 3176d22 drops
  the weeks card's "speed, not amount" framing that the deployed card has. Full list: the session's scratchpad
  reaudit/REAUDIT_2026-12-05.md (not in the repo). None of it moves the plan; the code fixes for FC-2/4/6/7/11 would.

KELVIN'S e819947 AND e0a9e15 MERGED LOCALLY, NOT PUSHED (Dated record (2026-12-05) night, Audrey: "merge kelvin's 2 new commits
  to the current workspace here locally. and run the checks"; no database write, the plan untouched). Merge commit 24f5697 on
  thea-dashboardedits. One conflict, RangeCards.jsx: Kelvin's categoryNames import and unrankedNote kept; his changeCause,
  pesoPrice, netPcs, skippedRowsText and changeTone imports dropped, because Maica's 3176d22 had removed their uses. The day's
  uncommitted work was set aside and put back on top (AbcBreakdowns.jsx: FE-9's clamp with Kelvin's allRows; STATE.md: both).
  One test fixed after the merge (uncommitted): Kelvin's UncategorisedChanges.test.js expected the headline "... the biggest
  change"; since 3176d22 it reads "Largest decrease: <name>". Checked once: frontend tests 474 of 474, build, no unused name,
  backend 409 passed (14 files incl. test_category_trends, test_demo_rehearsal, test_chapter_figures), ruff correctness rules,
  figure_provenance GREEN; check.sh not run. The "Changes in the top sellers" headline that 3176d22 had cut is restored since
  (record above), and with it Kelvin's test wording.

DEFENCE READINESS, READ ONLY (Dated record (2026-12-05) night, Audrey: "check again what needs to be done"). Vercel
  (ssm-dsd.vercel.app) serves Main-Front-&-Back's tip e0a9e15 (its "Not yet categorised" wording is in the deployed chunks) and calls
  fourisa-caps2-group-7.onrender.com. Since later that night Render runs fce2c09 and Vercel d044287 (record above); /docs still 200
  (BE-7 open). Local thea-dashboardedits: Kelvin's e819947 and e0a9e15
  merged since (record above); Maica's 4 commits
  (maica-current-edit) would ride a push; NotFound.jsx and sparkSegments.js/.test.js are untracked and App.jsx imports NotFound.

AUDIT SECTION A (RISK LIST), NOT COMMITTED (Dated record (2026-12-05), Audrey: "do everything on section A so the system is ready
  for defense tomorrow"; no database write, no migration, no month-load closure file, the plan untouched; Render serves none of it
  until Kelvin deploys). BE-12: a pack-size change through PATCH /sku takes an admin (403 admin_required), sku.edit still edits
  the rest; the page never sent pack_size. AN-6: the Stock on hand tile names how many counted products have no pack size
  (mart.inventory_count.products_no_pack_size, read by dashboard_pieces.count_pack_size_coverage) instead of always "all counted
  products". BE-10 (a growing 30 s to 5 min pause in place of the 15-minute lock) was UNDONE the same night at Audrey's
  call, "go back to the old 15 minute lock": login_limiter.py, auth.py, their two tests and TEST_PLAN.md S7/T57 are the
  committed ones again (10 failures on an email within 15 minutes lock it 15 minutes). AN-3 (the
  count check reading the Stock bridge's receipts) was UNDONE the same night (record above). FC-14: the band is unchanged
  (the correlation to assume is Thea's call); the card also states the range if every product missed the same way at once
  (together_lower/upper; lower side per product since the re-audit). Checked once: frontend 465 of 465, build, no unused name, backend 630 passed
  (17 files incl. test_demo_rehearsal), ruff correctness rules, figure_provenance GREEN.

AUDIT ITEMS THAT NEED NO TEAM CALL, NOT COMMITTED (Dated record (2026-12-05), Audrey: "do what you can that doesnt need kelvin and
  do not push anything yet"; no database write, no month-load closure file, the plan untouched). AN-3: the Stock bridge card says
  its pieces sold cover every product sold, counted or not, while the count check's estimated receipts cover counted products only
  (DashboardPieces.jsx, both views). FC-7: the provisional average on SKU Forecast names "its N months with a sale" and says months
  with no sale are left out (run_baseline_forecast.py reads `series[series > 0]`). The empty SKU Forecast page no longer mentions
  pinned and recent products (their picker was removed in FE-8). ETL-6, message half: backend/batch_checklist.py reports a refusal
  that comes after the load's "[load] rollback point saved" or "its rollback point is kept" line as `after_rollback_point` (the
  banner says waiting orders may already be accepted and points to Loaded months), not "stopped before changing anything"; test
  added. The idle-stock card's CSS is gone (RangeCards.css, Dashboard.css: idle-*, range-stat*; `#idle-stock` stays, it is a link
  anchor). Checked once: frontend tests 465 of 465, build, no unused name, test_batch_checklist + test_demo_rehearsal 88 passed,
  figure_provenance GREEN. check.sh --fast was not run.

KELVIN'S 7cad099 MERGED LOCALLY, NOT PUSHED (Dated record (2026-12-05), Audrey: "merge it without causing any conflicts"; no
  database write, the plan untouched). Merge commit 22e4e46 on thea-dashboardedits brings in Main-Front-&-Back's three commits of
  the day (labels, figure c). No conflict: the six files both sides changed were set aside and restored on top, each identical to
  a test merge made first; the one-line SKUManagement.jsx removal (FE-8) was undone before and redone after. The merge needed two
  fixes: Dashboard.jsx held demandHighlights and nextForecast twice (both sides restored the Del Monte fix; Kelvin's kept), and
  ReorderRecommendations.jsx's openingCount, removed as unused by FE-8, is back because Kelvin's labels read it (his
  noUndefinedNames test caught it). Checked once: frontend tests 465 of 465, build, no unused or undefined name, figure_provenance
  GREEN, test_demo_rehearsal 5 passed. The day's other work stays uncommitted on top of the merge.

FIGURE 4.2.9 CLASS C SHARE CORRECTED (Dated record (2026-12-05), Kelvin's brief; live read-only; branch kelvin/fig-d-shares). Unilever, t12m_new, 2026-02, revenue Mar 2025 - Feb 2026: A 80.69%, B 14.28%, C 5.03%. The figure read C 4.6%:
  GET /abc adds the 4-decimal stored shares on this basis and 341 of 665 C products store 0.0000 (sum 99.6). fig_d now sums unrounded
  revenue. C is at or above 5% by the cut rule itself (C = what lies past the last product inside 95%). OPEN: GET /abc tier_summary
  still returns C 0.0461 (the ABC page prints whole percents, so it shows 5% either way; left as it is, Kelvin); local errata rows 30 and 97 say C 4.6%.

EDIT A PRODUCT'S CATEGORY IN SKU MANAGEMENT (Dated record (2026-12-05), Kelvin's brief; branch kelvin/edit-category from
  f9b3d90; no live data write). The Edit SKU modal has a Category field (Unilever only: the categories products already have, or
  Not yet categorised). PATCH /sku/{product_key} takes "category" (needs sku.edit, refused if not on the list), writes
  category_path (source NULL; 'unclassified' for Not yet categorised), an "Edit SKU" audit line "category: OLD → NEW", and
  clears the cache. BACKEND CHANGED (routers/sku.py, schemas/sku.py): RENDER DEPLOY PENDING; until then the page says the
  category was not saved (the old route answers 200 and ignores it).
  REACH: Category Trends, ABC categories chart, SKU Management, Dashboard class lists, year-on-year and shelf-life grouping, and
  the summary routes at once; forecast accuracy by category at the next summary refresh (mart.accuracy_mart keeps a copy); the
  forecast succession rule (analytics/forecasting/treatments.py, brand x category) at the next forecast run. The order plan and
  ABC classes do not read it: checked on a copy, 108 / 61 / 323,868 and 177 / 226 / 665 unchanged.
  OPEN: a later stock-on-hand slice load (scripts/run_canonical_load.run_category_brand_backfill) replaces a hand-set category
  for a product the file lists; the Data Management month load does not run it. Protecting it needs a migration.
  An edit on live moves Table 4.2.4 / figure c, and Table 4.2.20 for a planned product (grouping only): re-pin then.

CHART SET CHECKED (Dated record (2026-12-05), Kelvin's brief; live read-only; no chart image changed). All 22 colour and 17
  greyscale charts redrawn from live are pixel-identical to the committed ones; none is on lp_run 10. Figure 4.2.33 (fig n) already
  adds up to 108 / 61 / 323,868 (its lp_run 10 version, 115 / 64 / 330,212, is commit 2c79e6a). The list with figure numbers is the
  'Chart set' section of reports/figures/colour/FIGURES_COLOUR_MANIFEST.md; charts r-v have no figure number on record.
  TABLES_FROM_LIVE.md's header said 'no disagreement'; corrected the same day to the generator's current result (five Table 4.2.4
  year-on-year cells differ from the 2026-10-22 edit list, and 17 rows, not 16). The table cells already matched live.

FIGURE 4.2.16 (DEL MONTE) LINE MOVED, CAPTION REWORDED (Dated record (2026-12-05), Kelvin's brief; live read-only). The dashed line
  stands at March 2025, labelled 'first collected month with the 5-category list (82 paths before)'; it does not date the change.
  The caption and greyscale footer now say 'months before March 2025 and from March 2025 use different category lists' (they said January
  2025 taxonomy change). Redrawn: greyscale PNG, colour PNG and SVG; a chart note in both manifests. Values unchanged, 19 of 19
  checks agree. Before/after images: local/fig_f_2026-12-05/ (git-ignored).

VASELINE SHAMPOOS TO HAIR CARE, AND ONE NAME IN THE PAPER'S FIGURE (Dated record (2026-12-05), Kelvin's brief; branch
  kelvin/uncategorised on e819947). A THIRD DIRECT UPDATE OF LIVE (to go into the same migration after the defense): 20279003
  and 65024649 from SKIN CARE to HAIR CARE. Neither has any real sale, so no sales figure moves; plan 108 / 61 / 323,868 and ABC
  Feb 2026 177 / 226 / 665 unchanged. Forecasts not re-run. Rollback of this round:
  python local/category_fix_2026-12-05/apply_categories.py rollback --db live --set set_round3.csv --backup live_backup_round3.csv
  Figure c, Table 4.2.4 and the held checks now name the group with no category "Not yet categorised" (Chapter 4 as drafted says
  "Unclassified"). The Del Monte changes summary no longer prints "category_absent": it says "no sales under these category
  names" (Kelvin's choice: the code means the other period used other category names, not that the sales are uncategorised).
  No backend file changed; the Render deploy of the record below is still pending.

UNCATEGORISED PRODUCTS, ROUND 2 ON LIVE, AND HOW THE REST IS SHOWN (Dated record (2026-12-05), Kelvin's brief; branch
  kelvin/uncategorised from 7cad099). A SECOND DIRECT UPDATE OF LIVE, outside the migration runner, approved by the brief; BOTH
  ROUNDS ARE TO BE TURNED INTO A NUMBERED MIGRATION AFTER THE DEFENSE. 55 Unilever products given a category: 29 by rule (a), same
  brand and product line as a product whose category came from a stock-on-hand file, 26 by rule (b), at least 90% of that brand's
  such products (every rule (b) brand was at 100%). 53 stay without one; no category 108 -> 53. Plan unchanged 108 / 61 ordering /
  323,868; ABC February 2026 unchanged 177 / 226 / 665; matches follow the rules, SSM has not confirmed them. A before/after
  pipeline run on copies: plan rows, ABC rows and forecast values identical; one planned product's stored MASE moved (still below 1)
  and its likely range; on a re-run the succession rule would treat 8 product-months inside Mar 2025 - Feb 2026 differently, so
  published backtest accuracy could move then (nothing was re-run on live). Files in local/category_fix_2026-12-05/ (git-ignored,
  on Kelvin's machine): set.csv (each assignment with rule and example), dropped.csv, live_backup.csv. Rollback of this round:
  python local/category_fix_2026-12-05/apply_categories.py rollback --db live
SHOWN ON THE PAGES (same record). Sales with no category read "Not yet categorised"; never ranked, headlined or given a trend:
  Category Trends (last row, count and link to the products), ABC categories chart (a line under the bars), ABC range table and
  class pop-up (last, no rank), Class A changes (last in the lists, not a bar). Classes and counts unchanged. Checked on ssm_check,
  6,813 calls: every end month and every start-to-end range, Unilever 2023-01..2026-02 (741 ranges), Del Monte 2023-01..2025-12
  (666); the only non-category group with sales is UNCLASSIFIED (Del Monte: PHP 14.9M, 2023-01..2024-02).
  BACKEND CHANGED (backend/routers/category_trends.py, no trend fitted to the group): RENDER DEPLOY PENDING.
  Table 4.2.4 and figure c regenerated and re-pinned; Chapter 4 not edited (held, not passed).
  Test pins: tests collected 3,206 -> 3,207, passed 3,185 -> 3,186 on a clean clone (with-data 3,213 / 3,195, derived).

FIGURE C RECORDED AND TOP-SELLER COUNT (Dated record (2026-12-05), Kelvin's brief; no backend file, database write, stored class or
  plan value; branch kelvin/figc-topseller from d08ee2c). Committed: figure c in colour and greyscale, its manifest entries, Table
  4.2.4 in docs/MANUSCRIPT_TABLE_DATA_2026-10-30.md and the colour copy, and docs/MANUSCRIPT_HELD_CHECKS.json re-pinned on purpose
  (the chapter still prints the figures from before the category update below, so those cells are held, not passed). On the ABC page
  a product shown as C with "no sales" is no longer counted as a top seller (ABCClassification.jsx, the sentence and the stock
  check), so the count equals the Class A tile in 2024-12 to 2025-11 too; February 2026 is unchanged. This ends the exception noted
  in the record below.

SKU AND ABC LABELS (Dated record (2026-12-05), Kelvin's brief; frontend display only; no backend file, database write, stored class,
  Pareto check or plan value; branch kelvin/abc-labels from 425dbf3). A Unilever product the latest ranking did not rank shows C with
  "no sales in the last 12 months" (last class on hover) on SKU Management and the ABC page; the C filter says "665 ranked + 992 no
  sales"; a missing category reads "Unclassified"; an ABC month before December 2023 says why there is no ranking. Del Monte rows are
  unchanged. Read on ssm_check (2026-12-05): 2,060 listed = 1,068 ranked (A 177, B 226, C 665) + 425 classed earlier (B 6, C 419)
  + 567 never classed. ABC counts, stock check and Pareto identical before and after for 2026-02 and 2025-06; Reorder 108 / 61 /
  323,868. In 12 months (2024-12 to 2025-11) one product last classed A shows C but is still counted by the stock check.

CATEGORIES FOR 272 UNILEVER PRODUCTS, ON LIVE (Dated record (2026-12-05), Kelvin's brief). A DIRECT UPDATE OF LIVE, outside the
  migration runner: approved by the brief, and TO BE TURNED INTO A NUMBERED MIGRATION AFTER THE DEFENSE. No code change, no deploy.
  product_dimension.category_path set for 272 of the 380 products with none (every categorised product of the same brand and product
  line has that category), summary tables refreshed in the same transaction. No category: 380 -> 108. Plan unchanged 108 / 61
  ordering / 323,868; forecasts, ABC classes and plan rows identical in a before/after pipeline run on copies of ssm_check.
  category_path_source left 'unclassified', so a later stock-on-hand file that lists a product overrides it. Table 4.2.4:
  Unclassified PHP 705,354 (0.18%) -> 308,096 (0.08%); a Beverages row appears at PHP 0.
  Live backup: local/category_fix_2026-12-05/live_backup_round1.csv (git-ignored; the set is set_round1.csv beside it).
  Rollback, from the repo folder (the files were renamed by round 2, above): python
  local/category_fix_2026-12-05/apply_categories.py rollback --db live --set set_round1.csv --backup live_backup_round1.csv

REORDER AND SKU LABELS (Dated record (2026-12-05), Kelvin's brief; frontend words only; no backend file, database write, plan value
  or Render deploy; branch kelvin/label-fixes from e8a86c7). Reorder: a row that orders 0 with no target, or with a zero_order_reason,
  says why in place of "At or above target stock"; the Reorder page's "Out of stock (not counted)" reads "Not in the 2 Mar count
  (counted as 0)" (Dashboard and SKU Forecast keep the old words). SKU Management: tooltips on a class dash and on "stale";
  "No category on file" for a category dash. FIXED: the nextForecast crash recorded below (Dashboard.jsx), with a no-undef test.
  Read on ssm_check (2026-12-05), plan unchanged 108 / 61 ordering / 323,868: of its 47 zero orders 44 are covered by stock and 3
  (68395711, 68212522, 64957377) have forecast and target 0. SKU list (2,060 Unilever): 567 not classified, none of which sold
  Mar 2025 - Feb 2026; 380 with no category, none planned or Class A. Chapter 4 was not edited.

TEST PINS MADE TO MATCH THE DEPLOYED BUILD (Dated record (2026-12-05), Kelvin's brief; tests and pins only, no backend or frontend
  source change, no database write, no Render deploy; branch kelvin/test-pins from 6813846). GET /dashboard/count-quality and
  /dashboard/stock-bridge are now in invariant I's asked list; ROUTE_COUNT 102. NOT CACHED, ON RECORD: both carry @cached but neither
  handler takes current_user, so backend/response_cache stores nothing for them (measured 2026-12-05 on ssm_check: no miss, hit or entry;
  medians 0.232 s and 0.248 s over 5 calls each). tests/backend/test_response_cache.py DECORATED_NOT_CACHED names them ("fix after the
  defense") and fails if any other route stops caching or if either is fixed. Pins: cached GET routes 24 -> 22 (scripts/chapter_figures now
  counts only routes that cache), tests collected 3,203 -> 3,206, passed 3,182 -> 3,185 on a clean clone (run 2026-12-05); the with-data
  totals 3,212 / 3,194 are derived by the script's arithmetic, not run.
  SIDE FINDING, NOT FIXED (frontend source was out of scope): on 6813846, Dashboard > Del Monte > Forecast shows "Something went wrong"
  (ReferenceError: nextForecast is not defined, frontend/src/components/Dashboard.jsx:2805; the name was defined at line 2300 at
  afdd2dd), reproduced on a local run 2026-12-05; the live site was not opened signed in.

END-TO-END AUDIT, READ-ONLY, NOTHING FIXED (Dated record (2026-12-05), Audrey's 15-section audit brief; code reading by five
  reviewers plus spot checks, no database write, no live query, no browser run). Report given in the session, not committed. Fixes wait for
  the brief's section 16, which arrived empty. Top items: SKU Forecast can open another product from a link (FE-1), one error boundary for
  every page (R1), unbounded JSON body before sign-in (BE-1), users.manage can take over staff accounts (BE-5), fill guard bypassed by
  the slice loader (ETL-1), the band said "never measured" though measured at 82.3% (FC-1), three baselines under two labels (AN-1).

AUDIT FIXES 2-8, NOT COMMITTED (Dated record (2026-12-05), Audrey: "do 2 to 8"; frontend only: no backend, database or plan
  change). FE-4: SKU Forecast's actual-sales line breaks at a blank capture. FC-1: the range texts say it is meant to cover 9 in 10 and,
  tested on past months, covered fewer (tooltip, summary and details on SKU Forecast; Reference Guide; two comments), no share typed in.
  UI-1: every `?? 3` weeks fallback is gone (Dashboard, DashboardPieces ruleWords, OrderCards, utils/planVsRule.js and its test, the
  Reorder page and drawer): no weeks served, no number shown. UI-2: axis titles on the sales heatmap, the top-sellers change bars, the
  tested-months chart and plan vs rule. FC-8: TSB named by months with a sale. UI-5: "Check first" now reads "Needs review". FE-7:
  /preview only in development builds. R1: each Dashboard tab has its own error boundary (RenderTab, so an error in Dashboard's own
  expressions is caught by the tab). FE-1: a ?sku= link not in the list opens nothing and says so. UI-4 (Audrey chose option B the
  same day): the plan-vs-rule verdicts compare pieces only, so "so more/less money is tied up" and the why sentences are cut
  (utils/planVsRule.js and its test). Changes in the top sellers (Audrey, same day): View by moved onto the title's row, top
  right (RangeCards.jsx CardShell), and its scale's end labels are compact (DivergingBars tickFormat; UI-2's axis row had
  run them together); screenshot at 1440 and 1920 px. Checked once: frontend tests 446 of 446, build, figure_provenance GREEN, oxlint no-undef clean
  (browser globals aside). Not seen in a browser.

AUDIT BACKEND FIXES, NOT COMMITTED (Dated record (2026-12-05), Audrey, with Kelvin's approval: "you can do Backend now"; no database,
  migration, forecast or plan change; no month-load closure file edited, so docs/MONTH_LOAD_REHEARSAL.json still matches). BE-1:
  backend/input_guard.py refuses a JSON body over 1 MB with 413 before reading it all. BE-5: another account's email, its send-link and
  any permission the granter lacks take an admin (routers/users.py, routers/permissions.py). BE-6: routers/monthly_batch.py writes the
  Started audit entry before the job starts and refuses (503 audit_unavailable) when it cannot. BE-2: practice_copy.demo_labels
  refreshes under a lock. BE-9: a concurrent duplicate email gets 409, a user deleted mid-edit 404. AN-5: dashboard_pieces floors a
  product's net pieces at 0 for the rule. AN-2: Pieces sold changes are per day (served change_basis, Dashboard pills say "a day").
  DEFERRED: BE-3, AN-4, AN-15, BE-9b sit in the closure (need Kelvin's re-rehearsal on his newer backup); BE-8 (deps, pre-ping pinned
  as a speed choice); BE-4 needs a migration; AN-3, AN-6 change served figures. Checked once: 351 backend tests, frontend 447 of 447,
  build, figure_provenance GREEN. Not seen in a browser; Render serves none of it until deployed.

AUDIT SECTION 2 FRONTEND, NOT COMMITTED (Dated record (2026-12-05), Audrey: "do the frontend items in section 2"; frontend and the
  provenance ledger only; no backend, database or plan change). FE-2: Reorder's unused decisions fetch removed. FE-3: Audit Log
  sends the sign-in exclusions and shows its 1,000-entry cap beside the table and export. FE-5: KPI sparks place points by month and
  break at gaps (utils/sparkSegments.js, tested). FE-6: the Reference Guide reads service level, z, lead and review days from
  lp_model. FC-3: SKU Forecast marks a generated month's actual point. AN-8: Dashboard stock footnote and cover tooltip match the
  pieces formula. UI-3: ClassShareCard leads with pieces (AbcCards part left to the other session). UI-6: Weeks of cover entry
  rewritten (its stale FIGURE_PROVENANCE.json entry removed). FE-8: unused code removed (IdleStockCard, SvsChangeStrip, trendExtras,
  withDemoYears, the pin and dropdown leftovers on SKU Forecast; `oxlint -A all -D no-unused-vars src` clean). FE-9: ABC page
  clamped. R5: a 404 page (NotFound.jsx). FE-10: the typed-in category list is gone. The band text reads z from the forecast's
  interval. KEPT BY AUDREY'S DECISION (same day, Kelvin unreachable): AN-7, the stock tile's colour stays on total stock against
  the total rule (Kelvin's choice of 2026-12-03; D2b's tile verdict confirmed); UI-3's ABC tiles (AbcCards.jsx) stay as they
  are. Then, same day ("do the four wording fixes and AN-1"), wording only: AN-1, each label names its baseline (the
  tiles "More than needed · above plan need" and "Could run out · below safety stock", the pieces chart's rule, the
  forecast-rule legend and shelf-life line, and a note that the chart's rule is not safety stock); AN-15, the To order
  tooltip says every plan row counts, dismissed ones included; AN-6, the stock tooltip says products with no pack size
  are left out; FC-5, "never saw" / "unseen months" now read "held back from fitting", with the model choice reading the
  whole history; DOC-1, MONTHLY_LOAD_PROCEDURE.md says run_month runs the review flags. No month-load file touched
  (test_demo_rehearsal 5 passed). Seen in a browser the same day (headless Chrome, the read-only :8001 copy of live): every
  Dashboard tab for both principals (Del Monte › Forecast included) and Reorder, SKU Forecast, Reference Guide, Audit Log, ABC,
  SKU Management, Category Trends and a mistyped address render with no error boundary and no script error; the two longer
  tile labels wrapped, so Dashboard.css gives the Summary tile labels two lines and the figures stay level (1440 and 1920 px).
  Checked once: frontend tests 451 of 451,
  build, figure_provenance GREEN, oxlint no-undef clean (browser globals aside). Not seen in a browser.

DEL MONTE FORECAST CRASH FIXED, NOT COMMITTED (Dated record (2026-12-05), Audrey: "fix the problem for now and dont commit anything
  yet"; frontend and the provenance ledger only, no database). Dashboard.jsx restores `const nextForecast = forecastNote ? null :
  demandHighlights(portfolioSeries).next` and its import: 7d40695 removed both while ForecastDetails' forecastPeriod still read it,
  reached only when the answer has no calendar adjustment (Del Monte), so Dashboard > Del Monte > Forecast threw (Kelvin's side
  finding above). docs/FIGURE_PROVENANCE.json drops the SkuDemandPatternPanel.jsx example entry whose comment ae230a1 deleted (it
  turned figure_provenance RED). Checked once: frontend 446 of 446, build, figure_provenance GREEN, no undefined name left in the
  files Maica changed (oxlint no-undef, browser globals aside). Not seen in a browser. The deployed site (6813846) keeps the crash
  until this is pushed.

ABC PAIR LAYOUT, NOT COMMITTED (Dated record (2026-12-05), Audrey: the two cards were unequal, the stock card half empty, Class C
  wrapped under A and B; frontend only, no backend, database or figure change). The curve card's class tiles are always one row of
  three (ABCClassification.css, the wide container rule). The stock card names each class's product count, and its legend became a
  table of the Class A bar's parts (products, share of Class A, share of sales: the bars' own count and shareText) with the "Can't
  check yet" reasons and their counts as sub-rows (stockBars now carries them as a list; the hover text is unchanged). Checked once:
  oxlint, build, and a headless screenshot of the two cards with sample props at two widths (preview page deleted). Not seen
  signed in on live data. Same day, Audrey ("why is Class B higher than Class A"): the Class B tile showed A and B together
  (the running share at B's end) while A and C showed their own; it now shows B's own served shares (tier_summary B
  sku_share, revenue_share_total), so the three tiles add up, and the curve's second callout reads "A + B together". "How
  this is measured" names the cut-offs from GET /abc rules (tier_a_cutoff, tier_b_cutoff), not typed in. Then the card's "i"
  (ABCClassification.jsx groupingNote, which typed "first 80% ... the next 15%") reads the same rules; before they arrive it
  names no figure. Checked: oxlint, build.

CHECK RUN ON 6813846 (Dated record (2026-12-05), Audrey: "run everything", then "fix them and rerun"; live read-only, no write).
  check.sh --full --live: RED on 5. Causes: the two Summary routes missing from three test pins (fixed the same night by Kelvin's
  e8a86c7, record above; this session's equivalent uncommitted edits were dropped for his, which also records that the two never
  cache); live dropping connections ("server closed the connection unexpectedly": 5 tests over two runs, each passing when re-run;
  not settled); no frontend/.env on this clone (build OK with VITE_API_URL set); the local server down for the 5 recode-merge tests
  (pass with it up). After the fixes: invariants 42 of 42 on live, suite 3,142 passed plus 1 dropped connection, provenance GREEN.
  Opt-in (seed 6 Nov backup): 17 of 18, the rollover test needs the 2 Nov seed (left, Audrey). maica-current-edit (ae230a1, which
  holds e8a86c7) then fast-forwarded into the local branch, not pushed.

MAICA AUDIT FIXES (Dated record (2026-12-04), Audrey: fix the four findings of the audit of Maica's push against Sir Catubag's notes;
  committed locally in 73f7592 with the rest of that day's dashboard work, then Main-Front-&-Back (Kelvin's afdd2dd, charts a-v)
  merged in, STATE.md the only conflict (both records kept); PUSHED to Main-Front-&-Back as 6813846 (fast-forward from afdd2dd;
  Vercel deploys it; Render runs the old backend until Yuan presses Deploy, so the deployed count check has no route until then);
  no database write, the plan and every pin untouched).
  (1) Count check: follows the picked range (headline count against the one before it), the team's reviewed note is its only
  judgement, no "unresolved" verdict or unsourced ratio limits, and it lists what it cannot check (COUNT QUALITY below).
  (2) Weeks-of-cover histogram: axis titles (Products; Weeks of cover = stock on hand ÷ pieces sold per week), both sides of the
  rule coloured and named (adviser 2026-11-29, A3), products that sold nothing counted apart from products with no pieces.
  (3) Data notes: every note's text is on the page (generated sales, range gaps, partial counts, plan freshness, Del Monte scope),
  not behind click-to-open chips (adviser 9 Nov, "Para makita"); a plain bordered box, not an amber strip. This goes against
  Kelvin's 3 Dec "no warning strips" as far as visible text does; Audrey chose visible.
  (4) Stock bridge: receipts shown as worked out, no guessed causes (STOCK BRIDGE below). Moved to Sales & stock, then back to
  Summary the same day: Audrey's "why" question guide (Downloads\ssm-why-question-guide.pdf, not in the repo) puts it in chapter 1,
  "Can we trust the numbers?" (Q3), after the count check (Q1), and second in its build order.
  Verified once at the end: frontend 438 of 438 tests, build, oxlint (no errors; 21 old unused-variable warnings in Dashboard.jsx);
  backend stock-bridge, count-quality, demo-rehearsal attestation and Chapter 4 tests 34 passed; figure_provenance GREEN.
  Not checked against live or in a browser: the count check reads live only after a deploy (Render has no such route yet).

CHARTS a-v REGENERATED (Dated record (2026-12-04), Kelvin's brief; live read-only; NOT COMMITTED). reports/figures/colour/ (22 PNGs) and
  FIGURES_COLOUR_MANIFEST.md come from one run on lp_run 11, 108 / 323,868; manifest marks g, l, r-v "from stored output, not live".
  Gate: 265 checks, 117 disagree, as pinned. The colour manifest and TABLES_FROM_LIVE.md had stayed at the pre-merge plan since 2026-11-29.
  New: reports/figures/HOW_WE_TESTED.md. fig_l draws 19 of 36 versions (team decision); fig_g/d/e/h/l/t captions rewritten.
  OPEN: the newest Chapter 4 PDF read (17:22 that day) still prints the pre-merge plan and tables; held list in
  local/figures_run_2026-12-04/HELD_LIST.md. fig_k's manifest title still says 175 (chart holds 167). No manuscript file was edited.
  CHECK: check.sh --full on the local copy: 3,141 passed, 18 opt-in skipped, 0 failed; RED only on the pytest totals pin (not re-pinned).
  ALSO (same day): reports/MODEL_SELECTION_EVIDENCE.xlsx, built from stored files only (builder local/model_selection_2026-12-04/).
  Open: DEC-26 says the challengers tie with MA3; experiment_log.csv records a whole-period Win for the long-history average.
  LATER SAME DAY: fig_k title now counts its rows (167); scripts, manifests and HOW_WE_TESTED.md committed; the changed chart images and
  the workbook were not. Chapter .docx of 18:02 re-checked: charts differ only in fig_i's Sep and Dec WAPE and in the product counts
  stated for fig_r (94 of 108) and fig_u (106 of 108); Table 4.2.9 still pre-merge. local/figures_run_2026-12-04/HELD_LIST_DOCX.md.
  THEN: chart images committed; fig_r and fig_t footers read '94 simulated of the 108 planned products'. The scripts behind r, t, u, v are
  tracked, verbatim, in reports/experiment_artifacts/scripts/prescriptive_sweep_2026-12-03/; their harness (simx.py, bar.py, policies.py,
  build.py) and inputs stay under local/, so they do not run from a clone.

RESULTS TABLE (Dated record (2026-12-04), Kelvin's brief; live read-only). Served system and the 21 models of
  figs g and l backtested on the 176 forecastable and 97 order-plan products, Mar 2025 - Feb 2026; sheet "Results table" in
  reports/MODEL_SELECTION_EVIDENCE.xlsx; per-product files reports/results_table_forecasts_*.csv (git-ignored); code in
  local/results_table_2026-12-04/. Served reproduces fig_s exactly. Only the served row has the calendar factor and serving rules:
  without them (stored run 25) its median MAPE is 35.4% and 32.3%, not 32.0% and 27.4%. So the table compares systems, not algorithms.

MARCH ROLLED BACK ON LIVE WITH ACCOUNTS KEPT (Dated record (2026-12-04), later than the record below; it supersedes its LIVE NOW and
  AFTER DEPLOY lines). d051bee deployed on Render; Kelvin rolled March back from Data Management (batch_run: rollback done, exit 0, 79.9 s).
  Read afterwards: no demo_revert schema, 0 labelled rows, plan 2026-03 108 / 61 ordering / 323,868, 5 users and the users counter 72 kept.
  Then, approved by Kelvin, two live writes from this laptop at d051bee: forecast_challenger backtest 2025-03..2026-02 5,941 rows and cycle
  2026-03 501 rows, gap 0 on both reproduce checks. scripts/check.sh --fast --live: GREEN, 8 of 8. Render restart: Kelvin's to do.
  Rollback dialog text corrected (accounts stay): pushed the same day. lp_direct_apply_grant stays excluded (Kelvin). kelvin-be merge
  still waits for Maica.

ROLLBACK KEEPS ACCOUNTS; A LOAD WRITES THE OTHER MODELS (Dated record (2026-12-04), Kelvin's brief; no write to live, no rollback run).
  LIVE NOW (read 2026-12-04): March is LOADED again (reload of 2026-12-04 00:49 Manila, April lp_run 12 126 / 96 / 1,004,464, checkpoint
  demo_revert_m202603). The block below ("MARCH ROLLED BACK ON LIVE") records the 12-03 rollback BEFORE that reload.
  CHANGED: (1) a rollback no longer restores accounts (demo_revert.ACCOUNT_TABLES: app.users, user_session, auth_token, user_mfa,
  user_permission_override, lp_direct_apply_grant) or winds their id counters back, also for a checkpoint taken before this change.
  (2) scripts/run_month.py has an optional stage other_models after the forecast (scripts/store_other_models.py load): the new month's cycle
  rows, plus only what the 12-month backtest lacks; a rollback restores forecast_challenger. (3) The backtest ends at the last month with REAL
  sales before the forecast month (was a fixed two months before it, which stopped the March forecast month at January). (4) local_pg.restore
  loads bytea (a backup holding month_upload could not be restored). Backup local/backups/full_backup_20261204T064044Z (PASS, git-ignored;
  its credentials/ subfolder holds password hashes).
  REHEARSED: month_load_rehearsal EVERY STEP EXACT (11 of 11; Windows April 126 / 987,558, May 126 / 940,272), attestation rewritten.
  Linux VM, 512 MB / 0.5 CPU, from today's backup rolled back on a copy: load April 126 / 96 / 1,004,464, 528 cycle rows, backtest 5,941
  unchanged; rollback 108 / 323,868, other-models rows exactly as before, accounts changed after the load kept; load again same plan, under a
  hard 400 MB cap. The stage adds 36 to 44 s; anonymous peak 320 to 323 MB with it, 330 MB without; working set 445 MB (432 without); no OOM.
  Not a Render measurement. Evidence local/rehearsal_2026-12-04/.
  NOT DONE: kelvin-be (a5e108c, Maica) is not merged: waits for Kelvin's go, then merge into Main-Front-&-Back keeping 3e46df1's three files.
  The rollback dialog (frontend/src/components/MonthlyBatchDialogs.jsx:129) still says accounts and permissions go back: FALSE after the
  deploy; frontend not touched without a go. Pytest totals pin not re-pinned (new tests added).
  AFTER DEPLOY (not run): fresh backup; Data Management, Roll back March (17 tables expected); then by hand from this laptop
  `python -m scripts.store_other_models backtest --write --target-public` and `python -m scripts.store_other_models --write --target-public`;
  restart Render; `scripts/check.sh --fast --live`.

MARCH ROLLED BACK ON LIVE (reported by Kelvin 2026-12-03 late evening: "the march is removed now in the rollback"; run by
  Kelvin, not by a Claude session). Read-only after it, the same evening: 0 qa_synthetic_march rows in unilever_sku_demand_fact,
  sales_fact and inventory_fact; real sales in mart.sales_mart end 2026-02; `demo_session status`: newest cycle 2026-03, plan
  108 / 323,868 (the April lp_run 12 plan is gone), window not in force, expected month 2026-03. `scripts/check.sh --fast --live`:
  invariants 41 passed (plan agreement included), pinned figures PASS, six metrics PASS, Chapter 4 PASS; RED only on figure
  provenance's pre-existing scripts/make_demo_sales_file.py:37. LEFT BEHIND: the rollback point schema demo_revert_m202603 still
  exists with `_session.state = 'loaded'` (loaded_at 2026-12-03 12:09:36 UTC by Audrey's account). A finished rollback drops it
  (scripts/demo_session.py rollback_month, last step), so that step did not happen or did not commit: UNRESOLVED (settle: the
  rollback's own output, step 4/4). While it stands, check_file refuses a March file ("2026-03 is already loaded. Roll it back
  first", scripts/demo_session.py:148-149) and it holds about 106 MB. Not dropped here (a write on live: Kelvin's decision). The
  2026-03 stock count (781 products, 1,685,621 pcs in mart.inventory_mart_real) SURVIVED the rollback, so it did not come with
  the generated load.
  The record of the load, kept: found 2026-12-03 evening by Kelvin's session, read-only. Audrey's account loaded `sales_2026-03.csv` through the deployed Data Management panel
  (batch_run 20261203T105152Z, 18:51-19:01 Manila): 709 labelled rows (qa_synthetic_march), waiting orders accepted, ABC, forecast and
  an April plan written (lp_run 12, cycle 2026-04-01, 126 rows / 1,004,464 pieces; March's lp_run 11 still 108 / 323,868). The run
  ended exit 1, state `failed`: all three summary-table refreshes `stopped` at about 120 s each. Rollback point demo_revert_m202603
  exists (baseline 108 / 323,868). This is why every page shows the generated-sales banner. Kelvin asked for it removed:
  backup taken first, read-only, PASS (backups/full_backup_20261203T111116Z, includes demo_revert_m202603); the rollback itself
  (`python -m scripts.demo_session rollback --month 2026-03 --by Kelvin --yes --target-public`, attestation test passes) was NOT run
  by the session (blocked by its permission check); Kelvin ran it later that evening (above).
  Live's statement_timeout is 2 min (read 2026-12-03); the rollback lifts it per transaction, the Render summary refresh does not.

COUNT QUALITY (2026-12-04; Dated record (2026-12-04)). Rewritten the same day (MAICA AUDIT FIXES above). The Stock on hand
  card's count check compares the range's headline Unilever count with the count before it (GET /dashboard/count-quality takes
  period and start_period; it was fixed to Jan/Feb 2026). Its one judgement is the team's reviewed note on either count
  (backend/data_notes); then what it measured (rose/fell/same, median ratio, duplicate codes, regions) and what the source cannot
  show (location, unit). No verdict and no ratio limits: they had no recorded source. Implied receipts stay estimates
  (closing − opening + pieces sold), not delivery records. Turnover is excluded when either endpoint count is flagged unusual
  or partial; the card names the flagged count and reason. Weeks of cover is unchanged. No plan, forecast, migration, or
  other card changed.

COUNT QUALITY LOCAL SERVING (2026-12-04; Dated record (2026-12-04)). The local frontend still points to Render, where
  `GET /dashboard/count-quality` returned 404 in the earlier check. No local API or PostgreSQL server is running; the
  expected throwaway data directory, copy record, and local backup were not found, and PostgreSQL 17 tools are absent.
  Do not start the API with the repository `.env`: `backend/deps.py` uses an autocommit GET pool, not a transaction-scoped
  READ ONLY transaction. No env files were changed and no server was started. Local serving is blocked pending an approved
  local database source or a separately scoped read-only live connection. Dashboard visual simplifications were
  implemented locally on 2026-12-04 and do not depend on the unavailable count-quality route.

STOCK BRIDGE (2026-12-04; Dated record (2026-12-04)). A read-only, month-selectable Unilever stock waterfall in normalized
  pieces and up to five products ranked by absolute monthly stock change, on Summary (MAICA AUDIT FIXES above). No SKU-level Unilever receipt source is recorded, so the receipts bar is worked out
  (closing count − opening count + pieces sold), drawn pale and dashed, and the bridge adds up by construction; the card says
  that and guesses no cause (the territory note and the always-null `unexplained` field are gone; the location caveat is on
  the tab's face). It hatches months whose sales include generated sample data. The plan, forecast, and database schema are unchanged.

STOCK BRIDGE FULL VIEW (2026-12-05; Dated record (2026-12-05)). Each stock-bridge waterfall previews its full chart on hover
  and focus; clicking the expand icon pins it in the shared accessible dialog. The preview and dialog keep the legend,
  worked-out-receipts note, and generated-sales marker. The selected month and chart values are unchanged.

SALES-PATTERN CV VERIFICATION (2026-12-05; Dated record (2026-12-05)). The volatility percentage opens a month-by-month
  verification of the cohort CV, including the sample-standard-deviation/mean calculation. Zero months after first sale
  count as zero and blank-quantity months are excluded, matching analytics/segmentation/traits.py.

FORECAST-CARD REPORTING (2026-12-05; Dated record (2026-12-05)). The portfolio MAPE comparison and its history-band note
  use shorter standard-reporting copy; the compared counts, scoring and forecast data are unchanged. The card links to the
  Reference Guide, which now defines MAPE.

HOW FAR OFF STATUS TAGS (2026-12-04; Dated record (2026-12-04)). Product rows and the full product list use the
  shared status badge style for above requirement, below requirement, below safety stock, and SSM-rule comparisons.
  These tags describe each product's measured status, not its cause.

DASHBOARD VISUALS (2026-12-05; Dated record (2026-12-05), Maica; frontend only). The Summary's weeks-of-cover card uses
  compact tiles for the latest month, last reliable month, year-ago comparison, and SSM rule, with the existing chart and
  concise calculation panels. Question-mark tips retain the formula definitions, location caveat, flagged-count reason,
  turnover exclusion, and missing-comparison explanation. The per-product distribution stays in its closed toggle.
  Changes in the top sellers now shows a neutral change label and product name only; measure details remain in the row
  columns and measurement disclosure. Products without usable cover are counted separately and generated-sales months are
  labelled. The excess-stock card shows the top-five share of pieces and priced value, with unpriced products excluded
  from the value share. (Count quality's Feb:Jan ratio distribution was removed the same day with its thresholds: COUNT
  QUALITY.) The stock bridge remains worked-out-receipts-only because no SKU-level Unilever receipt source is recorded.
  The order waterfall and plan funnel are not added while Yuan's prescriptive-claims hold remains open. No plan, forecast,
  migration, or database figure changed.

plan: rows=108 pieces=323868 cycle=2026-03-01 lp_run=11
  (THE MERGED PLAN, on the check copy ssm_check since 2026-12-02 Phase 2a (restored from local/recode_merge_2026-12-02/backup/
   full_backup_20261202T133946Z: live's backup full_backup_20261130T163346Z + migration 0083 + the 38 merged re-codes, built by
   scripts/apply_recode_merge.py); LIVE SINCE 2026-12-03 07:59 UTC (Phase 3b, `python -m scripts.apply_recode_merge --target-public`
   from 201c419); before that live held lp_run 10 (115 / 330,212) from 2026-11-13.
   Unilever, t12m_new Tier A as of 2026-02; 61 rows order >0; safety stock 463,050.97; total = sum of plan_q_i. lp_run 10 below:
   115 rows, 64 order >0, safety stock 466,158.59; nothing decided except
   legacy row 4. LIVE since 2026-11-13 08:05 UTC: `python -m scripts.apply_calendar_grain --target-public` from 163b42f (the calendar
   factor computed per product, December rule on; CALENDAR GRAIN below). check.sh --fast GREEN against live afterwards (6 of 6, 67 s,
   13 invariants). lp_run 10 has ONE meaning in this repo: this plan. The rehearsal plans of the two unapplied branches are relabelled
   SPIKE-COPY (kelvin/spike-cap, 116 / 295,210) and GATE-COPY (kelvin/forecastability-gate, 114 / 335,800); neither was ever live. Both
   branches were relabelled 2026-11-13 (records reports/SPIKE_CAP_RECORD_2026-11-12.md and reports/FORECASTABILITY_GATE_RECORD_2026-11-12.md on
   them); kelvin/calendar-grain was deleted (163b42f is in kelvin-be).
   Was lp_run 9 (110 / 378,700 / 67 >0 / SS 459,359.47, live 2026-11-11 12:52 UTC to 2026-11-13, the final bundle); lp_run 8
   110 / 381,484, lp_run 7 110 / 419,344, lp_run 6 109 / 435,988. A re-plan rewrites the cycle's rows in place: lp_run 9's row values
   are in backups/full_backup_20261113T075729Z, its three products that left in reports/lp_runs/retired_2026-03-01_20261113T080859Z.csv
   (git-ignored).)
  Next migration: 0084 (ledger ends at 0083, 84 rows, on live and on the merged check copy ssm_check: 0083_product_recode_merge (the merged
  re-codes R1) applied to live 2026-12-03 15:29 Manila by apply_recode_merge after backup full_backup_20261203T072437Z (RESULT: PASS); 0082_month_upload_and_batch_run live 2026-12-01 00:10 Manila (applied_at 2026-11-30
  16:10:06 UTC), applied by a session on Yuan's authorisation exactly as docs/RUNBOOK_MONTH_LOAD_RENDER.md 1b (1b.1 rehearsal rolled back, then 1b.2)
  after backup full_backup_20261130T160701Z (RESULT: PASS): public.month_upload and public.batch_run, row-level security on, 0 rows each; nothing
  else applied, plan read on live afterwards 115 / 330,212, tables in app, mart, demo and public 64 to 66; the local copy ssm_check was then
  restored from the post-apply backup full_backup_20261130T163346Z (66 tables, 650,820 rows; check.sh --fast GREEN on it, 9 of 9, plan 115 / 330,212); 0081_lock_down_every_schema live 2026-11-16 after backup full_backup_20261115T192811Z: the 8 functions with EXECUTE for PUBLIC, 1 in app and 7 in mart, now 0 in app, mart, demo and public; row-level security on 64 of 64 tables there; no data row touched). kelvin-be is the
  branch to write Chapter 4 from; Render and Vercel deploy "Main-Front-&-Back" since the rename of 2026-12-03 (kelvin-be kept
  identical to it): docs/DEPLOY_AND_TEST_2026-11-13.md.

INVITE EMAIL LINK AND PICTURE (Dated record (2026-12-04), Audrey's screenshot of an invite in Gmail Spam; no code changed, no
  database read or write). "Set your password" gave a 404 and the truck picture was broken: both are built on FRONTEND_URL
  (backend/account_links.py send_link_email), and the local .env named https://ssm-dsd-six.vercel.app, which Vercel answers
  404 DEPLOYMENT_NOT_FOUND (curl, that day). The local .env now names https://ssm-dsd.vercel.app (the value in
  docs/DEPLOY_AND_TEST_2026-11-13.md), which serves /set-password and /email/warehouse.png (200). So the invite came from the
  local backend: the live site's bundle calls https://fourisa-caps2-group-7.onrender.com, which answers email_enabled false on
  GET /auth/forgot-password (read that day), and that service is not in Audrey's Render workspace (hers holds only LoginCred,
  failed deploy, and SSM-DSD, suspended, both last updated about 2 months before). Its FRONTEND_URL was not read. The logo and icons are inline cid parts (backend/mailer.py
  add_related) and were blank because the message sat in Spam (Gmail shows no pictures there): CONFIRMED the same day, Audrey
  marked the resent invite Not spam and in the Inbox the pictures show in the card.
  The resent invite (same day) linked to ssm-dsd.vercel.app and Gmail listed the 4 pictures as attachments, again in Spam; the
  MIME tree built offline is alternative > related > html + 4 inline parts, every Content-ID referenced. EMAIL ON THE LIVE SITE:
  Render's free web services block outbound SMTP ports 25, 465 and 587 since 2025-09-26 (render.com changelog), and mailer.py
  sends to smtp.gmail.com:587; the plan of fourisa-caps2-group-7 was not read, so whether SMTP settings there would send is
  UNRESOLVED (settle: its plan in Render, or one invite after the five SMTP_* keys are set).

DASHBOARD REVIEW FIXES (Dated record (2026-12-04), Audrey: "fix 6 and the rest of the list", aligned with the adviser's notes of
  2026-11-29; frontend only, NOT committed; no database write; the plan was read through the read-only preview API, not changed).
  Orders card: Could run out also gives the tile's total (the counted ones plus the not-counted inside it), and Act now names the
  plan products it leaves out (already decided or ordering 0 pieces); the D-P1 sentence itself is unchanged. Pieces sold: with the
  headline month generated (D-P3 kept, no pill on it), the pills compare SSM's latest real month, named on each pill. Generated
  month marked on the heatmap (stripe; the inline background had hidden the existing stripe style), the forecast steps and the
  Sales chart's change strip; the pesos lede judges the latest real month (size and better/worse). Rule basis named where the
  forecast-based rule is used; spoilage card pieces first, advice lines replaced by facts; top-seller headline uses the rows' own
  labels and words negative net pieces; partial-count note without double brackets or its measured date (utils/partialCount.js);
  the comparison's file path moved into How this is measured; strip figures past a million read M; "39 months" kept inside its card.
  Tests: npm test 416 of 416 pass (new ones included); oxlint no errors; build OK; figure_provenance GREEN; checked once on live through the preview.
  Default range unchanged: it ends on the latest month with data (DashboardLayout.jsx lastNRange), so it ends on Feb 2026 by
  itself once the generated March is rolled back. Kelvin's plan (relayed by Audrey, 2026-12-04): March was loaded to time the
  recalculation and test it, then roll back. Live still held generated 2026-03 on a read-only read that day: rolled back 12-03,
  reloaded 2026-12-04 00:49, then rolled back again later on 2026-12-04 (Kelvin's entry MARCH ROLLED BACK ON LIVE WITH ACCOUNTS
  KEPT at the top). After that rollback the preview opened on 2025-03 to 2026-02 by itself (read-only, 2026-12-04).

PESOS CHART, ADVISER'S TWO BARS AND VERDICT (Dated record (2026-12-04), Audrey: "add his verdict and make it two side-by-side
  bars"; frontend only, NOT committed; no database write). Sales & stock's pesos chart (and the Pesos view of Summary's pieces
  card) draws each month as two bars on one peso axis, sales and inventory value, as Sir Catubag asked (consultation of
  2026-11-29, 35:13-36:26). A row under it gives his test per month: sales above inventory value good, below bad
  (utils/salesStockVerdict.js); a generated, sample, flagged or partial month is not judged and says why. A note states his own
  limit (38:23: it does not show the allocation is right; the pieces cards do) and that the gap is not profit. The year-earlier
  comparison left the plot (it was Audrey's design of 2026-11-03) and stays in the change row, the hover and the table.
  Checked once on live through the preview: 12 months, 7 good, 2 bad (Jul 2025, Dec 2025), 3 not judged (May 2025 partial,
  Feb 2026 flagged, Mar 2026 generated); latest judged month Jan 2026.

MAICA-CURRENT-EDIT MERGED (Dated record (2026-12-04), Audrey: "pull the changes in the maica-current-edit branch"; local merge
  commit e74515a on thea-dashboardedits, NOT pushed; no database write). Maica's 5 commits (a5e108c..7d40695, base bc512a2) merged with
  git merge onto f6743d5. Three committed conflicts, a5e108c against 3e46df1 in DashboardPieces.jsx, RangeCards.jsx, ui/cardParts.jsx:
  3e46df1's "See all" list kept, as Kelvin's note says, with Maica's later status badges (rows and list) and aria-haspopup; her
  duplicate list code, a second onSeeAll prop and a duplicate Pagination import dropped; the gap list's signedPcs renamed
  signedGapPcs (her stock bridge declares its own). Then the uncommitted work on top, four choices: (1) Maica's 7d40695 removed the
  Summary's "Each section at a glance" cards: her removal kept, the uncommitted edits to them are in the scratchpad backup patch;
  (2) turnover: her rule (excluded when either count is flagged or partial) replaces the uncommitted "count alone" rule; the
  month-over-month skip of a flagged month kept; (3) shelf life: her layout (categories in a tip, five food rows) with facts, not
  advice, in the tip, and the plan's own month in place of a typed-in "Mar 2026"; (4) the shelf-life test follows. Checked:
  frontend 439 of 439, build, oxlint 0 errors (no new warnings in Dashboard.jsx), her backend tests and the attestation check 41 of 41,
  figure_provenance GREEN. Her backend files are outside the month-load closure.
  FOLLOW-UP, the same day (Audrey, with a reviewer's note: the block closing Summary "repeats the top cards. Either use it as the
  navigation to your tabs and rename it 'Go deeper,' or delete it"; "do what is best", also for turnover, by Sir Catubag's way of
  thinking; frontend only, NOT committed, no database write). (1) Summary now ends with "Go deeper" (DashboardSteps.jsx GoDeeper):
  one button per other tab, its name and DASH_STEPS' hint, no figure; a click opens the tab and lands on its first card. Test:
  frontend/src/components/GoDeeper.test.js. DashboardHighlights.jsx (the old cards), imported by nothing but its own test
  since 7d40695, DELETED with its CSS and test (Audrey: "yes delete it"); its last version is in the scratchpad backup patch. (2) Turnover keeps Maica's rule (not worked out when either count is flagged or partial) but is never hidden:
  the card names the count and its reason, then the latest month with two unflagged counts, in times and days to sell out,
  beside SSM's rule in days (policy_weeks x 7). On live (Mar 2025 - Feb 2026, Unilever) it reads Feb 2026 flagged, Jan 2026
  0.97 times, 32 days against 21. Checked: frontend 441 of 441, build, oxlint 0 errors (24 warnings, as before), figure_provenance
  GREEN, screenshots on live data through the GET-only preview server (stopped, files removed).
  (3) How fast is stock moving? made compact (Audrey, with the mockup: "taking up way too much space"; frontend only, NOT
  committed, no database write): the mockup's two columns (graph left, filling the row; the two formula boxes right at their
  own height, no longer stretched), the reading above at full width (figure, good/bad badge, the flagged count's reason said
  once on the face instead of behind a chip, month over month and same month last year). The verdict text drops what the badge
  says (keeps "money tied up, not optimized": adviser 29 Nov 0:25-0:26); turnover points to the reason instead of repeating it;
  "Last unflagged month" shows only when month over month cannot; the bands are named on the graph and the legend keeps the
  rest; Maica's spread across products is in a closed toggle. Card height on live, Summary, Unilever, Mar 2025 - Feb 2026:
  752 px at a 1440 px window, 694 px at 1920 (headless Chrome, GET-only preview server, stopped). Checked: frontend 440 of
  440, build, oxlint 0 on the two files. Side finding: run from a lowercase "c:\" folder, the SSR tests load React twice
  (c:\ vs C:\ paths) and every hook-using card test fails; from "C:\" all pass.

ROLLBACK DIALOG WORDING (Dated record (2026-12-04), Audrey: "fix the rollback dialog wording to satisfy also sir catubag's
  comments"; frontend only, NOT committed; no database read or write). Data Management, Monthly Data Processing, Roll back: the
  dialog said accounts, passwords, two-step set-ups, permissions and invitations go back, which d051bee made untrue. It now gives
  two plain lists from scripts/demo_revert.py EXCLUDED_TABLES, "Goes back to before <month>" (the month's sales and what was made
  from them; what Reorder Recommendations and SKU Management saved since; notifications) and "Stays as it is" (accounts, passwords,
  profiles, sign-ins; invitations, reset links, two-step; permissions; the Audit Log, which records the rollback; uploaded files and
  run records), then why they stay and the all-or-nothing check in plain words. Test: frontend/src/components/RollbackDialog.test.js.
  MERGED with Kelvin's 02dc46b (same day, one sentence on the same line): the two lists kept, and the paragraph under them opens
  with his sentence "Accounts, passwords, two-step sign-in, permissions and invitations stay as they are.", which his test in
  tests/test_demo_revert.py reads (passes on the merged file). Also: Data Management's load-timing comparison
  (utils/monthFiles.js runComparison) had no column for d051bee's other_models stage, so its seconds were in the total and in no
  column; it now has one, and a top-level stage it does not know gets a column under the server's label.
  Fixed the same day: a load recorded with xgboost at the top level gave XGBoost two columns (React duplicate key); it keeps one.
  ADMIN vs STAFF UAT (Dated record (2026-12-04), Audrey, for Chapter 4; read only, no write): the real frontend walked as an admin
  and as the one staff account (preset only) against live after Kelvin's rollback, through a GET-only local server copy: 20 cases
  passed (17 in the browser, 3 backend permission tests: those test files 400 of 400), 23 of 26 shared answers identical (3 are
  the account's own), 7 headline figures equal read-only queries. Written up as a Claude Doc (link in the session report).
  Side finding, not investigated: lp_recommendation holds one accepted row for cycle 2026-03 with no lp_run_key (1,331 pcs);
  the pages count lp_run 11's 108 rows only.

HOW FAR OFF "SEE ALL" LIST (2026-12-04, Audrey's screenshot; Dated record (2026-12-04); frontend only, pushed 2026-12-04; no database read
  or write; plan not read). "See all" on How far off opens a pop-up "All N products" in the card's current sort and view (plan or rule),
  the card's plan line under its title: Product (SKU code under), ABC class, On hand ("0 pcs · not in count" in red, adviser F6), Required on
  hand (forecast + target) or SSM's rule, Difference, Status (Above requirement / Below requirement / Below safety stock; rule view Above /
  Below / At the rule); 10 rows a page, the shared Pagination bar inside the table's frame with rows per page; the screenshot's footnote.
  DivergingBars gains optional onSeeAll (every other card keeps "See all N" in place); ProductListModal gains optional pageSize (its other
  lists unchanged). Checks once, from C:\: npm test 398/398, build ok, oxlint no error in the three files, figure_provenance GREEN (the
  make_demo_sales_file.py:37 line no longer fails on bc512a2); headless Chrome on sample rows (temporary page, deleted). Not seen on live data.
  Then (same day, Audrey's screenshot on live data: the grey covered only the card): ProductListModal is drawn on document.body through a
  portal (the card's entrance animation made it the box the fixed overlay sat in), so the overlay covers the window; every list that uses
  ProductListModal gets it (Money tied up, the plan-vs-rule sides, SKU Forecast's lists). npm test 398/398, build ok, oxlint no error,
  figure_provenance GREEN. Then ("everything aligned and even"): ProductListModal columns take optional `width` (table-layout fixed, a
  wider 1100 px pop-up) and `align`; How far off's list only: class centred, status from the left, "not in count" on its own line under
  the 0. Headless Chrome at 1920 and 1440 on sample rows: one row height, names on one line (temporary page deleted). Same checks, green.

CATEGORY TRENDS: "GROWING OR SLOWING" LABELS (2026-12-04, Audrey; Dated record (2026-12-04); after a diagnosis against the 29 Nov
  consultation; frontend only, not committed; no database write; plan not read). The page was approved as it is in pesos (J1; transcript
  1:06:04-1:07:59); the pieces view (J2, optional) is not built and needs a backend field. Two labels changed, each by his principles:
  the headline now says what its % counts and over which months ("projected change in revenue for X, the fastest growing · Y slows most
  · next N months against the last N", N from the method block, left out when it is missing; principle 3, "of what?"), and says "the
  smallest drop" instead of "fastest growing" when every clear trend falls (principle 3, "good or bad?", Audrey's call: keep it); the
  bars gain the axis row "Projected change in revenue (%)" with both ends and 0 (principle 1; the 2 Oct axis rule), and
  CategoryTrends.css keeps that row its own height. Checks once, from C:\: npm test 404/404, build ok, oxlint no error,
  figure_provenance GREEN; headless Chrome on live data through a read-only :8001 copy (page, token and server removed): both labels
  read as intended, the pair still one height. Side finding, not investigated: that page's revenue window ended Mar 2026 on live
  while the entry at the top says real sales end 2026-02 after the rollback (settle: the observed months /category-trends returns).
  PUSHED 2026-12-04 (Audrey asked): one commit with this, the How far off list above, and the same day's My profile "What you can
  change" (/auth/me gains `catalog`) and Reorder requests changes, fast-forwarded onto Main-Front-&-Back from bc512a2 (branch unprotected,
  no rulesets, read that day). Before it: tests/backend/test_permissions.py + tests/test_demo_rehearsal.py 140 passed. The backend part
  reaches Render only when Yuan presses Deploy; until then only users.manage accounts see that list (ProfilePage reads
  /admin/permissions/catalog when /auth/me has no catalog). kelvin-be then held a5e108c ("Paginate product gap
  list"), not on Main-Front-&-Back, so the two branches differ; not merged here.

CHECK RUN, NOT OF ONE COMMIT (Audrey: "run everything"; Dated record (2026-12-04); read-only on live, no write; report only).
  It started about 18:18 with the branch at f6743d5; another session merged maica-current-edit (e74515a, 18:26) and staged 26 files
  while pytest ran, so these results are of a tree that changed during the run. scripts/check.sh --full --live: 10 of 13 PASS (lint, pinned figures, six metrics, Chapter 4 code figures, provenance, invariants 42,
  manuscript 148 agree / 117 on record, frontend 439/439). RED, none in a file 3e46df1 touched: pytest 3 failed, 3,124 passed, 21
  skipped (the allow-listed opt-ins), 5 errors. The 5 errors were tests/test_recode_merge.py with the local server down: 11/11 pass with
  it up. The 3 failures: tests/backend/test_entry_test.py (get_range_accuracy no longer holds `summary["entry_test"] =
  _range_entry_test(db)` twice; dashboard_range.py last changed in acaa547, Maica, 2026-12-04); tests/forecasting/test_challenger.py
  (scipy.stats loaded at import by one of run_baseline_forecast / recommendations / orchestrate_abc); tests/test_chapter_figures.py
  (cached_get_routes pinned 22, measured 24, though check.sh's own Chapter 4 step passed). Chapter 4 pytest totals: collected 3,195 vs
  pinned 3,179, failed 8 vs 0. Frontend build failed only for VITE_API_URL unset in the shell; with it set, built. --optin (seeded from
  full_backup_20261106T061510Z, the pinned 2026-11-02 seed is not on this machine): 16/18. FAIL test_fills_db's assumed-zero test
  expects POSSIBLY_PARTIAL_COUNTS ("2025-05",), params holds 2024-03, 2024-04, 2025-05 since 7d4096f (R2, 2026-12-02); FAIL the
  rollover test, the seed's plan is not the pinned seed's (a different backup, not a code finding).
  FIXED the same day (Audrey: "fix the four failures"; not committed). Entry test: none needed, it passes on the settled tree (it read
  dashboard_range.py's lines after the merge rewrote the file mid-run). Challenger: scipy.stats came from xgboost importing scikit-learn,
  installed on this machine for mlxtend and absent from requirements.txt; the test's child now hides scikit-learn unless requirements.txt
  lists it (global_model.py is in the month-load closure, so the code was not touched). Chapter 4: the code-measured pins only, by
  hand (--write would also recompute the live-read pins): routes 100 -> 102, sign-in 90 -> 92, named permission 75 -> 77, cached GETs
  22 -> 24 (GET /dashboard/count-quality and /dashboard/stock-bridge, Maica), tests 3,179 -> 3,203 clean clone (pytest --collect-only;
  3,209 with the real corpus, passed 3,182 / 3,191 by the script's own arithmetic); chapter_figures --verify OK, every live-read pin equal.
  Partial counts: test_fills_db expects R2's three months, flagged in 2024-04, 2024-05, 2025-06. Checks: those tests plus
  test_demo_rehearsal 47 passed; --optin 17/18 (rollover: seed). Not run since: the whole --full (the other session was still editing).

TWO PLANS, KEPT APART (decided by Kelvin, 2026-12-03 brief 2; Dated record (2026-12-03)).
  MANUSCRIPT PLAN: cycle 2026-03, lp_run 11, 108 rows / 323,868 pieces, on real sales only. The plan: line above, every manuscript check
    (scripts/manuscript_figures, the pinned figures, tests/invariants/test_a_plan_agreement.py) and the NUMERIC GATE pin to this one.
  LIVE DEMO PLAN: cycle 2026-04, lp_run 12, 126 rows / 96 ordering / 1,004,464 pieces, on generated March 2026 sales (labelled,
    _src_file qa_synthetic_march; the month load of 2026-12-03). It is what the pages show while March is loaded. It is never quoted as a
    result, never pinned, and a later load or rollback may replace it without a gate: it moves with the demonstration, not with the paper.
LAST FIXES BEFORE THE DEFENCE (2026-12-03 night, master prompt; Dated record (2026-12-03)). One writer.
  1 FAILED ROLLBACK CLEARED ON LIVE (the one approved live write). On Render, rollback of 2026-03 failed step 3 "PINNED FIGURES DO NOT
    REPRODUCE: ... hash differs"; step 1 had already committed (tables back), so the point demo_revert_m202603 stayed. Re-run from a clean
    worktree at the deployed commit cfb4f92 on Windows: `python -m scripts.demo_session rollback --month 2026-03 --yes --target-public --by yuan`,
    146 s: 1/4 0 tables put back, 2/4 plan 2026-03 108 / 323,868, later plans 0, 3/4 51 pinned figures reproduce, 4/4 point dropped. Read only
    afterwards: no demo_revert schema, status loaded [] / plan 108 / 323,868, a March file checks ok (709 products, expected 2026-03). Worktree
    removed; result copy local/month_rollback_live_2026-12-03_windows.json.
  DIAGNOSIS (track A): core.autocrlf=true checks the four docs/published_snapshot_2026-10-24/*.csv out with CRLF on Windows; their pins in
    docs/PUBLISHED_FIGURES_SNAPSHOT_2026-10-24.json were the CRLF bytes; git stores LF, so a Linux checkout (Render) hashed other bytes: all 4
    differ there. Figures were never different. Fix (8470e09): snapshot_published_figures.sha256 normalises CRLF to LF, write_frozen writes LF,
    the 4 input pins re-pinned to the git blobs' hashes (no figure pin touched). Proof: Linux container 512 MB / 0.5 CPU (QEMU VM, dsd:py313),
    LF trees (git -c core.autocrlf=false archive; plain git archive here writes CRLF): cfb4f92 FAIL on all 4 inputs (= Render), 8470e09
    "OK: 51 figures reproduced from the frozen rows". The full load + rollback was NOT run in the container; the database part of step 3
    reads the database and passed on Render. Side finding: tests/test_published_snapshot.test_figures_reproduce_from_the_frozen_rows needs a
    database (accepts exit 0 only).
  B: a rollback marks its four checks as stages (rollback_restore / _plan_check / _pins_check / _drop_point, ok false on the failing one;
    backend/batch_timing labels), saved with the run like a load's. The "practice copy said it was JSON" warning came from 204 answers (empty
    body, JSON content type, the heartbeat): 204/205 and empty bodies are no longer parsed (backend/practice_copy.py).
  2 QUICK PUSH 5b5ea53 (pushed, kelvin-be fast-forwarded): D-P1 Summary/What to order count = Reorder Act Now (below target + not counted,
    "87 below target or not counted (9 not in the stock count)" on the live sweep's data); tiles "Not counted, order waiting for a decision"
    / "Out of stock, not in the plan". D-P2 flags: +4 LOW pairs (SURF FABCON LP/BF, CLOSEUP RED HOT x2), +1 in 8470e09 (KNORR 64320191 ->
    64971078, the sweep's F1 headline drop), never merged; a unit-size change reads "Replaced by a new size" (recode_candidates.pair_kind,
    11 pairs). D-P3 no pill on Pieces sold when a side is generated; comparison cards say so under the title. D-P4 "generated". D-P8 "new"
    under 1,000 pieces or P10,000 earlier. SWEEP P5-P7, M2-M10 mechanical. M1 left: the backend already clips; the browser asking for Dec
    keeps the API's "not on record yet" note.
  3C SWEEP on ssm_resume_test (March loaded), 9 ranges x 7 routes + pages, read only (local/sweep_2026-12-03b/): fixed F1 (pair), F2 pareto
    label ended Dec 2026 (now the last month with sales), F8 year-ago column names the generated month. F5 not a defect (tile 3 = outside
    the plan). F3, F4, F6 for Audrey (below).
  DATA-7 for the manuscript (docs/MANUSCRIPT_CHANGES_2026-12-02.md section 12): 5 of 108 not in the stock count, 2 ordering, 11,472 pcs
    (3.54%), queried on ssm_check.
  5 Month load RE-REHEARSED (closure changed: snapshot_published_figures.py, demo_session.py): EVERY STEP EXACT, plans unchanged (April
    126 / 987,558, May 126 / 940,272), local/month_load_rehearsal/20261203T224343; attestation rewritten. Control grid 211 of 211 captured
    on ssm_fe_items, every API 200, no console error but Del Monte's expected "tabs disabled"; the text scan's hits are the new wording
    "MASE (error vs a naive forecast)" and the card title "Error by class" (local/grid_final_2026-12-03/).
    check.sh --full on the LOCAL COPY ssm_check, run from C:\ : 13 of 14, the one failure the pytest totals (+3 tests: collected 3,153 to
    3,156); re-pinned with chapter_figures --write --junit from the same suite re-run inside the fence (local/check_runs/junit_20261203:
    3,138 passed, 18 opt-in skips, 0 failed; --verify-junit OK); only the four test-count figures changed, no data figure.
  4 LIVE RE-RUN READ (2026-12-04, read only; Dated record (2026-12-04)). batch_run 20261203T164938Z, kind plan, month 2026-03, done,
    exit 0, 493.0 s (database writes 97.4 s, summary tables 228.9 s, outside a stage 20.1 s), started by Audrey's account. Plan 2026-04:
    126 rows, 96 ordering, 1,004,464 pieces, lp_run 12, 0 decided; plan 2026-03 unchanged 108 / 323,868 (lp_run 11), its 61 ordering
    rows now accepted by the load's accept-waiting step (by design, decided_q_i NULL = the recommended quantity; a rollback restores
    pending). Forecast_Result 2026-04: 176 ok, 2 insufficient_data, 1 dead_sku. Generated month 2026-03; rollback point
    demo_revert_m202603. mart.refresh_status planning_stale = false (refreshed 16:57 UTC): no fix needed.
    Stage seconds: checks 8.3, file 2.3, rollback point 37.8, accept orders 35.8, sales rows 1.3, ABC 8.1, forecast 145.7 (XGBoost
    6.1, writes 12.7, summary tables 70.5), LP 128.1 (safety stock 7.3, solve 0.2, writes 8.5, summary tables 92.5), review flags
    29.7, summary tables 65.8, review 5.6.
  F6 (D-P1 wording): one sentence on the Dashboard's What to order card and Reorder's Act now alert (utils/actNowSentence.js):
    "B below target + C not in the stock count = B+C waiting for a decision, + D outside the plan = total"; live reads 78 + 9 = 87,
    + 6 = 93 (Kelvin's figures); the local copy ssm_resume_test reads 78 + 10 = 88, + 5 = 93.
  OTHER MODELS ON LIVE (approved after the re-run): forecast_challenger model_* rows written, nothing else. backtest 2025-03..2026-02
    5,941 rows, 57.1 s from Windows (reproduces the stored as-served run, gap 0 on 1,990 rows); cycle 2026-04 528 rows, 44.5 s from
    the Linux VM (xgboost 3.4.1, as Render: Windows refused, max gap 7.28e+03 pieces, because XGBoost draws differ by build; Linux
    gap 0 on 176 rows). Read afterwards: plans and Forecast_Result unchanged; "62 of 164". RE-RUN AFTER A LOAD: backtest from any
    machine; the cycle rows on Linux (the VM, or a Render shell) when Render made the forecasts.
  MERGE (2026-12-04): Main-Front-&-Back had moved to 8d433d3 (Audrey's dashboard work, merged with 5f42b39); merged in by git merge
    (baec30f). Conflicts: imports and the forecast widget's props kept from both; the What to order action card (where F6's sentence sat)
    taken as Audrey's PlanOrdersCard, so the Dashboard's F6 sentence is gone with it (Reorder keeps it; utils/actNowSentence.js is there
    for her card). After it: planVsRule.js comment figures replaced by placeholders (provenance); test_stated_behaviour_text reads
    OrderCards.jsx too (the policy card's weekly-order assumption moved there). Pytest totals re-pinned 3,164 to 3,175 collected (3,157
    passed, 18 opt-in skips, 0 failed); 391 frontend tests pass; build clean.
  LAST FIXES (2026-12-04, Kelvin's implement brief; Dated record (2026-12-04)). Live read only, nothing written; no model, plan or pin moved.
    1 Other models: overall() now gives three head-to-heads of the history-band model, read on live: lower error than MA3 in 91 of 138
      products, TSB 65 of 137, XGBoost+MA3 22 of 53 (Mar 2025 - Feb 2026, WAPE), with a note that the band is the Apr 2026 one; the
      "62 of 164" best-of-three line is gone.
    2 Not counted: Summary "Could run out" pill "11 of the 66 that could run out are not in the stock count" (plan_gaps.could_run_out);
      Reorder "9 not in the count +5 not counted with no order" (14 not counted, from the rows). utils/notCountedLabels.js, reorderView.js.
    3 Stock comparison: pieces_summary.stock.previous.skipped_flagged names the flagged counts walked past; the pill and the verdict read
      "vs Jan 2026 (Feb 2026 count flagged, skipped)" and the verdict compares against the pill's month (utils/stockCompare.js).
    4 Generated flags (backend/practice_copy): a block with stock_count true (kpis.soh_snapshot, pieces_summary.stock) is no longer flagged
      generated; a sales_window holding the generated month flags weeks of cover; plan_gaps (and its two tiles) carry the plan's month,
      so they read rests_on_generated_sales; turnover's pieces_series point stays flagged. tests/backend/test_generated_flags_dashboard.py.
    5 a-l status: all done but (a)'s Reference Guide entry (weeks of stock said ÷ 4.35; the chart uses the month's days ÷ 7): fixed.
      m (report only): 3 products with MASE below 0.1 for 2026-03 (68212522 0.009, 64953872 0.026, 64985759 0.038), all 3 in lp_run 11's
      108 rows; lp_run 10's rows are not on live, so whether they were in its 115 is unresolved (settle: the 2026-12-02 backup).
    Pytest totals re-pinned (+6 tests): 3,181 collected, 3,163 passed, 18 opt-in skips, 0 failed (local/check_runs/junit_20261204, inside
      the fence; --verify-junit OK); clean clone 3,175 / 3,154. Only the four test-count figures changed. 395 frontend tests pass; build clean.
  ONE FORECAST CHART, ONE TEST WINDOW, MAPE (2026-12-04, Kelvin's implement brief; Dated record (2026-12-04)). Live read only; no model, forecast,
    plan or pin moved; nothing in the month-load closure.
    SKU Forecast: the main card draws past, tested (Mar 2025 - Feb 2026: actual + "Forecast served", on the switch MA3 / TSB / XGBoost+MA3)
      and next. A model too short for the product reads "not eligible: needs N months". Tiles Tested on / Accuracy / Typical miss read the
      same months (backend/other_models.py; forecast_challenger served values equal the default accuracy run on all 1,990 product-months,
      read on live). The tested-months card lost its line chart and sits under the main card (miss bars, even ticks). One tooltip
      (ForecastTooltipBox). The model-compare card reads the same months. The forecast run's own check months are no longer named; its
      MASE stays the order plan's entry test and is said in the Accuracy tile when stored.
      The chart now opens a year before the tested months when the picked range would cut them (the header's default range did), and says
      so under the chart; a range ending before the tested months is as picked. Screens (local/screens_2026-12-04/) were taken on
      ssm_screens, a restore of backups/full_backup_20261203T191826Z (April 126 / 96 / 1,004,464, as live).
      FOUND: scripts/local_pg.restore cannot reload public.month_upload (bytes column), so a backup taken after a month load does not
      restore as it is (`check_copy make` from such a backup would fail); the screens restore left that table empty. Not fixed.
    Pytest totals re-pinned (+4 tests): 3,185 collected, 3,167 passed, 18 opt-in skips, 0 failed (local/check_runs/junit_20261204b, inside the
      fence; --verify-junit OK); clean clone 3,179 / 3,158. Only the four test-count figures changed. 398 frontend tests pass; build clean.
    Measure: MAPE per line with MASE; undefined when a tested month sold nothing. Head to head on MAPE, live: lower error than MA3 in 85 of
      129 products, TSB 66 of 123, XGBoost+MA3 15 of 40; 146 compared, 18 left out (a tested month sold nothing), of 176 forecast products.
      On WAPE (before): 91/138, 65/137, 22/53. SKU 68764000: served MAPE 19.1%, MASE 0.56, WAPE 17.7%; repeat last month MAPE 32.9%.
    Summary: PlanOrdersCard carries Reorder's Act now sentence (actNowSentence); the stock verdict has one pair of brackets. Recipe card:
      factor to 3 decimals, TSB written out once, hover on fading / succession.
    Lint: the 3 named findings in SKUForecast.jsx are fixed. CORRECTION: the "3 errors" reported earlier were the last 3 lines of the output;
      SKUForecast.jsx had 14 findings and 11 unused-variable ones remain (not touched). check.sh runs `oxlint --quiet` with
      frontend/.oxlintrc.json, where these rules are warnings, and --quiet hides warnings.
OTHER MODELS SWITCH + FORECAST CARD TESTED MONTHS (2026-12-04, local only; Dated record (2026-12-04)). Nothing written to live yet.
  B "Show the other models" on SKU Forecast's Forecast vs actual card (frontend PagePieces.ForecastVsActualCard, utils/otherModels.js):
    default line "Model used for this product's history length (MA3 / TSB / XGBoost+MA3)"; switched on, the two other models' stored
    one-step lines over the same tested months, WAPE and MASE in the legend, a note per line (below its minimum history / not enough
    history to run), and the line "Across all N forecast products, the model chosen by history length had the lower error in X of N".
    Served by GET /forecast/{sku} other_models (backend/other_models.py) from forecast_challenger rows challenger model_* (migration
    0076, no new migration), written by scripts/store_other_models.py (cycle: each model for the forecast month; backtest: the 12
    tested months ending two months before it, reproduced against the default as-served run). On ssm_resume_test (April cycle):
    cycle 528 rows 8.8 s, backtest 5,941 rows 33.8 s, reproduce gap 0 on 1,990 rows; "62 of 164", 12 with no tested months.
    Score objects carry first_month/last_month so the generated-month label keeps real months' scores.
    Fixed with it: the card's tested range ended on the generated month after a load, so the whole answer was withheld and the card
    vanished (SKUForecast.jsx vsActualEnd now stops before the first generated month).
    Re-run after a month load (live needs --target-public): `python -m scripts.store_other_models --write` then
    `python -m scripts.store_other_models backtest --write`. Live run waits for Yuan's re-run (it must match April's forecasts).
  C2 GET /dashboard portfolio_forecast.tested (backend/forecast_tested.py, read only): per tested month, the card's current products with
    a row in the default backtest run; forecast/actual sums, products_scored, net miss, direction; generated months left out; no %.
    Chart in the widget's chart body (ForecastTestedChart.jsx). On ssm_resume_test: 11 months, 89 to 112 of 126 products a month.
  C screens (local/screens_2026-12-03/): turnover card shows its formula (yes); no one-line problem statement at the Summary top (a
    question headline and a two-line lede on the 3-week rule).
  CHECKS: check.sh --full on the LOCAL COPY ssm_check, 13 of 14; the one failure, the frontend motion test (the new chart's series lacked
    the shared motion), fixed in d2f4f9c and all 351 frontend tests then passed. Pytest totals re-pinned 3,156 to 3,164 collected
    (3,146 passed, 18 opt-in skips, 0 failed); only the four test-count figures changed. Commits c9e2260, be927ad, d2f4f9c NOT pushed.
BATCH 2 OF 2026-12-03 (Kelvin's brief: SKU Forecast crash first, then items 0b-7; Dated record (2026-12-03)). Nothing written to live.
  0 SKU FORECAST CRASH "Cannot read properties of null (reading 'toLocaleString')". Cause: backend/practice_copy.PracticeBodyLabel withholds
    entry_test.mase_passed / mase_scored as null (with accuracy_withheld) while live holds generated March sales; SKUForecast.jsx (HEAD lines
    1754-1761) called .toLocaleString() on them. Intermittent because only a range ENDING BEFORE March is withheld (Oct 2025-Mar 2026 loads).
    Fix: the tile shows the withheld wording; utils/formatNumber.localeOrDash for every bare X.toLocaleString() in 32 frontend files.
    Evidence: local/grid_batch2_2026-12-03/ on a copy with March loaded (ssm_resume_test): HEAD's frontend 8 of 12 FAIL with that exact
    error (y2024, y2025), the fix 110 of 110 PASS (11 ranges x 9 targets fresh + in-app product switches; 65 answers withheld).
  0b "Tested on" names a generated month in its window; Typical miss names its own months and source, and the note says why they differ.
  1 REXONA 68562304 / 64824382 and CREAM SILK 67462921 / 64356034 / 64900598: MISSED by the detector (not HIGH or MEDIUM), why in
    docs/RECODE_CANDIDATES.md (top-seller review); 19 look-alike pairs added LOW / unconfirmed, flagged "Possible code change", none merged.
  2 THE FOUR CRITICAL ROWS WITH AN ORDER OF 0 on the Apr 2026 plan (live, read only; 0 of 25 Urgent): 64314344 DOVE (count 4, 1,200 on
    the way), 64957375 KNORR PORK (0, 4,704), 64971078 KNORR ORIG (0, 6,768), 68200184 CLOSEUP (13, 864). Each is covered by its accepted
    March order still on the way (expected_receipt 'expected', due 2026-12-06), which the LP counts as opening stock (stock_opening_v):
    need 0, not an allocation cut. The page read "4,552 short" because short_units left the receipts out. Fix: GET /recommendations
    carries receipts_on_the_way and zero_order_reason, short_units nets the receipts, the Reorder page shows "covered by N pcs on the way"
    beside the 0 and the receipts in the working. The manuscript plan (2026-03) had no receipts: unchanged.
  3 Review flags: scripts/run_month.py runs scripts.compute_review_flags --write --no-mart-refresh after the plan, every run and resume,
    optional (a failure is reported and the batch goes on). It reads labelled rows only under the forecast's own permission
    (practice_switch.labelled_rows_permitted), passed on to GlobalForecaster, route() and analytics/forecasting/review_flag.py (the
    first rehearsal stopped the step there, "history contains 1 placeholder (is_demo) months"; tests/test_review_flag_labelled.py).
    On the loaded copy: April, 179 flags, reproduce gap 0 on 176 rows. 16 s, peak working set 260 MB on the local copy. Live: Yuan is rolling back March on live
    (2026-12-03 night, not read from here) and re-runs the March load on the new code after this deploy, which writes the April flags.
    By hand, if ever needed: python -m scripts.compute_review_flags --calendar-factor --write (not run on live here).
  4 Footnotes name no one: "Unconfirmed until SSM confirms the pair".
  5 A resume (a plan run with no sales_rows or load stage) is left out of "Usually" and shows "Resumed: finished" in Earlier loads.
  6 Control grid 211 of 211 PASS on the unloaded copy ssm_fe_items (local/grid_batch2_2026-12-03/regression/GRID.md); SKU Forecast grid
    110 of 110 on the loaded copy (item 0). Month load RE-REHEARSED on the final code (closure 106 files: + scripts/compute_review_flags.py,
    its edits to review_flag.py, run_month.py, recommendations.py): EVERY STEP EXACT, plans unchanged (Windows: April 126 / 987,558, May
    126 / 940,272); the review-flag step ran in all 6 loads, 0 failed (179 flags for 2026-04, 176 for 2026-05); 16 tables change per first
    load (was 15: + review_flag). local/rehearsal_2026-12-03b/. check.sh --full on the LOCAL COPY: 13 of 14, the one failure the
    pytest totals (+22 tests: collected 3,131 to 3,153); re-pinned with chapter_figures --write --junit from that fenced run (3,135 passed,
    18 opt-in skips, 0 failed; --verify-junit OK); only the four test-count figures changed, no data figure.
  Side finding: this VS Code bash hands child processes a lowercase c:\ working directory; the error card's render test then loads two
    Reacts and fails (3 of 4). From a C:\ directory it passes 4 of 4. check.sh was run from PowerShell at C:\.
LIVE MARCH LOAD RESUMED (2026-12-03 12:07-12:09 UTC, read on live read only afterwards). 5101b15 deployed by Yuan (/health 5101b1582d23);
  Run analytics pressed: batch_run 20261203T120758Z done, exit 0, 106.6 s (summary tables 67.0 s: mart.refresh() 51.6 s, refresh_log 86;
  planning 9.2 s, refresh_log 87; decomposition stamped 12:09:11, 104 rows). Plan 2026-04 still lp_run 12, 126 / 96 / 1,004,464; 2026-03
  108 / 323,868. refresh_status.stale false (refreshed 12:08:09); planning_mart holds 2026-04 (126 rows); forecast history run 30 captured
  (source 10:54:19 = forecast_result); checkpoint demo_revert_m202603 'loaded' (126 / 1,004,464); 709 March rows, none rewritten.
  planning_stale true (the side finding below). No timeout in this run by its outcome (exit 0, every step committed); the Supabase log was not
  read from here. The plan: line above still names the 2026-03 cycle; live's newest plan is now 2026-04 (lp_run 12) on generated March sales.
LIVE MARCH LOAD STOPPED AT THE DASHBOARD TABLES; RESUME AND REFRESH FIX (2026-12-03 night, Kelvin's brief). Live job 20261203T105152Z
  (started 10:51 UTC by Audrey's account, exit 1 at 11:01, 581 s): sales written (709 rows), ABC, forecast and the 2026-04 plan written
  (lp_run 12: 126 rows / 96 ordering / 1,004,464 pieces = the Linux rehearsal), then all three summary refreshes (the forecast step's, run_lp's,
  run_month's) cancelled by statement_timeout. Read on live (read only): statement_timeout 2min from Supabase's
  /etc/postgresql-custom/platform-defaults.conf (pg_settings source "configuration file"; no role or database override for postgres); our code set
  no 2 min limit. Marts stale since 08:01 UTC (refresh_status.stale true, planning_mart newest cycle 2026-03); the forecast step's history capture
  was rolled back with its refresh (mart.forecast_run newest 28); checkpoint demo_revert_m202603 state 'failed'.
  Why the page could not resume: backend/batch_checklist.build_checks tested "already_ran" (the uploaded file + ABC done) and "plan exists" BEFORE
  can_resume, and can_resume read only the job in this process (a Render restart forgets it). Fix: can_resume first; on live it also reads the
  month's rollback point (state taken/failed, backend/routers/monthly_batch.unfinished_load), which survives a restart. scripts/demo_session.py load
  already resumed (keeps the rows, skips done steps); unchanged.
  Refresh fix (analytics/marts.py): every refresh transaction sets SET LOCAL statement_timeout = '15min' (REFRESH_STATEMENT_TIMEOUT; nothing global);
  refresh_marts / refresh_marts_engine / the manual refresh commit after each step (refresh_marts_conn: forecast capture when asked, mart.refresh(),
  planning mart, error decomposition); run_month asks for the capture (idempotent). Batching inside a table was asked for tables over ~30 s locally:
  none is. Measured on the restored live copy ssm_resume_test, database statement_timeout 2min (local/resume_test_2026-12-03/measure_steps.json):
  mart.refresh() (5 tables) 13.8-17.4 s, backend peak working set ~255 MB (includes up to 128 MB shared buffers), 146-198 MB temp; planning 2.4-2.5 s,
  ~80 MB; decomposition 1.1-1.2 s, 92-112 MB; capture 0.01 s. Splitting mart.refresh() itself needs a migration (not done).
  Local resume test (local/resume_test_2026-12-03/, restore of full_backup_20261203T102636Z = live at 10:26 UTC, statement_timeout 2min): March loaded
  through the routes with EXCLUSIVE held on mart.sales_mart and the three refreshes cancelled -> failed, exit 1, Order plan done, Dashboard tables
  stopped; API restarted; checklist "Monthly run not already completed" PASSED, can_run true; Run again -> abc/forecast/lp skipped, 709 rows kept,
  forecast captured, marts refreshed, exit 0 in 32.5 s; plan 2026-04 126 / 97 / 987,558 (Windows reference). planning_stale stays true after
  any month load (review flags are not recomputed for the new forecast month; also on the HTTP rehearsal copy, old code): side finding, not fixed.
  Tests: targeted 217 passed; check.sh --fast GREEN on ssm_check. Month load re-rehearsed (analytics/marts.py and scripts/run_month.py are in the
  gate's closure): 11 of 11 EXACT on full_backup_20261202T133946Z, 2026-12-03 11:47 UTC, plans as before (987,558 / 940,272); attestation rewritten.

DASHBOARD ITEMS AND LINUX REHEARSAL (2026-12-03 evening, Kelvin's run-through brief; local only until pushed). 17057de: lines
  straight (lineDesign.LINE_TYPE 'linear', reverses the smooth lines of e1319f9, 2026-11-30); the counted March stock drawn outside
  the not-yet shading; pieces axis says "Pieces" once; product names wrap at 1366 (Money tied up, Stock with no sale); the ₱1.4M card
  says "inventory value, last purchase price"; /dashboard reorder_preview.order_by_urgency and the Suggested orders card split by
  urgency (Critical 12 of 12 ordering 51,088; Urgent 5 of 5 35,004; Planned 44 of 91 237,776; = 61 / 108 / 323,868); Reference Guide
  technical text in short paragraphs (same words). SKU Forecast vs actual checked for 3 products (36 of 36 months equal the backtest
  run and the demand view); top-seller changes already has the pieces/pesos switch; class share shows both rows (adviser C1, no switch
  added). backend/routers/dashboard.py and dashboard_range.py changed; neither is in the month-load import closure (105 files), the
  attestation test passes, so no re-rehearsal. Control grid 211 of 211 PASS (local/grid_items_2026-12-03/GRID.md, ssm_fe_items).
  Linux rehearsal of the March load on the merged copy (restore of full_backup_20261202T133946Z, code 17057de, 512 MB / 0.5 CPU
  container, cold cache, API polled): April plan 126 rows / 96 ordering / 1,004,464 pieces, forecasts 176 ok / 2 insufficient data /
  1 dead, load 193 s, no out-of-memory kill (local/infra_capacity_2026-11-29/linux_1203/). Windows gave 126 / 987,558 (97 ordering).
  This is what Render should show after the live March load (docs/RUNBOOK_MONTH_LOAD_RENDER.md 5.6).

BRANCH RENAMED (2026-12-03, the team on GitHub, 08:35 UTC by tamagaur): thea-dashboardedits -> "Main-Front-&-Back", now the
  repo's default branch; Vercel Production and Render deploy it. Same commits (f2b6fed at the rename); local branch renamed, upstream
  team/"Main-Front-&-Back". Every entry below that named thea-dashboardedits now names the new branch (the same branch).

MERGED RE-CODES: PHASE 3b, LIVE (2026-12-03). Render deployed by Yuan, /health 201c419377fc (15:22 Manila); Vercel deploys
  Main-Front-&-Back by itself. `python -m scripts.apply_recode_merge --check` passed, then `--target-public` 15:24-16:04: backup
  full_backup_20261203T072437Z (RESULT: PASS), rollback point, 0083, 38 pairs synced, ABC, segments, forecast, review flags, backtests,
  re-plan, marts. Live: lp_run 11, 108 rows / 323,868 pieces, 61 ordering, Critical 12 and Urgent 5 (all ordering), Tier A as of
  2026-02 177; 13 March forecast rows deleted (the 13 codes below). Every measure equals the rehearsal; the one flagged difference
  was list ORDER of the 4 merged backtest runs (ORDER BY label: live collation en_US.UTF-8, local English_Philippines.1252; run ids
  25-28, labels, counts and sums identical), so no rollback. API, live vs check copy, 15 GET routes in-process with the cache
  bypassed (no data version on the request; cache counters stayed 0): equal except timestamps, code_version, 2 surrogate
  recommendation keys and FSN row order (same 1,068 rows, same values; that route does not sort). check.sh --fast --live GREEN
  (8 of 8, 41 invariant tests). Response cache: the data version moved (mart.refresh_status refreshed_at 2026-11-13T08:09Z ->
  2026-12-03T08:01Z), so every server's cache drops all entries on its next request; backend/recode_state's 60 s cache had
  expired; the frontend keeps no responses (api/cache.js TTL 0). Unfenced test run of Phase 2b: live's app/demo/mart/public
  tables compared row by row, backup 20261130T163346Z vs 20261203T063744Z: public, mart, demo identical; app has 1 failed
  sign-in (2026-12-01) and 3 admin sessions (2026-12-01, 2026-12-02 04:58Z, 2026-12-03 06:15Z), none in the 2b window. Rollback
  point dropped after the checks; rollback now = restore full_backup_20261203T072437Z (`python -m scripts.local_pg` cannot
  target live: ask before any restore of public). The live March month load is safe to run from here (pairs in sync 38/38).

MERGED RE-CODES: PHASE 3a (2026-12-03 afternoon; live READ ONLY so far, nothing written to live). team/Main-Front-&-Back and
  team/kelvin-be were both still 18e0237 (fetched 14:36 Manila): no merge needed. Live backup full_backup_20261203T063744Z
  (RESULT: PASS; app 399, demo 28,728, mart 299,644, public 322,053 rows). Tested restore = `python -m scripts.apply_recode_merge
  --rehearse --backup backups/full_backup_20261203T063744Z` (14:52): the restore equals live on every public and mart table (only
  app.users differs, not compared), start plan 115 / 330,212, result 108 / 323,868 (61 ordering, SS 463,050.97), equal to the merged
  check copy on the 15 compared measures; 13 March forecast rows deleted (64373260, 64895400, 64957373, 64971076, 67469129, 67834798,
  67834803, 68176942, 68854475, 68854478, 69668147, 69668151, 69731886). Attestation docs/RECODE_MERGE_REHEARSAL.json (files sha256
  f65a2cee8f0cb320...). Next: push, Yuan deploys Render (Vercel deploys Main-Front-&-Back by itself), then Phase 3b: `--check`,
  `--target-public`, cache clear, verify; rollback = `python -m scripts.apply_recode_merge --rollback --target-public`.

MERGED RE-CODES: PHASE 2b, CHECKPOINT 2 (2026-12-03, early morning; committed locally, NOT pushed; no live access by this phase's own
  steps; live still lp_run 10 and ledger 0082). Evidence (git-ignored): local/recode_merge_2026-12-02/ (holm/, compat/, *_2b.log).
  HOLM (all 127 alternatives re-scored on the merged inputs, 8 workers, pool 01:43-02:24): 0 pass H1, 0 pass H2, 71 Holm rejections (was
     70), 0 nominal wins (was 1: 2e (s,S) minimum order, p 0.0048), 9 inert. B = 10,000 for 125, 2,000 for f5 and 15d. Combined peak
     1,940 MiB sampled (upper bound 1,969) against 41,790 MiB free at start (4.7%; the sample also holds the 3b grid's server and browser).
     h5_more/run.py wrote into h2_forecast/results.json (its `from run import *` brought h2's MYDIR); fixed locally, h2 re-run, its
     checksum held after h5. The band family fell back to iv_grpconf again (no method passes the interval bar; it is still TRAIN-narrowest).
     Figure r, t, u, v values and the old -> new tables: docs/MANUSCRIPT_CHANGES_2026-12-02.md section 9. No conclusion changes direction
     or loses significance. "All in the losing direction" (the chapter pack D-08, old Figure v) is false, before and after: greedy
     rationing's rejected cells lose less at cost and hold more stock. The figure now says "none is a win under the bar".
  COLOUR FIGURES r-v read local/recode_merge_2026-12-02/holm/sweep_m and take every population count from its outputs (108 planned,
     206 scored); s also took the merged MAPE intervals (it read the old sweep's in 2a).
  COUNT: 655 measured figures moved (437 in 2a + 218 of 224 compared in 2b). 439 in Phase 1 = the 437 + two actuals fingerprints.
  DEPLOY-WINDOW COMPATIBILITY. (a) The NEW backend on a database WITHOUT 0083: backend/recode_state.py reads the pairs in force from
     public.product_recode (none when the table is absent; cached 60 s per database URL); the recode flags, the merged-from link, the SKU
     list, the class-changes flags and the default backtest label (marts.default_backtest_label) follow it. Before this, 3d882be on a
     pre-0083 copy showed an empty accuracy card (its default label named a run that does not exist there), hid the 38 old codes and
     labelled pairs merged that were not. Now it answers as 18e0237 does there (4 null recode_merged fields aside), and as 3d882be on the
     merged copy; every GET route answers on pre-0083 (test_i). The monthly batch refuses with 409 recode_pairs_not_synced until the
     database's pairs equal the file's, so no load runs between the deploy and the live merge. tests/backend/test_recode_state.py (11).
     (b) The NEW frontend on the OLD backend (18e0237) on a pre-0083 copy: control grid 108 PASS, 2 FAIL that are the stage-5 check for
     "Merged from" (absent by design on the old backend; the page draws the old code in full), 0 console errors, no API status >= 400
     (local/recode_merge_2026-12-02/compat/grid_b/GRID.md). (c) NOT READABLE FROM THE REPO: frontend/vercel.json has no git settings, so
     Vercel's default (deploy on every push to a connected branch) applies unless its dashboard says otherwise; the production branch is
     set there. No render.yaml: Render's auto-deploy switch is dashboard-only. This entry's 2026-11-06 note said a push to
     Main-Front-&-Back triggers a Render deploy (not confirmed).
  LIVE MERGE SCRIPT: scripts/apply_recode_merge.py --rehearse --backup <live backup> | --check | --target-public (apply_calendar_grain's
     pattern: the rehearsal restores the backup locally, proves it equals live table by table, runs the chain, writes
     docs/RECODE_MERGE_REHEARSAL.json; the live run refuses on a dirty tree, a files-hash change, a failed preflight or any public/mart
     table differing from the rehearsal's start, takes its own backup_everything, runs the chain and compares). Exercised on a local
     stand-in for live (ssm_live_standin = backups/full_backup_20261130T163346Z): rehearsal 668 s, copy equals stand-in (0 tables), result
     equals the merged check copy on all 15 measured keys; 13 March forecast rows deleted (64373260, 64895400, 64957373, 64971076,
     67469129, 67834798, 67834803, 68176942, 68854475, 68854478, 69668147, 69668151, 69731886), 1 added (65494416).
     tests/test_apply_recode_merge_live.py (5).
     ROLLBACK (added 2026-12-03): --target-public takes an in-database rollback point after its backup (schema demo_revert_recode_r1,
     scripts/demo_revert's machinery plus the views/functions 0083 replaces); --rollback --target-public restores it in one transaction.
     Tested on a throwaway restore (ssm_rb_test): point, chain, rollback -> every table of all four schemas, the definitions and the
     privileges equal the start, preflight passes again (local/recode_merge_2026-12-02/rollback_test.json, PASS). END TO END on the
     stand-in at f02381e (2026-12-03 afternoon): --rehearse (364 s, 0 tables differ), --check passed, --target-public (backup_everything
     RESULT: PASS, rollback point 20 tables copied / 61 fingerprinted, chain, "identical to the rehearsal", 328 s), --rollback
     --target-public ("ROLLED BACK AND PROVEN", 32 s), --drop-rollback-point, --check passes again. Logs local/recode_merge_2026-12-02/
     standin_*.log; the stand-in's backup and attestation moved to local/recode_merge_2026-12-02/standin/ (never the live ones).
  REHEARSALS (closure files changed), on the merged backup full_backup_20261202T133946Z: month load EVERY STEP EXACT, attestation
     rewritten (local/recode_merge_2026-12-02/rehearsal_2b.log); over HTTP 11 of 11 steps exact (http_rehearsal_2b.log); 0 connections
     beyond the machine in either.
  CHECKS: pytest totals re-pinned for the 16 new tests (3,131 collected, 3,113 passed, 18 opt-in skips; f02381e); check.sh --full on
     the merged LOCAL COPY GREEN, 14 of 14 (2026-12-03 14:29; not a check of live).
  INCIDENT: during 2b two test files were run without the egress fence (tests/test_marts.py, tests/backend/test_error_decomposition.py);
     backend/main.py's load_dotenv gave them the live pooler, so they READ live (3 test_marts tests failed on a broken transaction). Their two
     live tests open SET TRANSACTION READ ONLY (read in the code); the same file's TestClient tests ran the app against that URL too, and
     what those touch is not established: whether any live row changed is checked in Phase 3b. Every later pytest ran fenced.

MERGED RE-CODES: PHASE 2a (2026-12-02, night; Yuan's option 2; committed locally, NOT pushed; no live access of any kind; live still
  lp_run 10 and ledger 0082). Evidence (git-ignored): local/recode_merge_2026-12-02/ (PHASE2_TIME_PLAN.md, PHASE2A_REPORT.md).
  CHECK COPY: ssm_check is now the MERGED state, restored from local/recode_merge_2026-12-02/backup/full_backup_20261202T133946Z (a backup
     of ssm_recode_v2 = live's backup full_backup_20261130T163346Z + 0083 + `scripts/apply_recode_merge.py --local`, final 2a code, its
     stored segmentation runs rebuilt too). The
     plan line above, CLAUDE.md's constants and every pin describe that copy; live matches them since Phase 3b (2026-12-03).
  FIXES: the SKU list leaves out merged old codes (backend/routers/sku.py); accuracy_mart leaves them out, so runs 20-23 no longer score
     an old code against 0 (0083); the root tests/conftest.py registers real_permission_store (no unknown-mark warning; its 102 tests run);
     the practice copy is not used by the month-load rehearsal (it widens its own copy's view through analytics/demo_session), so it is
     unchanged. LOGGED ONLY: /segment's sku_traits / sku_segment are never refreshed by the month load (stale for every product).
  PINS RE-WRITTEN (all from the merged copy, copied into docs/ on purpose): PUBLISHED_FIGURES_SNAPSHOT current_figures (aggregates only;
     its frozen per-product rows stay the 2026-10-24 record, hard rule 9), EVALUATION_METRICS, ACCURACY_AS_SERVED, CHAPTER4_CODE_FIGURES
     (chapter_figures now reads the current March plan, not lp_run 10), MANUSCRIPT_HELD_CHECKS (141 held), MANUSCRIPT_TABLE_DATA, FIGURES.md
     and the greyscale and colour figures; manuscript_figures plan tables; rehearse_marts recorded idle stock and stock-limited split.
     The change list for the chapters: docs/MANUSCRIPT_CHANGES_2026-12-02.md (Holm, band coverage, bootstrap, scenarios: filled in 2b, above).
  LOAD FIX: scripts/demo_session.py's row check counts a merged pair's two codes as one product (a generated or real month file can carry
     an old code's last sales; the merged view adds them into the new code's row), so a load no longer refuses 709 written / 707 shown.
  SKU FORECAST: a link to a merged old code opens its new code, which says "Merged from <old code>" (also when the range has no data).
  SEGMENTS: the chain also rebuilds every stored Unilever segmentation run (sku_traits / sku_segment, cohort 2026-02, t12m_new 177 and
     single 131 products); orchestrate_segment drops a product no longer in the cohort, as ABC does. No measured figure moved.
  TESTS: seven test files that pinned pre-merge values follow the merged state (Tier A 177, the partial-count list, the chapter figures'
     guards, the evaluation pin's replan, product_demand_view held to the base tables' real rows, lp_run 10's attestation).
  CHECKS: check.sh --full on the merged LOCAL COPY GREEN, 14 of 14 (3,097 passed, 18 opt-in skips, 0 failed of 3,115; 2026-12-03 00:31;
     0 connections beyond the machine). Not a check of live. Manuscript statements: 148 agree, 117 on record (held), 0 table problems.
     Control grid 211 combinations, 211 PASS (local/grid_recode_2026-12-02/GRID.md; stage 5 now expects the merged-pair redirect).
     Month-load HTTP rehearsal on the merged backup: 11 of 11 steps EXACT (local/recode_merge_2026-12-02/http_rehearsal.log, 16 min).
     Month-load rehearsal on the merged backup: EVERY STEP EXACT, docs/MONTH_LOAD_REHEARSAL.json rewritten (local/recode_merge_2026-12-02/
     rehearsal.log, 22 min, 0 connections beyond the machine).
  HOLM MEMORY (for 2b, measured serially on the 2026-11-25 sweep inputs): one MILP cell (15%, R21, CBC) 23 min, 144 MiB Python + 43 MiB
     cbc.exe; the g1 forecast-candidate family 134 s, 171 MiB. Machine: 64 GB, about 34 GB free with the grid running, 16 logical CPUs.

MERGED RE-CODES R1, PARTIAL COUNTS R2, CATEGORY NAME R3: PHASE 1 (2026-12-02, evening; Yuan's decisions; starting commit 18e0237 =
  team/Main-Front-&-Back = team/kelvin-be; committed locally, NOT pushed; NO live write, NO Render/Vercel/Supabase change; live still
  115 / 330,212, lp_run 10, 0083 not applied). Evidence (git-ignored): local/recode_merge_2026-12-02/ (PHASE1_REPORT.md).
  R1 CODE: analytics/recode_pairs_confirmed.csv (the 38 HIGH pairs) is the ONE source, read by analytics/recode_pairs.py. Migration 0083
     (written, applied only on local scratch copies) adds product_recode (filled only by scripts/recode_pairs_sync.py from the file) and
     makes unilever_sku_demand_fact_real, inventory_fact_real and mart.refresh count an old code's rows under its new code (a month both
     sold = one row, quantities added); mart.refresh_error_decomposition takes the run labels of the pair set in force (p_run_labels).
     Backtest run labels name the pair set (analytics/run_labels.py, ", re-codes merged (38 pairs, 67bf0c23)"). ABC drops a Unilever
     product with no input left from a period; the forecast runner removes this cycle's rows outside Tier A unless a decided plan row
     rests on one (then flags it); review flags skip a flagged row. Pages: "merged from <old code>" on Changes and SKU Forecast; the 63
     MEDIUM pairs stay "possible code change". scripts/apply_recode_merge.py --local DB runs migration, sync, ABC (t12m_new, single, t3m),
     forecast, review flags, both backtests, tier runs, re-plan, marts. tests/test_recode_merge.py: merge, un-merge, MEDIUM stays separate.
  R2: analytics.params.POSSIBLY_PARTIAL_COUNTS = 2024-03, 2024-04, 2025-05 (backend/data_notes already labels all three; test keeps them
     equal). R3: dashboard_pieces names NON CORPORATE PERSONAL CARE CATEGORY (2 products, longer shelf life).
  RESULTS on fresh copies of ssm_check (BEFORE = every pin, 625 figures + 265 checks): R2 alone moves one cited figure (error card
     2024-01..2025-08 MAPE with stock-limited months apart 33.79% -> 34.30%, 348 -> 304 months apart). Merged (final code, ssm_recode_final):
     plan 115 -> 108 rows, 330,212 -> 323,868 pcs, 64 -> 61 ordering, Critical 15 -> 12, Tier A as of 2026-02 189 -> 177, MASE gate 115 / 175
     -> 108 / 167, pooled WAPE 28.87% -> 28.21%, plan target vs rule -12.3% -> -11.8%; equals Part A's data-level merge on every figure
     except the 132-product seasonality cohort (now 131: the single-method ABC is rebuilt too). Undo (file emptied, chain re-run): 0 of
     616 figures and 0 of 265 checks differ from BEFORE. Not run in Phase 1: band coverage, scenarios, bootstrap, the full Holm.
  KNOWN RED UNTIL PHASE 2: check.sh against ssm_check (the unmerged copy: no merged runs, no 0083), tests/test_marts recorded idle stock
     (108 -> 106 products) and stock-limited split, tests/test_published_snapshot, tests/test_demo_rehearsal (load closure edited).

HOW FAR OFF + MODEL COMPARISON (2026-12-03 evening, Kelvin; frontend plus one backend field, not committed; no database read or
  write; plan not read). Each choice settled by Sir Catubag's comments (consultation 2026-11-29; 9 Nov F6). HOW FAR OFF
  (DashboardPieces.jsx HowFarOffCard): "Show: Biggest gap first / Most above / Most short" (DivergingBars gains optional sorts /
  sortLabel; the Changes card and Category Trends keep Rises / Drops), "Pieces against the plan's need / SSM's N-week rule" under the
  bars with both ends and 0 (axisLabel; principle 1), "not in the count · read as 0" in red on the row from the served in_count (F6),
  the gap figure in its bar's colour, the three lines over the bars folded into one ("<plan month> plan · fixed, does not follow the
  range · on the <day> count"; month from lp.cycle_date, no longer typed; principle 2), headline "N of M products" (principle 3);
  product set and count moved into How this is measured. Logic, wording, bar colours and the full list unchanged. LAYOUT, same
  evening (Kelvin: "go ahead with the mockup layout"; "the abc classification before the product name, color coded"): the three
  columns are gone; DivergingBars `stacked` draws the mockup's rows: the ABC class as a filled badge before the name in the app's
  plum ramp (theme/colors.js abcA/abcB/abcC; badges because a plain light-plum C letter is 1.9:1 on white), "on hand N · required
  N" (rule view: "rule N") under the name with the red "· not in the count · read as 0", the gap alone on the right in its bar's
  colour. One word per baseline: axis "Pieces against required on hand (forecast + target)" / "...SSM's 3-week rule (3 weeks of
  forecast demand)"; rule legend "More / Less than SSM's rule asks" (the headline's words). Kept "Below the required on hand", not
  the mockup's "Running low (below target)": Running low means below TARGET stock on the Reference Guide and Reorder (H2). Checks
  after it: oxlint exit 0, npm test 345/345, build ok, figure provenance unchanged. SPACE (same evening, Kelvin's screenshots on
  the March plan, 108 products: "the graphs look too short"): a centred 0 left half the track empty, as pieces above the line far
  exceed pieces short; now zeroAt="data" (0 where the rows put it, one scale for both sides and all three sorts, the Category Trends
  setting), an end label within 8% of 0 is left off, the name column reaches 420px, and the count's flag follows " · " instead of
  nested brackets. oxlint exit 0, npm test 345/345, build ok. Then ("so much white space", "Most short" squeezed into 12% of the
  track by the +207k scale): DivergingBars scaleTo="shown" on this card only: the bars scale to the rows on screen, 0 at the edge
  when all shown rows are on one side, each view's scale labelled; a product's bar can differ in length between sorts. oxlint exit
  0, build ok, npm test 342/345 (the 3 intermittent ForecastErrorSummaryCard tests; 345/345 the run before). Still typed "Mar
  2026 plan": ShelfLifeCard (TiedUpCard now reads lpCycleLabel, see WHAT IS THAT STOCK WORTH below). MODEL COMPARISON, adviser E3 (decided by Kelvin 2026-12-03: the live per-route table on the
  Dashboard Forecast tab; the 1 Sep bake-off stays in Chapter 4, figure g): new backend/model_comparison.py serves the pinned "Per
  route" table of docs/ACCURACY_AS_SERVED.md and its whole-window medians with the date and sales month the document names, never
  recomputed (model_params lacks the sums a pooled WAPE needs and any MA3 MASE); GET /dashboard portfolio_forecast.model_comparison (no
  new route; Del Monte: a reason); DashboardPieces ModelComparison under ModelMix. NB snapshot_published_figures --verify pins that
  section's TEXT only; it does not recompute it from live. Checks, once: oxlint exit 0 (97 warnings, none in changed lines); npm test
  342/345 (the 3 ForecastErrorSummaryCard environment failures); build ok; tests/backend test_model_comparison (new, 4) +
  test_dashboard + test_dashboard_pieces + tests/test_demo_rehearsal 156 passed, 1 failed (Audrey's rounding test, before); no
  month-load closure file changed; figure_provenance red only on scripts/make_demo_sales_file.py:37 (before). check.sh --fast NOT
  RUN: no check copy, and the only backup on disk (full_backup_20261203T111116Z) holds live's loaded March, so the plan check would
  fail on the April plan whatever changed; rerun after the rollback and a fresh backup. BROWSER: How far off seen in Kelvin's
  screenshot (live data, the April plan of the loaded March), every change in place; the model comparison NOT seen. The local
  check was blocked: `scripts.local_pg restore backups/full_backup_20261203T111116Z` FAILS on public.month_upload.content (bytea
  written into the backup as Python b'...' text; that table's first rows came with the 3 Dec upload). Not investigated: it means
  that backup, the fallback for the pending March rollback, does not restore with the local tool as it stands.
  SHADES + ANIMATION (later the same evening, Kelvin: "orange and red … hard to determine"; "add an animation … when switching
  between the toggles"): the amber gap figure #B45309 -> #6B4E00 (ΔE from the red 9.1 -> 17.1, normal vision; dataviz
  validate_palette) and the amber bar #D4A23A -> #E3AA2C (amber-red 23.0 -> 25.7 normal, 17.6 -> 21.1 deuteranopia; in band).
  No dark text amber stays apart from red for protanopia (ΔE 3.0): the bar beside each figure carries the status there.
  DivergingBars `animate` / `animateKey` (opt-in): bars grow from 0 on each sort and on the card's own toggle (How far off:
  plan / rule; Changes: pieces / pesos; Category Trends: sort only, added on Kelvin's go-ahead the same night), "See all"
  slides them to the new scale, off under prefers-reduced-motion. How far off keeps 0 where the data puts it (Kelvin, after
  the centred option was weighed: centring halves every bar and empties one side in Most above / Most short).
  oxlint exit 0, frontend tests 357/357, build OK; not seen in a browser.

WHAT IS THAT STOCK WORTH (2026-12-03 night, Kelvin: mockup vs system, "apply all of them"; frontend plus one backend field, not
  committed; no database read or write; plan not read). Money tied up and Stock with no sale read one way (adviser G1, B2,
  principles 2-3; 2 Oct): headline pesos + pieces + products + period (Stock with no sale's pieces summed from its served list,
  only when the list is complete); one line under it (TiedUpCard: lpCycleLabel plan, "need = forecast + target", the plan count's
  day and "(flagged)"; idle: "N of M never sold in the sales on record", the count's day); one shared table (WorthTable): SKU code
  under the name, idle rows add "never sold" / "last sold <month>"; one method line; method, the A3 "is it bad?" and the count's
  full flag under How this is measured; "See all N products" on both. Backend: plan_gaps.tied_up.items (every valued product,
  most value first; test_dashboard_pieces + 1). CSS StockWorthCards.css: stack below 760px a card (headless Chrome: 4-9 of 12
  names cut at 700-740px, none from 760px). Checks once: test_dashboard_pieces 14 passed; oxlint DashboardPieces 0, no warning on
  the Dashboard.jsx lines changed; build ok; figure_provenance red only on scripts/make_demo_sales_file.py:37 (before);
  headless Chrome on a fixture: tables and folds level side by side, 44-row list opens. Not seen on live data.
  SUMMARY'S LAST SECTION RENAMED (same night, Kelvin): "Where do things stand?" -> "Each section at a glance" (Dashboard.jsx
  #dash-glance; the Summary tab's own hint words), so it no longer repeats the page heading's "Where things stand"; kept last
  (adviser's narrative ends on What to order). The MOCKUP DASHBOARD-V2 canvas still says the old words. oxlint no warning on
  the lines changed, build ok.
  CHANGES CARD ANIMATION (same night, Kelvin: "so it does not animate" on Pesos / Quantity): RangeCards ChangeBars passes
  DivergingBars `animate` only after a sort click (state `sorted`, reset when View by changes); no animateKey. How far off
  and Category Trends unchanged. Headless Chrome: no is-animated class on load or after either View by switch, present
  after "Rises first". oxlint 12 (the committed 12), build ok.
  PIECES/PESOS SWITCH KEEPS THE CARD (same night, Kelvin: "the card to stay on the page and just make the content
  refresh"): the card that vanished was Pieces sold and stock on hand (Summary; Sales & stock tab), whose Pesos view is
  another card (SalesVsStockWidget), so each switch replayed the chart-card-enter fade. DashboardPieces PiecesStockCard
  sets `is-view-switched` on whichever card comes in after the first switch (Charts.jsx SalesVsStockWidget takes
  `className`); StockWorthCards.css `.chart-widget.is-view-switched { animation: none; }`. Headless Chrome: first load
  chart-card-enter, then none at opacity 1 on pesos, pieces, pesos. The Changes card never remounted (measured).
  WHAT TO ORDER, MOCKUP APPLIED (2026-12-04, Kelvin: "apply all of them and do what is best"; each choice from the 29 Nov
  comments): new OrderCards.jsx/.css replace the tab's action card, PolicyComparisonWidget and ReorderRecommendationWidget
  (both still exported from Charts.jsx, now unused; Charts.jsx exports LP_PRIORITY_ROWS / LP_WEIGHTS_SOURCE_NOTE).
  Orders card first (F1): rules with plan counts above the rows (H2); columns Product, Class (served tier, grey when
  carried, period named), On hand ("not counted", never 0), Safety stock, Need (forecast + rop_i, as plan_gaps), Order
  (red "N short" from short_units), Status in labels.js words (utils/planVsRule.js); red "Out of stock (not counted)" chip
  on the name; Check first kept; total last. Plan vs rule card: sign from target_vs_rule_pct, "of what" (products, plan
  month), a verdict sentence (A3), bars by class from NEW policy_comparison.by_class + class_periods (backend/
  plan_vs_rule.py; _policy_rows_query LEFT JOINs the cycle month's exact ABC run, sums unchanged). dashboard.py is outside
  the month-load closure (105 files, recommendations.py and three_week_rule.py inside, untouched). Checks once: pytest
  plan_vs_rule + test_dashboard + test_recommendation_decisions 181 passed, 1 failed (pre-existing, below); node tests
  82/82; oxlint no new warning; build ok; headless screenshot on fixture rows; figure_provenance red only on
  scripts/make_demo_sales_file.py:37 (pre-existing). Side finding: test_abc_class_shares_and_revenue_come_from_the_products_own_revenue
  fails on round(10.005, 2) = 10.0 at dashboard.py revenue_share_pct (lines unchanged in this tree).
  WHAT TO ORDER, SECOND PASS (same day, Kelvin: "make it say out of stock and delete the old widgets"): a product missing
  from the count reads "Out of stock (not counted)" in Status, red, whatever its urgency (adviser 2026-11-17; labels.js
  OUT_OF_STOCK_NOT_COUNTED, 9 Nov); its rule leads the rules line, and the counts there are kpiMath.urgencyParts's
  (out of stock taken out of Could run out / Running low, so they add up to the plan). Deleted from Charts.jsx:
  ReorderRecommendationWidget, PolicyComparisonWidget, StockBar, URGENCY_CLASS and 8 imports they alone used;
  LP_PRIORITY_ROWS / LP_WEIGHTS_SOURCE_NOTE moved to utils/lpPriorities.js (a component file exporting constants broke
  fast refresh). CSS used by no component removed (each class searched in every .jsx/.js first): reorder-mini-* (but
  -review/-review-tip, still used), policy-bar/headline/part/assumption/stat-*, urgency-badge-mini, urgency-critical/
  urgent/planned, reorder-priorit*, reorder-plan-status; Charts.css 3562 -> 2878 lines, Dashboard.css -14,
  cardParts.css -18, deletions only. Tests moved with the code: reorderView.test.js reads OrderCards.jsx for the label
  (was Charts.jsx); the new bars carry chartAnim() (motion.test.js). Checks once: npm test 373/373, oxlint no new
  warning, build ok, headless screenshot on fixture rows.
  PLAN VS RULE BY CLASS ON LIVE (2026-12-04, read-only transaction, the new _policy_rows_query + plan_vs_rule.by_class):
  cycle 2026-03, class run 2026-02: all 108 plan products are Class A (targets 885,786 vs rule 792,629, -11.8%, 59
  above 3 weeks), so by_class is one group; B and C have no plan target. The page Kelvin saw read Render (frontend/.env
  VITE_API_URL), which has no by_class yet, hence "All plan products". The query also ran on ssm_local (0 rows: its
  March rows fail the plan filter; not pursued).
  PLAN VS RULE, TWO SIDES (2026-12-04, Kelvin: "build option 2 with both"; not committed, not deployed; database read only):
  policy_comparison.by_rule (backend/plan_vs_rule.by_rule; _policy_rows_query now also selects pd.sku_code AS sku_id,
  pd.product_name) splits the same rows by the headline's own test, target above 3 weeks of the product's forecast or
  not, each side with its products (furthest from the rule first) and safety stock's share of its target. The card
  (OrderCards.PlanVsRuleCard) draws the two sides, a "See the N products" list per side (ProductListModal; a code opens
  /reorder only with lp.view), a verdict that names the swing only when the above side's share is the larger, and a
  line saying the plan covers Class A only. Live, read-only transaction, cycle 2026-03, class run 2026-02: above 59
  products, targets 599,670 vs rule 481,950 (-24.4%), safety stock 57.1% of target; at or below 49, 286,116 vs 310,679
  (+7.9%), 42.1%; sides add to 885,786. Plan untouched (108 rows read). Render shows it only after a push and redeploy.

COMPARE OPTIONS RENAMED (2026-12-03; Kelvin's screenshot; frontend wording only, not committed; no database read or write; plan not
  read). periodFilter.COMPARE_OPTIONS now reads Month-over-month and year-over-year / Year-over-year / Prior period (same duration) /
  No comparison; the values links carry (?compare=both|year|previous|none) and what each compares are unchanged (periodFilter.test.js
  pins both). Follow-on text: the Dashboard year-ago cell names the option by value, the range panel footer, the context strip
  ("compared year-over-year"), three DashboardLayout comments. Left alone: Charts.jsx (uncommitted edits by another writer that day)
  still says "Compared with previous period" and keeps its own whole-range comparison, so under Prior period on a range past the
  latest sales the chart and the sales total compare different months (open, see the session report).

MOCKUP DASHBOARD-V2 (2026-12-03, Kelvin; canvas artifact only, sample figures; no repo code, database or plan touched). The board's
  chips are now real tabs grouped as DashboardSteps.jsx:13-17: Summary = tiles, pieces chart (full 12-month moving rule line, adviser
  A2a), How far off, How fast (12-month weeks of cover + turnover + days to sell out, A2b/A6/A7), Money tied up + Stock with no sale,
  Could the extra stock spoil?, Where do things stand?; Sales & stock = sales vs stock value (pesos, A4) + a drawn heatmap. Tiles are
  on Summary only (the app also repeats them on Sales & stock and Top products: "Tab repetition", DASHBOARD_FIXES_2026-12-02.md).
  The running-graph idea (2 of 12 months) was dropped from the board for A2a; real Charts.jsx edits of that idea were reverted
  (build ok, not committed). Later that day: the pieces card's text cut to one short line beside the headline percentage, the
  three "close / above / below the line" boxes removed, "aim: stock near this line" kept in the rule's legend entry (A3).
DASHBOARD KPI TILES, part 1 (2026-12-03, Kelvin; frontend only, not committed; values still from GET /dashboard). KpiTile gains
  `compact` (Dashboard only): the face keeps value, second line, pills and a link; context and verdict move to the label's "i".
  Other pages keep context and verdict on the face (the earlier same-day trim had moved Reorder's verdict, its H2 status rule,
  into the tooltip; restored). To order's "See each product" is now a real link to /reorder with an arrow (LP view + a plan
  only), no longer an unclickable pill. Pill colours: green/amber = direction only (changeVerdict.changeTone, no dead band),
  red = could run out > 0 / not in count > 0. Part 1b, same day ("follow the mockup's colours, bigger text"): stock pills now
  take a direction from the served pieces_series rule at the headline count (above SSM's 3-week rule: down is better; below:
  up; no rule or exactly on it: grey), as the served better_note says; backend still serves better: None. More than needed is
  blue (border #BFD3EA, value #1E4E8C) when its served pieces > 0. Compact tiles: second line 15px/600, pills 13px, the pills
  side by side and wrapping to stacked on a narrow card (other pages keep them stacked). The flagged-count banner
  (kpis.soh_count_note, Yuan 2026-10-04) moved from a strip over the page to the stock card's "i", same served words. Part 2,
  same day: "Pieces sold and stock on hand, by month" (DashboardPieces.jsx) follows the mockup: one short line beside the figure
  ("more stock than SSM's N-week rule needs (month)", "count flagged" when D1 applies), the last-unflagged-month line kept but
  short (D1), the three read-the-line boxes removed (their words now under "How this is measured"), A3 in the rule's legend entry
  ("aim: stock near this line"), the products line moved into "How this is measured". Section location note unchanged (backend).
  Every Dashboard card's sentence beside its figure (card-lede-text) is now 16px/500, darker; other pages unchanged. The pieces
  chart keeps its bars (sold, a year earlier: left out when the range has none) and lines (stock, the rule) on Category Trends'
  axes: "Pieces" and "Month" axis titles, month over year ticks, round pieces steps (a same-day line-only version was undone).
  Dashboard spacing tightened (Dashboard.css): headings about 16px over their cards, notes close under them; sections keep 28px.
  Sales & stock's Sales vs Inventory Value chart (Charts.jsx): one shared ₱ axis as before (a same-day two-lane, two-scale
  version was undone: the marks no longer matched one Y axis); the inventory lines now carry a white outline where they
  cross the bars ("both" view only). Line markers on both charts: the selected / stock line a white dot on every month, the
  comparison / rule line a solid dot on every month; the legend keys draw the same markers. The Pesos view of that card (the
  Sales vs Inventory Value chart) now wears the pieces view's style: "View by" in its own header (no bar above the card), title
  "Sales and inventory value, by month (₱)" (the price bases stay in the note under the headline and "How this is measured"),
  month-over-year ticks and a "Month" axis title (the year band under the axis is gone), 22px bars with 4px corners, the same
  grid line, a 300px plot (was stretched over a 560px body, Dashboard only), headline "₱X sold in <month> · stock worth ₱Y"
  (D1 unchanged, same served figures), the VAT / partial-count note under the legend. Same day (Kelvin: "go ahead"): the Pesos
  view's "Weeks of cover" button is off the switch (Charts.jsx metricViews; its code kept, as the Sales/Inventory/Purchases/
  Returns views' already was), so the Pesos view is sales value and stock value only. Why: adviser 2026-11-29 A2/A4/A7 (one
  unit per chart; weeks only as a separate turnover story with its formula = "How fast is stock moving?", pieces), and in
  pesos it divided stock at last purchase price by sales at selling price, a pesos headline sat over a weeks axis, and a
  partial-count month was not marked. Del Monte and All principals now show no weeks of cover on the Dashboard (no pieces
  for Del Monte, so no "How fast" card); "How this is measured" says so. Checks that evening (frontend only, no database):
  `npm test` 343 of 343 pass, build passes, figure_provenance RED on its one known line (scripts/make_demo_sales_file.py:37)
  after two bare "29 Nov" comment dates in Kelvin's ClassShareCard.jsx / RangeCards.jsx were written 2026-11-29. Kelvin chose
  (same evening) to present the pieces chart over the last 12 months (option C, over a calendar year that fills in): the range
  picker's existing "Last 12 months" quick filter, address ?range=last12. Later that evening Kelvin made it the DEFAULT
  range: DashboardLayout.jsx DEFAULT_RANGE_KEY = 'last12' (the calendar-year anchor kept as CALENDAR_YEAR_KEY for
  ?range=calendarYear links), following the page principal's latest month; "Back to default", "Go to the latest data" and
  the synthetic-off fallback use it; the range picker's default text and its "Back to default" check follow. Every page on
  the shared range opens on it. The Sales & stock tab's chart now sits in the same PiecesStockCard as Summary's, opening
  on pesos (initialView), so it has the View by too (it never had one; its header held only the Weeks of cover switch).
  Loading (Kelvin: "within the card, so the page does not go blank", then "not make the card frame disappear, just add
  a loading indicator on the center of the card"): the real cards and tiles now STAY on screen while a tab's requests
  settle (the one-build gate, up to 2.5 s) and while a new range loads; each carries a light veil with a spinner at its
  centre (Dashboard.jsx cardsLoading -> `is-loading` on .dashboard-body; Dashboard.css "Loading inside each card":
  ::after on .chart-widget/.kpi-tile, fades in after 120 ms, z-index 3 under the sticky toolbar, a still ring under
  reduced motion; the page-wide 0.75 dim is dropped while it shows). The gate no longer swaps the cards for a
  placeholder, and the entrance build replays on a tab change only (useEntranceReplay(tab); replaying on data would
  fade every card out and in). Only the FIRST load, with nothing to show, keeps TabSkeleton: a skeleton per card with
  its own title, a lede line and its chart's silhouette (TAB_SKELETON: Summary 3, Sales & stock 2, Top products 2 side
  by side, Forecast 1) and the same centred spinner (22 px, 16 px on tiles, on a white disc; no veil over a skeleton).
  Kelvin, same evening ("a skeleton for the cards as well so it's not just a white box"): "Changes in the top sellers"
  keeps its place as a skeleton while its request is out (the pair no longer opens single, then splits), and the
  heatmap shows a 3 x 12 grid skeleton instead of "Loading every month on record…" (SalesHeatmap.jsx; the text stays for
  screen readers). Then option B (Kelvin, same evening, "for
  now, check the results"; no card-only Months toggle): the pieces chart shades months after the principal's latest month
  with data (the layout's coverage, the month the Pesos view uses) "NOT YET LOADED · SALES ARE LOADED MONTHLY", draws only
  the year-earlier bar there (no sold, stock or rule), leaves the above/below strip blank for them (was "n/s") and adds a
  "Not yet loaded" legend key. The Pesos view's same shade now reads "NOT YET LOADED" (was "NOT YET HAPPENED", untrue for
  months already past). Kelvin's screenshot (same evening, live data through the local frontend) shows the served coverage
  counts the generated March as the latest month: "Last 12 months" = Apr 2025 – Mar 2026 and the pieces headline reads
  "+44% ... (Mar 2026)", i.e. it rests on the generated March (only the page banner says so). Cleared by the rollback
  Kelvin ran later that evening (top of this file): real sales end 2026-02 again, so "Last 12 months" is Mar 2025 – Feb 2026.
  Live also holds a Unilever stock count for 2026-03 in mart.inventory_mart_real (781 products, 1,685,621 pcs; read-only
  query 2026-12-03), and every month 2025-01..2026-03 has one; it was still there after the rollback, so it did not come
  with the generated load. It is why "How fast is stock moving?" ran its axis to Mar with no point there (HowFastCard drew
  through the last month with stock OR sales; it now stops at the last month with a value).
  HOW FAST IS STOCK MOVING? rebuilt the same evening (Kelvin: "go with your recommendation, build all the rows AND with
  the suggestions and comments of sir catubag"; the 13-row system-vs-mockup comparison of that evening): the mockup's
  layout, the system's served figures. One-line lede (figure, month, rule, turnover); a verdict that says good or bad
  (A3: "Above the rule by N weeks" = money tied up unless bought ahead on purpose, "Below" = may run out, "On the
  rule"), said conditionally when the headline count is flagged, the flag behind a "Count flagged" chip (InfoTip); the
  month before and the same month a year earlier, each "better: closer to the rule" or "worse: further from the rule"
  (A5; the year-earlier month read from the "Compare with" request's own pieces_series, prop `earlier`; without it
  the row says where to find it); "Last unflagged month" when the headline is flagged. Chart: plain line (shading
  removed: speed, not amount), axis named with its window and stopped at the last month with a value, two-line month
  ticks, a marker on every month whose SHAPE says the reading (triangle up above, ring on, triangle down below; grey
  when flagged), legend naming only the readings drawn plus "aim: stock near this line", the rule label on the side
  away from the last marker. Turnover box titled "Turnover · days to sell out", times and days on two lines (A6).
  Every status reads the value as shown to one decimal (frontend/src/utils/coverVerdict.js), so a month shown 3.0 is
  "on" a 3-week rule (the old red ring tested the unrounded 2.9x: Jan 2026). How measured now states the netting (whole
  principal's totals; the per-product cards do not net). Tests: utils/coverVerdict.test.js (5) and
  components/HowFastCard.test.js (7, an SSR render on fixture figures); frontend 357/357, build ok, lint clean. Kelvin's
  screenshot later that evening (2025 range, live) shows it served, with his session's labelled bands for the two sides
  of the rule in place of the per-month triangles. Then two columns (Kelvin: "hiwalay mo na yung view nung graph (left)
  tapos yung weeks of cover and turnover sakop niya na yung space sa right"): figure, verdict, comparisons, chart and
  legend on the left (.fast-main); the two formula boxes fill the right top to bottom, sharing its height
  (.fast-formulas); they drop under the graph when the card is narrower than both minimums (520 px + 300 px).
  PIECES HEADLINE IN PIECES (same evening, Kelvin: "the toggle is by quantity why is it in percentage"): the "Pieces sold
  and stock on hand" lede led with a percentage, (stock − rule) ÷ rule, under a View by set to Quantity. It now leads
  with the gap in pieces, then the two pieces it is the difference of, then the percentage: "+N pcs more stock than SSM's
  3-week rule needs (month): X on hand against Y · +Z%" (adviser A1 and principle 3); the last-unflagged-month line the
  same way. Same served stock and rule; the gap is the netted total (stock − rule), the strip under the chart stays
  product by product.
  EACH SECTION AT A GLANCE trimmed (same evening, Kelvin: "go with your recommendation", after comparing an earlier
  version's screenshot with the current cards): the current figures kept (Sales & stock in pieces with better / worse
  against the month before and a year earlier, adviser A1/A5; What to order with its first three products, F1; the
  earlier version's Sales & stock card set ₱ sales at selling price beside ₱ stock at purchase price) at the earlier
  look: no kind label over each card's title, the Sales & stock bars and the Forecast mini line removed, the Forecast
  note (it repeated "N products") removed, What to order's note folded into its sentence ("…, most urgent first"); the
  class share bar, the joined/left note and the order list stay. The line "Each card is one section's headline, from the
  figures that section shows. Click a card to open it." is on the page under the question (was behind the "i").
  MiniBars / MiniForecast stay exported from DashboardHighlights.jsx, unused.
  SECOND ROWS (same evening, Kelvin: "go with your recommendation"; the trim left Sales & stock and Forecast with a
  blank band, stretched to the height of the card beside them): every card is now a figure, one line and one row of
  detail. Sales & stock: its two comparisons as labels with their size, arrow and better / worse (A5, principle 3;
  a change that cannot be judged is left out), then "STOCK N pcs in the <month> count · ±N pcs more / less than SSM's
  3-week rule needs" (A3; the Stock tile's count and the Stock vs rule card's rule, the same marts.stock_pieces_at
  figure; no rule that month = the count alone). Forecast: "forecast across N products for <month> (likely low –
  high), largest first" and the first three rows of portfolio_forecast.by_product in pieces (D1, I1). New parts
  MiniChanges / MiniStockLine / MiniForecastList; tests frontend/src/components/DashboardHighlights.test.js (5).
  FORECAST CARD vs MOCKUP (2026-12-03, compared for Kelvin, nothing built yet): forecast vs actual over the tested months and a
  forecast-minus-actual strip need a backend field, asked of Yuan: the stored past forecasts summed over the card's own products
  (status ok, MASE < 1, Mar 2026), month by month. forecast_accuracy.by_month covers every product scored that month, a
  different set. Read-only on live 2026-12-03, default backtest run 26: 86-107 of the 108 card products scored per month
  Mar 2025-Feb 2026, their actual 92.5%-99.9% of the card's line (2026-12-03). DECIDED (Yuan, 2026-12-03): option A only
  (run 26 as it is, coverage labelled); Yuan's own session builds the backend field AND the chart in that night's final push,
  with a "Show the other models" switch on SKU Forecast: NOT built here; check both on the live site once up and send design
  changes. Pushing to Main-Front-&-Back or kelvin-be is closed until Yuan says it is open (Yuan, 2026-12-03).
  MERGE PROCEDURE (Yuan, 2026-12-03, answering Kelvin's overlap note): Yuan's "tested" is its own key in portfolio_forecast,
  the chart stays in the chart body, header / evidence boxes / props untouched but one new prop; Yuan's session lists every
  file it changed in the five overlapping files. When Yuan says pushing is open: pull Main-Front-&-Back, merge Kelvin's work on
  top, run check.sh --fast from PowerShell on C:, check the Forecast tab, push to Kelvin's own branch, tell Yuan; Yuan merges
  into Main-Front-&-Back after a check (model_comparison needs a Render deploy). Yuan's rule for model_comparison: read-only
  from stored data, no new model runs, cannot change the plan or any paper number. Checked 2026-12-03: backend/model_comparison.py
  only reads docs/ACCURACY_AS_SERVED.md (no database query, no write, no model run); a missing or changed file answers
  unavailable with the reason. Team branches at 5f42b39 (read with git ls-remote 2026-12-03), 11 commits past f2b6fed;
  14 files changed on both sides.
  FORECAST CARD, BUILT LOCALLY (2026-12-03, Kelvin: "go with your recommendation", items 1, 2, 5, 6; uncommitted on
  kelvin/dashboard-tabs, and the same component Yuan's chart changes, so expect to merge by hand): title "Forecast for <Month
  YYYY>, in pieces" with the "N products · <plan>" chip (A4, D1; "pieces" at the far right and "SKUs" gone; the headline no
  longer repeats the month); a "By product" button in the header opening the per-product table under the headline
  (ForecastByProductTable; the button under the details is gone; D1, I1); "What moves <Month>'s forecast" named by month, the
  models' level with its change from the latest month's sales, and a line splitting the change into level / calendar / rules
  (D2; forecast_breakdown.movement adds up); a Test error box "Missed X% of pieces sold · 3-month average alone Y% · N
  products" from model_comparison.all, the median MASE moved into Passed the check, the comparison block's opening sentence
  removed (E3). Tests frontend/src/components/ForecastDetails.test.js (5).
  MERGED LOCALLY (2026-12-04, Kelvin: "go ahead and local commit and the merge for now"; NOT pushed, pushing still closed):
  the day's work committed as cd7da74 (backup branch kelvin/dashboard-tabs-pre-merge), then origin/Main-Front-&-Back
  5f42b39 merged into kelvin/dashboard-tabs with git merge. 7 files conflicted, resolved by hand: this branch's designs
  kept (the order tab's PlanOrdersCard instead of the old Suggested orders widget and ActionCard; the summary cards'
  change labels, stock line and forecast list; the Forecast card's title, "products", Test error box), with the team's
  fixes carried in (localeOrDash, straight lines, the counted-month sales column on Sales vs stock, name wrapping, no
  pill or verdict on a generated month (D-P3), "assumptions the team set, not confirmed by SSM" moved into OrderCards.jsx,
  MASE spelled out in Passed the check). NOT carried: 17057de's pieces-per-urgency rows (reorder_preview.order_by_urgency,
  still served) had no place on PlanOrdersCard; the counted-month column says "SALES NOT LOADED", not the team's "NO SALES
  YET" (this branch's "loaded, not happened" wording). Checks once: frontend tests 384/384, build ok, oxlint no new
  warning (27 unique, as on both sides before); backend 225 passed, 1 failed (test_dashboard
  test_abc_class_shares_and_revenue_come_from_the_products_own_revenue, 10.0 vs 10.005 ± 0.005: test and code line
  identical on both sides and the base, so not from the merge; not investigated). check.sh --fast NOT run (the local
  check copy was not running).
  MARKERS REPLACED (2026-12-03 night, Kelvin, from another session: "replace the triangles with the labelled bands"): the
  triangles read as "went up / down", while above the rule is the side A3 calls not optimized. Now two shaded bands,
  labelled on the chart and in the legend, both always: "More than SSM's rule asks: money tied up" (rule to axis top) and
  "Less than SSM's rule asks: could run out" (0 to the rule), the words of How far off; the line's dots as on Category
  Trends (sayingDots: last month, a month standing alone, grey on a flagged count); the axis top worked out once
  (axisTop) for the axis and the upper band. HowFastCard.test.js's legend test rewritten to the bands. Checks once:
  HowFastCard.test.js 7/7, oxlint 0, build ok; headless Chrome on a fixture: both bands and the line drawn. NB the
  frontend SSR tests fail with a null useContext when node is started from a lowercase "c:\" path (two Reacts:
  C:\ vs c:\); from "C:\" they pass.
  The pieces tooltip is now 320px wide with one figure per row ("Above the rule, product by product" and "Below the rule,
  product by product" on two rows) and the weeks-of-cover, flagged-count and partial-count sentences wrapping underneath
  (it had stretched to the flagged-count text and pulled "above · below" apart). NOT
  followed: the mockup's "+N vs Jan" pill on More than needed (no previous-plan figure is served; needs a backend figure and a
  definition, since the plan is fixed for one month).

D6-D8, DATA MANAGEMENT TIMER, RE-CODE IMPACT (2026-12-02, afternoon; Kelvin's run-through; starting commit 86ac3e1; no live write, no
  Render/Vercel/Supabase change; plan 115 / 330,212 unchanged on the local copy ssm_check). Record for Audrey: docs/DASHBOARD_FIXES_2026-12-02.md
  "Second run". Evidence (git-ignored): local/recode_impact_2026-12-02/, local/timer_2026-12-02/, local/partc_2026-12-02/,
  local/grid_d6d8_2026-12-02/, local/check_d6d8_2026-12-02/.
  D6: Changes in the top sellers compares at most 12 months: a longer range uses its last 12 months against the same 12 a year earlier
     (backend/routers/dashboard_range.py MAX_COMPARE_MONTHS; response start_period / requested_start_period / capped_to_12_months).
  D7: a product side with no sales row is 0 pieces only if every month of that side was collected (marts.PRINCIPAL_MONTHS_SQL, read only),
     else no pieces and "no data"; SKU Forecast's same-month-last-year follows the same rule (frontend/src/utils/collectedMonths.js).
  D8: BEVERAGES / BEVERAGE are food in the spoilage groups (backend/dashboard_pieces.FOOD_CATEGORIES).
  TIMER: backend/batch_timing.typical (median of this deployment's newest 20 completed loads), GET /batch/runs `typical`, every job answer
     carries server_now; MonthlyBatchPanel RunClock in the Run progress panel; StageTiming "Usually" column. None of these files is in the
     month-load closure (checked against scripts/demo_rehearsal.FILES, 102 files), so docs/MONTH_LOAD_REHEARSAL.json stays valid.
     Local run on a throwaway copy through the API (local/timer_2026-12-02/run2.log): load A with no completed run showed elapsed only,
     load B "Usually about 2 min (based on 1 past run)", both ticking, the same after a reload and for a second viewer; each load 100 s.
  RE-CODE IMPACT (Part A, measure only, scratch ssm_recode_impact, left in place, 397 MB): merging the 38 HIGH pairs moves the plan to
     108 / 323,868 / 61 ordering, MASE < 1 115 to 108 of 167, Tier A 189 to 177, pooled WAPE 28.87% to 28.21%; plan vs rule keeps its
     sign (target -12.3% to -11.8%); Holm rerun for 57 of 127 alternatives (none wins; 2e's nominal win gone), the other 70 not rerun.
     local/recode_impact_2026-12-02/BEFORE_AFTER.md. Nothing switched; no pair confirmed.
  CHECKS: control grid 211 combinations, 0 FAIL (was 6: the overlapping-windows item, now D6; its check rewritten to D6's rule and a D8
     check added; the D6 check ran on 51 combinations). check.sh --full on the LOCAL COPY ssm_check: 13 of 14, the one failure the pytest
     totals (+9 new tests: collected 3,091 to 3,100); re-pinned with chapter_figures --write --junit from a fenced local-copy run (3,082
     passed, 18 opt-in skips, 0 failed; --verify-junit OK); no data figure changed. Pinned figures, the six metrics, manuscript statements
     (193 agree, 72 on record), frontend 337/337 and the build pass; 0 connections beyond the machine. Not a check of live.
  SIDE FINDINGS (not investigated): a first local HTTP load (run while Part A loaded the same Postgres server) finished every stage and
     wrote the attested plan, then its demo_session process sat blocked 25+ min with no output and no CPU (idle READ ONLY transaction)
     and was killed; the two loads after it on the same copy finished normally. Unilever's NON CORPORATE PERSONAL CARE CATEGORY (2 products)
     does not match D4's "NON CORPORATE PERSONAL CARE", so it reads "unknown". compute_review_flags refuses a re-run after Tier A shrinks
     (Part A, scratch only). (Known since 2026-11-19, seen again: the card render tests fail from a lower-case c:\ path.)

DASHBOARD FIXES, YUAN'S DECISIONS D1-D5 (2026-12-02, Kelvin's run-through; no live write, no Render/Vercel/Supabase change; plan 115 /
  330,212 unchanged on the local copy ssm_check). Record for Audrey: docs/DASHBOARD_FIXES_2026-12-02.md; the audit before it and the
  evidence (control grid before/after, screenshots at 1366/1536/1920, recomputation) are in local/dashboard_audit_2026-12-02/ and
  local/dashboard_fix_2026-12-02/ (git-ignored).
  D1: every Dashboard headline reads the range's last month, capped at the latest sales month (GET /dashboard current_period); the stock
     headline is that month's OWN count, flagged or not, with one line for the last unflagged month (the "never the headline" rule is
     gone from backend/data_notes.py and the page). Last 6/12/24 and the calendar year now give the same Feb 2026 headline.
  D2: SSM's 3-week rule has two definitions, one function each: backend/three_week_rule.py (mirrored in frontend/src/utils/
     threeWeekRule.js): (a) a past month, 3 x that month's pieces / (days / 7); (b) the plan, 3 x forecast / (365.25 / 12 / 7). Every
     route and view calls them (search: local/dashboard_fix_2026-12-02/rule_search.txt; the LP's own constraint in lp.py is untouched).
     A month with no sales has no rule ("no sales recorded"). kpis.weeks_of_cover now uses (a) on the count month (was the 12-month
     average / 4.348); marts.stock_detail returns stock only, the rule moved to dashboard_range.stock_detail_for.
  D3: plan cards read and are priced at the plan's own count (2 Mar 2026) and say "Mar 2026 plan · fixed"; What to order's cell is the
     same "Could run out" (15 of 115) as Summary.
  D4: spoilage groups food / longer shelf life / unknown as decided; sorted by value at risk.
  D5: 101 re-code candidates (38 HIGH, 63 MEDIUM) in docs/RECODE_CANDIDATES.md and backend/recode_candidates.py, all "unconfirmed";
     flagged on the Changes card (left out of its headline) and on SKU Forecast. Reported, not changed: 8 stopped codes are in the
     March plan, and re-codes are scored as forecast misses (mainly "all scored"); changing that would move a manuscript figure.
  MONTH LOAD: data_notes.py, marts.py and demo_data.py are in the load's closure (three_week_rule.py joined it), so the load was
     re-rehearsed on backup full_backup_20261117T083516Z: EVERY STEP EXACT, docs/MONTH_LOAD_REHEARSAL.json rewritten.
  CHECKS: check.sh --full on the local copy: 13 of 14 then the pytest totals re-pinned (+8 new tests: collected 3,083 to 3,091 and the
     three figures derived from it, chapter_figures --write --junit); nothing else re-pinned. Control grid 211 combinations: 6 FAIL, all
     "Changes in the top sellers compares overlapping windows for ranges over 12 months" (a decision for Yuan, not changed).

MERGE OF THE DASHBOARD-TABS WORK INTO KELVIN-BE (2026-12-01, about 00:45 Manila; Yuan's option 1; no live write; plan 115 / 330,212 on ssm_check).
  team/Main-Front-&-Back moved to a84ae68 while 0082 was being applied (e1319f9, tamagaur: dashboard tabs, backend/dashboard_pieces.py,
     abc_pieces.py, forecast_breakdown.py and changes to the dashboard, dashboard_range, pareto, abc and sku routers; a84ae68 merges 833ed1b into it).
     Merged into kelvin-be with git merge (bc08571), no conflicts; STATE.md keeps both sides. None of its files is in the month-load closure and
     docs/MONTH_LOAD_REHEARSAL.json is the same blob on both, so the attestation stays valid.
  ROUTES: no route added (routes_total 100, 90 need sign-in, 10 public, 75 a named permission: chapter_figures --verify OK on the merge).
  FIXES THE MERGE NEEDED: figure provenance flagged DashboardPieces.jsx's 0.82 inside a calc() string; now HIST_BAR_MAX_SHARE / HIST_BASELINE_PX
     beside the other constants (the CSS max-height and padding-bottom; output unchanged). The pytest totals moved by e1319f9's 19 tests (18
     functions, one run for two scopes): tests_collected_with_real_data 3,064 to 3,083 and the three figures derived from it, re-pinned with
     chapter_figures --write --junit from a local-copy run (42 + 3,023 passed, 18 opt-in skips); no other pin changed.

MERGE INTO MAIN-FRONT-&-BACK (2026-11-30, late night; Yuan's brief, which authorised committing to Main-Front-&-Back for this merge only; no
  live write, 0082 still NOT applied, no Render/Vercel/Supabase change; plan 115 / 330,212 on the local copy ssm_check, unchanged).
  DIVERGENCE: merge base bb2c3f4. team/Main-Front-&-Back had 1 commit kelvin-be lacked (29e9fa1, Audrey, 2026-11-30 02:35 +0800: chart zones
     below the areas, ZONE_Z_INDEX, the 2026-11-29 consultation note, entry "Chart zones" below); kelvin-be had 16 (Kelvin, 2026-11-25 to 11-30).
     Files changed on both sides: STATE.md and frontend/src/components/Charts.jsx, in different places.
  MERGE: kelvin-be merged into Main-Front-&-Back with git merge (60b840a), no conflicts. The result differs from kelvin-be only in 29e9fa1's six
     files (STATE.md and five frontend files); backend/, analytics/ and scripts/ are identical to kelvin-be and none of the six is among the 101
     files of scripts/demo_rehearsal.FILES, so docs/MONTH_LOAD_REHEARSAL.json stays valid and the HTTP rehearsal was not re-run.
  /BATCH: all 14 paths (the 11 of that morning plus files list, file removal and runs) answer 401 without a token when the app is imported with a
     non-local database URL and no MONTHLY_BATCH_ENABLED (mode() = live, practice gate off): mounted always, so b9e2be4's local-only mount is not back.
  ONE TEST FIX: tests/test_stage_clock.py compared Span's "s", rounded to the millisecond, with the unrounded start/end window and failed 4 runs in 8
     (pre-existing on kelvin-be); its margin is now half a millisecond (15 of 15 pass). analytics/stage_clock.py unchanged.
  CHECKS: frontend build passes; check.sh --full on the local copy, first run: 3003 passed, 18 opt-in skips, 1 failed (that test), so RED; re-run
     after the fix GREEN, 14 of 14 checks, 548 s, 0 connections beyond the machine (local/check_runs/20261130T235024). Not a check of live.

DISK HYGIENE (2026-11-30, night; rules for every session, so files stop piling up; the measurement and what was archived: docs/archive/INDEX.md).
  WHERE THINGS GO: database backups in backups/ (git-ignored), kept by docs/DATA_GOVERNANCE.md section 5 (Kelvin, 2026-11-30): the 3 most
     recent database backups, plus the latest database backup of each of the last 6 calendar months, plus every folder an applied migration
     cites as a rollback point (0014, 0016, 0064, 0077); delete the rest after a new backup verifies. Also kept, outside that rule: the backup
     scripts/optin_run.py restores for check.sh --optin (full_backup_20261102T170343Z), the 2 backups STATE.md and the Chapter 4 scripts
     cite (full_backup_20261113T075729Z, full_backup_20261111T142748Z), full_backup_20261130T163346Z (taken 2026-12-01 00:33 Manila after 0082: the
     pre-load backup of the live March load, Kelvin, 2026-12-01), and items that are not database backups (patches, exports, loose
     files: section 5 LEAVE). Profiler dumps, table
     snapshots, page screenshots, rehearsal and script outputs in local/<topic>_<YYYY-MM-DD>/ (git-ignored), never the repo root; once a result
     is written into STATE.md or a docs/ record, delete the bulk (table snapshots, browser profiles) in the same session. VM images, their
     downloads and their tools outside the repository, in C:\Users\kyuan\vm\ (tests/forecasting/test_router.py scans every .py file under the
     repo, and one folder is one deletion); only their results go under local/. Local scratch databases: drop a rehearsal copy (DROP DATABASE on
     127.0.0.1:55432, never by deleting files) once its record is written; ssm_check stays (check.sh reads it).
  REBUILDING THE TOOLS: the venv is NOT reproduced by requirements.txt (2026-11-30: unpinned dependencies drifted, e.g. python-dateutil 2.9.0
     to 4.0.0, and the old venv held cryptography 50.0.1 against the 46.0.3 pin plus 15 packages the file does not list); the exact 83-package
     list of this machine is local/disk_hygiene_2026-11-30/freeze_before.txt, rebuilt with `py -3.13 -m venv .venv` then
     `.venv\Scripts\python -m pip install -r local/disk_hygiene_2026-11-30/freeze_before.txt` (that list alone; it holds every package, and
     in one call with requirements.txt the two cryptography versions conflict).
     The frontend: `cd frontend && npm ci` (the lockfile; the old node_modules held 11 top-level packages newer than the lockfile).
  DONE 2026-11-30: group A (venv, node_modules, dist, caches, 917 MB) deleted and rebuilt, check.sh --fast GREEN on the local copy (9 of 9,
     109 s, 0 egress attempts); git gc 71,570 to 62,561 KB. Groups C and D listed in docs/archive/INDEX.md.
  DELETED 2026-11-30 (Kelvin approved): the 31 table snapshots (mem/snaps, 2,743 MB), the Chrome profile of the screenshots (149 MB), 9
     local databases (ssm_rehearsal, ssm_http_rehearsal, ssm_spike, ssm_gate, ssm_grain, ssm_bundle, ssm_ui, ssm_deconly, ssm_gateonly, by
     DROP DATABASE; local/pg_throwaway 4,886 to 1,935 MB; the two rehearsals re-create their copy on their next run), 65 backups outside
     section 5 (816.5 MB; 45 items left in backups/), and outside the project infra_capacity_2026-11-29_copies (1,810 MB), ms-playwright
     (1,296 MB) and the 9 old checkouts (8 worktrees by `git worktree remove`, their branches kept, and dsd-clean-clone; each was clean, with
     its HEAD on a team or newrepo branch). Records of all of them: docs/archive/. KEPT until after the live load of 2026-12-01: the VM disk and
     tools (local/infra_capacity_2026-11-29/vm), the npm and pip caches. Kept: ssm_check, ssm_challenger, ssm_local, ssm_practice, local/walk,
     local/worktree_ignored.

TWO BUTTONS, STAGE TIMING, LOCAL CHECKS (2026-11-30, evening; Kelvin's run-through brief; no live write, no Render/Vercel/Supabase change; plan
  115 / 330,212 unchanged; migration 0082 written and tested locally, NOT applied on live).
  RECON (live mode before this): one file per month (Unilever sales per product; the stock count must already be in the database, returns and the
     sales register are not read); POST /batch/files replaced the month's one file; it waited on the API server's disk (local/monthly_batch/uploads,
     emptied by every Render restart); a validation file on disk was required; POST /batch/run -> demo_session load -> run_month. Timing: job start
     and end only, in memory.
  TWO BUTTONS (backend/routers/monthly_batch.py live mode, frontend MonthFiles.jsx): Upload files = one request per file, any time, any number;
     each file checked by scripts/month_inputs check (demo_session.check_file plus its product list) and kept beside the others; same name
     replaces; a product already in another file of the month is refused (409 batch_file_overlaps); Remove per file (DELETE /batch/files/{id});
     GET /batch/files lists them. Run analytics loads one file as it is, several combined (scripts/month_inputs combine: product-code order,
     refused on a repeated product or two months). Check the Files Again re-checks every file. Required files: one (sales per product).
  GATES (backend/month_calendar.py, clock injected as monthly_batch.CLOCK): Run analytics refused (checklist + 409 batch_month_not_ready) while a
     required file is missing (named) or the month is open in Asia/Manila (with the date it becomes available); uploading while open is allowed with
     a note. Reminder from 10 days before the month's last day until every file is uploaded. tests/backend/test_month_calendar.py (12).
  STAGE TIMING (analytics/stage_clock.py, markers printed only when SSM_STAGE_CLOCK=1, which the API sets for its jobs; backend/batch_timing.py
     builds the table): validation (API checks + the load's file check), rollback point, orders accepted, sales rows, ABC (+ its write), forecast
     (+ XGBoost time inside its calls, forecast write, summary refresh), LP (+ safety stock inputs, solve and rounding, plan write, summary refresh),
     final summary refresh, review, total; database writes and summary tables summed. On GET /batch/job while running, kept per run (GET /batch/runs),
     shown under step 3 with earlier loads for comparison. Screenshots of the page on a local API and copy: local/page_shot_20261130/ (git-ignored).
  STORAGE (backend/month_store.py): migration 0082 (public.month_upload, public.batch_run; row-level security; both in demo_revert.EXCLUDED_TABLES,
     so a rollback keeps uploads and run records) when applied, else the server's disk (the page warns). 0082 applied, re-applied (no-op) and
     rehearsed (--rehearse, rolled back) on a restore of the Mumbai dump of 2026-11-30, then dropped. Apply step: docs/RUNBOOK_MONTH_LOAD_RENDER.md 1b.
  OUTPUTS IDENTICAL: old code (6187fd0) and new code (stage clock on) each loaded March then April on a fresh restore of
     full_backup_20261117T083516Z; every table equal except forecast_result.model_params.run and lp_run code_version/inputs, which record the
     commit (6187fd0 vs 6187fd0+dirty) and the write time; 0 numeric differences (local/identity_check_20261130/, snap.py of the memory pass).
  RE-REHEARSED: scripts.month_load_rehearsal 11 of 11 EXACT, attestation rewritten (closure 101 files: + analytics/stage_clock.py, + scripts/
     month_inputs.py as an entry point); every step's plan and tables changed equal the attestation of that morning (March 131 / 1,016,754, April
     138 / 985,960). HTTP rehearsal (0082 applied to its copy, March always uploaded as TWO files in two requests, second half first): 11 of 11 EXACT
     against that attestation (= the single-file tables); first load 139 s (forecast 61 s, of which XGBoost 6 s; LP 43 s; summary tables 63 s;
     database writes 13 s); 11 runs kept through 4 rollbacks. Evidence local/http_rehearsal/20261130T192732/.
  CHECKS LOCAL BY DEFAULT: scripts/check.sh reads ssm_check (127.0.0.1:55432, python -m scripts.check_copy make: restored from
     backups/mumbai_4schemas_20261130T094630Z.dump, 64 tables, 650,827 rows; since 2026-12-01 from full_backup_20261130T163346Z, 66 tables,
     650,820 rows, see the migration line) unless --live; every Python process runs inside scripts/egress_fence
     (sitecustomize on PYTHONPATH: refuses and records any socket or psycopg2 connection beyond this machine), the last step fails on any attempt.
     Both rehearsal drivers run inside the fence too. Confirmed: 0 attempts in every run of the day (check.sh, both rehearsals, the identity check).
     tests/invariants/test_g now allows a migration file newer than the ledger only when this file names it after "written and NOT applied on live".
  TESTS: 3,018 collected before (all still run on the local copy), 3,064 after (+46: stage_clock 4, batch_timing 7, month_calendar 12, month_store
     9, month_files_routes 9, month_inputs 5); frontend monthFiles.test.js (7). Re-pinned: routes 97 -> 100, sign-in 87 -> 90, named permission 72 -> 75.
  CHECK: scripts/check.sh --full GREEN against the LOCAL COPY ssm_check (3,046 passed, 18 skipped, 0 failed of 3,064; 14 of 14 steps, 553 s);
     26 Python processes inside the fence, 0 attempts; an OS-level watch of TCP connections (Get-NetTCPConnection every 0.5 s, 539 polls) saw
     0 connections to a remote port 5432 or 6543. Not run against live today (check.sh --live is the explicit flag).
  SIDE FINDINGS (not fixed): the three summary-table refreshes take 52-63 s of a 139-146 s load locally, the largest stage; the pinned-figure
     and metric scripts still print "live matches" when they read the local copy (check.sh's own lines name the database read).
  RUNBOOK: docs/RUNBOOK_MONTH_LOAD_RENDER.md (1b migration, 5.1-5.3 two buttons, 6b record the first live load's stage timing as the benchmark).

MEMORY PASS (2026-11-30, Kelvin's brief "cut peak memory, no change to any result"; no live write; plan 115 / 330,212 unchanged; evidence
  local/infra_capacity_2026-11-29/mem/ (runner vm/vmrun.py, profiler vm/prof/sitecustomize.py, stages vm/stages.py, pairs startpair_*.out), git-ignored).
  TEST BED: the QEMU Debian VM (WHPX, 16 vCPU) with Docker; each load in ONE container with the API (started, warmed with 11 pages, polled every
     2 s) capped at 512 MB / 0.5 CPU, cold page cache. QEMU's user network wedged twice under the database relay (guest: "No route to host"),
     so the database moved INTO the VM: Postgres 17 container pgdb (SSL on, the API requires it), outside the measured container, restored from
     a dump of ssm_rehearsal at the start state (= backups/full_backup_20261117T083516Z, 115 / 330,212). A date column moves with the calendar
     (public.expected_receipt.expected_on = decision day + lead time), so the baseline was taken the same day as the changes.
  BASELINE (c9c9b6d, 512 MB): March 170.5 s, April 196.3 s; memory.peak 512.1 / 512.1 (the limit: page cache); docker-stats working set 432.7 /
     430.2; anon 329.2 / 328.4, kernel about 15. The peak sits in the forecast process (126-135 MB anon through XGBoost, its forecast writes and
     its mart refresh) beside the API (169 MB after the pages: Category Trends loaded scipy.stats, +21 MB, never released) and the two parents.
     Three biggest stages (working set): mart refresh inside the forecast 429-431, forecast database writes 428-431, XGBoost 428-431.
  KEPT (0 tables differ, both loads, every run): (1) analytics/theil.py, a numpy copy of scipy.stats.theilslopes (scipy 1.14.1) with the one
     normal quantile as a literal and norm.cdf as scipy.special.ndtr; Category Trends and traits.trend_stats use it, so scipy.stats is never
     imported (tests/test_theil.py: bit for bit against scipy). (2) the rehearsal gate in a child process (python -m scripts.demo_rehearsal
     --check) from scripts/demo_session.py and, cached once, from monthly_batch.live_blocked: importing demo_rehearsal computed the load closure
     in-process and kept it (demo_session 17 -> 13 MB; on Render the API too).
  AFTER (512 MB): March 178.7 s, April 180.6 s (+4.8%, -8.0%); anon 314.0 / 308.7; working set 424.7 / 420.7; April never touched the limit
     (memory.events max 0). Per stage (March, working set before -> after): forecast stages 429 -> 421, LP 424 -> 398, ABC 373 -> 343, accepting
     orders 364 -> 335. UNDER A HARD CAP: 400 MB: both loads finish, 0 tables differ (March 162.7 s, April 82.9 s; unmodified code also finishes:
     194.9 / 189.7 s). 350 MB: both finish, 0 differ (97.4 / 86.3 s, the limit hit 2,072 / 2,391 times; unmodified 113.6 / 150.4 s, hit 83,846 /
     156,593 times). Durations at 0.5 CPU vary run to run (72-196 s for the same load).
  BAR (peak <= 400 MB): met as a hard cap (the load runs inside 400 MB with nothing killed and every table identical). NOT met as the
     512-limit working set (421-427): page cache the kernel keeps while there is room, not memory the load needs. Render's meter: UNVERIFIED.
  NOT USED: malloc arena cap (MALLOC_ARENA_MAX=2: API 169.3 vs 169.7) and a fixed mmap/trim threshold (431.9 vs 429.7): no gain; lazy pandas in
     the API (the ABC, FSN, Pareto and Category Trends routes use it per request); blocking pandas' eager pyarrow import in the stages (about 13
     MB a process, but it changes pandas' optional-dependency state); lazy imports in run_month (about 3 MB, its SQL constants are module-level);
     a smaller XGBoost matrix (it adds about 7 MB; nthread is already 1); COPY/batched writes (writes are not the peak).
  RE-REHEARSED: scripts.month_load_rehearsal on full_backup_20261117T083516Z, 11 of 11 EXACT, Windows plans unchanged (March 131 / 1,016,754;
     April 138 / 985,960); docs/MONTH_LOAD_REHEARSAL.json rewritten for this code. Linux plans unchanged (132 / 1,031,430; 136 / 904,680).
  CHECK: scripts/check.sh --full GREEN against live (3,000 passed, 18 skipped, 0 failed of 3,018; re-pinned on purpose: +7 theil, +1 gate test).

DATA MANAGEMENT AND SUMMARY V2 (2026-11-30, Kelvin's run-through brief; no live write: load and rollback only on ssm_http_rehearsal, a restore of
  backups/full_backup_20261117T083516Z on 127.0.0.1:55432; live read only by scripts.chapter_figures --write and check.sh, in READ ONLY transactions;
  no forecast, safety stock, target, LP or rounding code touched, no file of the 98-file load closure edited, so docs/MONTH_LOAD_REHEARSAL.json stays valid;
  plan 115 / 330,212 unchanged).
  NOT FOUND ON RENDER: b9e2be4 (Main-Front-&-Back, 2026-11-06) mounted /batch only when MONTHLY_BATCH_ENABLED=true AND the database was the local
     throwaway server (b9e2be4 backend/main.py:151, backend/routers/monthly_batch.py:77-81), so on Render every Data Management call got FastAPI's bare
     404 and the page printed "Not Found". kelvin-be mounts it always (backend/main.py). VITE_API_URL is read the same way on both (frontend/src/auth.js);
     only vite.config.js changed (the build now refuses without it). Route table: docs/RUNBOOK_MONTH_LOAD_RENDER.md, appendix.
  HOW A LOAD RUNS: already a background job (POST /batch/run and /batch/rollback answer 202, the page polls GET /batch/job every 2 s); nothing converted.
     Longest single request on the copy: POST /batch/validate 1.57 s; GET /batch/status 1.1-1.5 s (about 15 s on live, recorded 2026-11-29). The children
     the API waits on time out at 120 s with a 504 and a sentence.
  FIXED (readable errors): frontend/src/utils/batchErrors.js (bare 404 -> "older build, redeploy from kelvin-be"; FastAPI 422 lists as text; gateway pages;
     no answer; one full stop, the status screen read "Ask an admin.."), used by api/monthlyBatch.js and DataUpload.jsx; backend: a crashed file check
     said "The batch status could not be read." (502), now its own sentence and code batch_file_check_failed. Tests: frontend batchErrors.test.js (11),
     tests/backend/test_data_management_errors.py (8: wrong month, a file dated another month 409, duplicate month, malformed file, file type,
     missing permission on status/run/rollback, crashed check). Refusal status codes unchanged (wrong and duplicate month are 422 batch_file_not_usable).
  REHEARSED OVER HTTP: python -m scripts.month_load_http_rehearsal --backup backups/full_backup_20261117T083516Z (new; the scripted rehearsal's
     eleven steps, its fingerprint functions imported, every load and rollback through POST /batch/files, /validate, /run, /rollback and GET /batch/job
     on a local API process): 11 of 11 EXACT against docs/MONTH_LOAD_REHEARSAL.json. Loads 148 / 154 / 102 / 231 / 102 / 143 s (job time), plans
     131 / 1,016,754 then 138 / 985,960, tables changed 15 / 14 as attested; rollbacks 31-33 s, each equal to its fingerprint, back to 115 / 330,212;
     crash during the ABC then rollback exact; May refused at upload (422, no stock count) with nothing changed. Peak Windows working set of the API
     tree 536.1 MB (not Render's measure; the Linux cgroup figures are MEMORY AND PLATFORM below). Evidence local/http_rehearsal/20261130T020008/.
  SUMMARY V2 (new routes, nothing existing changed; docs/API_SUMMARY_V2.md): GET /summary/v2/comparison (any range vs the previous period of equal
     length and the same months a year earlier, change absolute and %, total/category/product, pieces or pesos with the price basis named; Del Monte
     pesos by category with pieces_available false; all = combined only when both have a value) and GET /summary/v2/stock-lines (per planning month:
     the opening count, SSM's rule = 3 x forecast pieces / 4.3482, the target = planning_mart.target_stock). Every number {value, unit, period, reason};
     null always has a reason, never 0. Routes 95 -> 97. tests/backend/test_summary_v2.py (26).
     The fixed comparison: the Sales & stock card's "stock value up 56.2% from Sep 2025 to Feb 2026" (frontend Dashboard.jsx svsLede, first vs last
     counted month of the range; Unilever stock at cost 29,825,670 -> 46,576,779) is reproduced by stock_change_within_range. 37.2 is UNTRACEABLE
     (settle: a screenshot or the label of the card that shows it; no code or file holds it as a dashboard figure).
     Past targets: NOT stored. planning_mart holds a run-keyed plan for 2026-03 only (115 rows, LP run 10; the 179 older rows have no lp_run_key and
     target = order, the degenerate LP of 2026-09), so earlier months answer not_stored_for_this_month. The backtest's monthly plan exists only in
     git-ignored local/prescriptive_sweep_2026-11-25/; serving it needs a product x month table loaded by a migration plus a loader. Past rule values
     use the as-served backtest forecast already in mart.accuracy_mart (run 21). March 2026 from the live plan: rule 791,209, target 888,137 pieces.
     Local times (TestClient, local Postgres): 12-month product comparison 0.17 s pieces / 0.70 s pesos (2.0 / 2.5 MB before gzip); 13-month product
     stock-lines 0.11 s (0.8 MB); total level 0.04-0.5 s. Not measured on Render.
  MODEL COMPARISON DATA (read only, nothing built): the 17-model bake-off figure reads reports/model_bakeoff_unilever_tierA_allmetrics.csv (per product,
     6-month errors, no months) and the block figure reads reports/experiment_artifacts/cells_all.csv (aggregated); neither is in the database. The
     database holds per product x month only the served forecast and MA3 (mart.accuracy_mart) and one challenger (forecast_challenger, read by no route).
     A per-product multi-model view needs candidate_search_tierA_preds.csv.gz loaded into a long (product, month, model) table by migration first.
  TESTS: pytest collected 2,976 before this run (confirmed by collecting without the two new files), 3,010 after (+34); re-pinned by
     python -m scripts.chapter_figures --write (routes 97, sign-in 87, named permission 72, collected 3,010 / 3,004 clean clone, passed 2,992 / 2,983).
  SIDE FINDINGS (not fixed): svsLede does not skip the flagged 2026-02 count, kpi_trend does; HeroKpis.jsx is imported nowhere.
  CHECK: scripts/check.sh --full GREEN against live (2,992 passed, 18 skipped, 0 failed of 3,010; 13 of 13 steps; manuscript 193 agree, 72 on record).
     The first run was RED on one cause: tests/invariants/test_i's route table lacked the two new routes (it also asks them against live in
     --full); added, then the one re-run above.
  RUNBOOK for the live load: docs/RUNBOOK_MONTH_LOAD_RENDER.md.

MANUSCRIPT PACK (2026-11-29, Kelvin's brief; live read only in READ ONLY transactions, no live write; no manuscript file edited; plan 115 / 330,212
  read on live before and after). Pack: git-ignored local/manuscript_pack_2026-11-29/ (README lists every draft and the chapter location it replaces).
  1 AUDIT of every number in our Chapter 4 and 5 (PDFs of 2026-11-29; seven read-only section audits): 760 rows, 474 match, 231 stale, 37 wrong,
     18 untraceable; 96 of the 286 non-matching carry a central claim (plan still LP run 6's 109 / 435,988; accuracy still run 10's "about 40%" and
     "109 of 175, median MASE 0.827"; policy comparison "-22.6% / +14.1%, redistributes stock"; LP called a weighted sum; "90% agreed with SSM";
     "3 tests fail"). The 72 held checks recomputed from live: 265 statements, 72 disagree, identical to docs/MANUSCRIPT_HELD_CHECKS.json.
  2 GAP LIST from the reference chapters' headings and caption types only (no text, number or finding of theirs in the pack): 14 gaps, 11 with
     real evidence here (assumptions table, same-basis policy run, bootstrap intervals, shortage scenarios, full metric table, band calibration,
     memory test, month load, error attribution).
  3 DRAFTS D-01 to D-14 and 4 CHAPTER 5 in full, every figure with population, window, interval and source. Re-verified for them: LP binding
     re-derived offline with the audit's own code (pack evidence/lp_binding.out: 5 stages Optimal, all duals 0, 25% of the 1,307,963 allocation,
     cover slack PHP 5.25M, 330,212 / 64 rows after rounding); 127 alternatives, 0 pass Holm, 70 differ significantly, all in the losing direction
     (holm4.out, h_results.md:88).
  4 FIGURES: reports/figures/colour/ (committed): a-q redrawn from live by scripts/manuscript_figures.py's own functions in Okabe-Ito colours,
     300 dpi PNG + SVG; new r (plan vs rule), s (metrics by population), t (shortage), u (band coverage), v (Holm). Generator
     reports/figures/colour/make_colour_figures.py (--new-only redraws r-v offline). The committed reports/figures/*.png, FIGURES.md and
     docs/MANUSCRIPT_TABLE_DATA are unchanged.
  SIDE FINDING (not fixed, scripts/ out of scope): scripts/manuscript_figures.py fig_o types "(+19.7%)" on the target bar; live is +12.3%
     (888,137 / 791,209), so the committed fig_o PNG shows the manuscript's value. The colour copy writes the live value.
  CONTRADICTIONS LOGGED: weights move up to 40 products (LP AUDIT 3) vs 42 (g3_lp/results.md section 12, used); case-pack rounding raises 62
     (LP AUDIT 7) vs 64 rows (database q_i above q_i_before_pack_rounding); docs/ACCURACY_AS_SERVED.md:77 says the calendar factor raises the
     median error, its own table shows 38.55% -> 36.37%.

MEMORY AND PLATFORM (2026-11-29, Render $7 plan = 512 MB / 0.5 CPU; local copy only, no live write; evidence local/infra_capacity_2026-11-29/mem/,
  git-ignored; plan 115 / 330,212 unchanged).
  TEST BED: Docker and WSL need admin, which this machine lacks, so: QEMU (WHPX) Debian 12 VM (kernel 6.1, cgroup v2), Docker 20.10, image = python:3.13-slim + requirements.txt.
     The API (uvicorn, warmed with 11 page GETs, polled every 2 s) runs in the same container as `demo_session load`; the database is the local copy on
     the Windows host. Measured from the container's own cgroup: memory.peak, memory.stat (anon; docker-stats = current - inactive_file), memory.events.
     With a cold page cache (a fresh container), memory.peak rises to whatever limit is set: page cache is reclaimable, so anon, docker-stats and a run
     under a hard limit are the measures.
  BEFORE (code at 20eadd8), 0.5 CPU:
     4 vCPUs, warm cache, 512 MiB: memory.peak 509.3, anon 496.0. Anon by process: API 188, demo_session 139 (it imported the backend for the accept
     step and held it for the whole load), forecast 156, ABC 88, LP 88.
     16 vCPUs, cold cache, 512 MiB: STALLED in the forecast. Anon 500 MiB; the limit hit 1,215,710 times; 558 s kernel CPU against 41 s user; stopped
     at 1,213 s; nothing killed. This replaces the recon's Windows estimate of 645 MB.
  FIVE CUTS (outputs identical, below):
     (1) demo_session runs the accept step in a child process (`accept-waiting`).
     (2) analytics/forecasting/decomposition.py imports statsmodels inside its functions.
     (3) analytics/segmentation/traits.py and category_trend.py import scipy.stats inside their functions.
     (4) run_baseline_forecast drops main's demand frames before the write step re-fetches them.
     (5) backend/main.py sets OPENBLAS_NUM_THREADS=1 unless it is already set; the load inherits it through monthly_batch.plain_env.
     Guarded by assertions folded into tests/test_demo_session.py and tests/forecasting/test_challenger.py (the collected test count is unchanged).
  AFTER, 16 vCPUs, cold cache:
     512 MiB / 0.5 CPU, three runs: docker-stats 423.1 / 423.7 / 430.0, anon 318.0 / 319.4 / 320.5, 131.6 / 98.7 / 143.0 s, no process killed.
     Hard 450 MiB limit: finishes, peak 450.2, docker-stats 400.4, 117 s.
     0.1 CPU: 412.9 s; the API first answers after 29 s.
     Every run: plan 132 / 1,031,430, and every table equals the Linux reference (timestamps and the random ABC run id excluded). Not measured:
     Render's CPU speed and the network to Supabase.
  PLATFORM: Render will show 132 / 1,031,430 after March, not the rehearsed 131 / 1,016,754.
     The same code plans 131 / 1,016,754 on Windows (unchanged by the five cuts: every table equal) and 132 / 1,031,430 on Linux. All 97 differing
     forecasts are XGBoost + MA3 (long bin); MA3 and TSB are identical.
     Cause, isolated with mem/vm/probe_xgb.py:
     - Training X and y are bit-identical on both platforms.
     - With subsample = colsample_bytree = 1, the trained model is bit-identical.
     - With either sampling on, the models differ from the first tree. So XGBoost 3.4.1 draws different samples for seed 20260921 in its Windows
       build and its Linux build. Not threads (nthread = 1), BLAS, float order, inputs or versions. Why the draws differ is UNVERIFIED (the C++
       standard library's distributions are implementation-defined).
     Render installs the only Linux x86-64 wheel of 3.4.1 (manylinux_2_28_x86_64, GCC 10.3.1), the build that gave 132 / 1,031,430 in every run
     (4 and 16 vCPUs, 0.5 and 0.1 CPU). Render's hosts are x86-64 per a Render community answer (no official page found). It does not matter:
     the aarch64 Linux wheel (manylinux_2_28_aarch64, run under emulation) trains models bit-identical to the x86-64 Linux wheel on all three probe
     training sets. The Windows build differs on all three.
     Making the platforms agree would change the Windows result (sampling off, or sampling done outside XGBoost), so it was not done.
     docs/DEPLOY_AND_TEST_2026-11-13.md rows 5, 7, 8 now give both: Render 1,099,201 forecast pieces, 132 products, no order 33, 99 ordering.
     Every other "after March" cell is identical on both.
     The rehearsal record stays the Windows run (its loads read 131 / 1,016,754).
  WINDOWS CHECK: March loaded on Windows with the five cuts gives 131 / 1,016,754, and every table equals the load made by the original code
     (timestamps, the recorded commit and the ABC run id excluded).
  RE-REHEARSED: scripts.month_load_rehearsal on full_backup_20261117T083516Z, 11 of 11 steps EXACT: March 131 / 1,016,754; April 138 / 985,960;
     every rollback back to 115 / 330,212; crash mid-run and the refused third month exact. docs/MONTH_LOAD_REHEARSAL.json rewritten, so live loading
     is unlocked for this code.
  CLEAN-UP: the two code copies that tests/forecasting/test_router.py found (it scans every .py file under the repo) moved out of the tree, to
     C:\Users\kyuan\infra_capacity_2026-11-29_copies\ (repo\, the recon's copy, also holds its stopped Postgres data; wcode\).
  CHECK: scripts/check.sh --full GREEN against live (2,947 passed, 18 skipped, 0 failed of 2,965, equal to the Chapter 4 pin). An earlier run failed
     once on mem/snap.py's session-level read only (that test scans local/ too); snap.py now uses SET TRANSACTION READ ONLY.

INVENTORY BRIEF (2026-11-29, eighth brief; offline only, no database connection, frozen harness unchanged, local/prescriptive_sweep_2026-11-25/inventory/ results.md;
  plan 115 / 330,212 read from backup 20261117T083516Z). Population: Unilever, the 115 planned products, bar rows (run 21 backtest, >= 6 earlier errors); TEST Sep 2025-Feb 2026
  (508 product-months), AUDIT Mar 2025-Feb 2026 (985); served minus SSM's rule read ex-VAT (k_i = 3 (p_i/1.12)/c_i weeks of pieces); 95% product bootstrap, 10,000 resamples.
  REPRODUCED: +3.7% / +5.1% (all product-months, no rounding); equal service -1.22 / -1.65 / -1.59M exactly (plan curve vs the pieces rule). SDG 12 1,253,794 piece-months
     TRACED to run 16 (company calendar) vs run 21 (product calendar), max(0, F + SS - A) on 310 Tier A products: a forecast change, not plan vs rule. Its PHP 14.60M difference
     reproduces (cost from counts to 2026-02); the levels 260.16M / 245.56M do not (UNRESOLVED, settle: the 2026-11-13 script).
  1 STOCK at cost: AUDIT +0.27M/mo (+3.2% [-1.5, +7.7]); TEST +0.76M (+8.9% [+1.5, +17.5]); pieces +7.5% / +20.3% (the extra stock is cheaper pieces); weeks of cover ex VAT
     3.16 vs 3.06 (AUDIT), 3.68 vs 3.38 (TEST); peak equal on AUDIT, +0.96M on TEST.
  2 SERVICE: fill +0.63 pp [+0.17, +1.17] AUDIT, +1.21 pp TEST; lost sales at cost -39.9% [-58.3, -24.4] AUDIT, -57.3% TEST; stock-out product-months not distinguishable
     (38 vs 43); modelled stock-out days -71 [-125, -27] AUDIT.
  3 EXCESS (need = the month's actual demand + the rule's buffer on it): plan +521k piece-months AUDIT [+51k, +1,095k], +0.22M/mo at cost (n.s.); TEST +0.63M/mo. Dead or slow
     stock: 10 product-months under both, identical.
  4 WHERE: the plan does NOT move stock from over- to understocked products; it adds stock where the rule is already above its buffer (+0.39M/mo AUDIT, +0.58M TEST),
     mostly fast movers; lost sales fall in both groups. ABC split uninformative (all 115 Tier A as of 2026-02).
  5 EQUAL SERVICE: at the served setting the rule needs PHP 3.17M/mo more [0.76, 7.88] AUDIT, 7.50M [0.53, 11.27] TEST for the plan's fill (4.2 / 5.9 weeks): holds on both.
     Along the plan rule's curve at the rule's fill: -1.60M [-2.37, -0.60] AUDIT, -1.53M [-2.65, +0.12] TEST: NOT on both (by lost sales, a sensitivity, both).
  6 TURNOVER: 16.6 vs 17.0 a year AUDIT (n.s.), 14.3 vs 15.4 TEST (-1.16 [-2.12, -0.15]); SSM observed 13.7 / 12.6 a year (not same basis: real counts, region UNVERIFIED).
  7 SDG 12 RECOMPUTED (served vs rule, carried stock): the plan leaves MORE: +750k piece-months AUDIT [+31k, +1,627k], +PHP 3.24M at cost [-1.41, +8.46]; TEST +866k, +4.58M.
  8 HEADLINE: about as much stock as the rule (+3.2%, -1.5% to +7.7%), 40% fewer lost sales (24% to 58%); the rule needs at least PHP 0.76M a month more stock for the
     plan's fill rate. Not proven: real deliveries, Del Monte, products outside the 115, costs SSM has not confirmed.

FIFTH BRIEF (2026-11-29, forecast + intervals + LP formulation; offline only, no database read or write (Yuan running the month-load test), local/prescriptive_sweep_2026-11-25/ g1_forecast,
  g2_intervals, g3_lp, g4_carried; prereg.md addenda 2 and 3 hashed 07:19 and 07:22 UTC before scoring, fork addenda hashed in their folders; frozen harness unchanged; plan 115 / 330,212 unchanged).
  ANSWER: weights move a plan only when a ceiling binds AND the cover rule is met (live inputs at 90-25% of need: up to 42 products); in every shortage cell-month (208) the cover rule is
     short and its stage fixes the mix, so no weight moves anything; no forecast or scoring candidate passed; the one existing band (forecast +- 1.645 x holdout RMSE, one month ahead,
     no cone, stored for 2026-03 only) rebuilt from run 21's errors covers 86.7% at "90%" on the 115 and 82.5% [80.7, 84.2] on the 218 (Mar 2025-Feb 2026): too narrow on the 218.
  CACHE CHECK: run 21 rows in local/q2.pkl reproduce the card exactly (WAPE 31.95%, median MAPE 38.70% over 218 / 1,839, MASE 0.718 over 190). BLOCKED read: run 21 before 2025-03 for
     products outside the 115 (query in prereg addendum 2), so forecast settings were chosen on the 115's TRAIN and scored on TEST on the 115 and the 218.
  1-2 ERROR MAP (218, Mar 2025-Feb 2026): steady months 77.7% of rows, 80.7% of pooled abs error, WAPE ceiling 25.8 pp; collapse 3.3% of rows but 61.1% of summed APE (MAPE ceiling 4.2 pp);
     launch 33.0% of summed APE (6.5 pp); after last sale 2.3% of pooled error (0.7 pp); bonus packs 19.3% of rows, 71.4% of summed APE (10.7 pp). Pooled WAPE is a steady, regular-product
     problem; MAPE is collapse, launch and bonus months. Handover claims: perfect-average 37.4% vs 38.7% and near-zero flag 38.7 -> 32.4% REPRODUCE; December "7.5% of error from 7.7% of
     months" and "55% of after-last-sale error in the first month" do NOT (6.84% from 9.06%; 61.6%); the seasonal rule's "0.003 near-miss" has no file.
  3-4 CANDIDATES (6 win tests): own-product seasonal (two bases), pooled month index, conditional month rule, retirement, decline: none wins; seasonal and conditional rules raise TEST WAPE on
     the 218 by 0.8-1.6 pp (intervals > 0). The 115 cannot select a retirement rule (chosen live with hindsight: rules with k >= 3 fire on 0 TRAIN rows). Descriptive on the 218: k = 3/4/5
     recover 0.01-0.09 pp WAPE ("at most 0.2" holds); k = 1 no-sale stop 0.23 (AUDIT) / 0.49 (TEST), untestable until the blocked read. Lower forecasts always gave lower or equal orders.
  5 SCORING RULES (reporting, not candidates): anything knowable before the month moves median MAPE 38.70% -> 38.19% at most; the card's 32.42% needs the window's own actuals; hindsight 36.29%.
  6-10 INTERVALS: Z = 1.28 / 90% traces to a manuscript sentence ("confirmed by SSM procurement mgmt", params.py:254, LP_READINESS.md:103); the SSM meeting record has no service level
     (settles: a scribe note or SSM in writing). No band method is within 3 points at 50/80/90% on both populations; feeding a band into safety stock (2 tests) raises lost sales.
     Proposed defence figure: "the stated 90% range held the actual in 82.5% of 1,762 product-months (200 of the 218, Mar 2025-Feb 2026)", beside MAPE/WAPE, never as accuracy.
  11-14 LP: lexicographic (preemptive) goal programming, five stages, the weighted sum a last tie-break. Cost and service conflict only with a ceiling binding and cover slack (16 efficient
     plans at 90% of need; default weights near the cheap end); storage never trades (flat cost). On the plan's own stock path the 103% allocation binds in 3 of 14 months (2025-04, 2025-06,
     2026-02). Wrong-way orders: 0 of 345 (live), 0 of 6,390 per shortage cell, 1 of 6,390 on the served path (product 495, 2025-04: a lower forecast cleared the cover shortfall, the
     weights took over, its order rose 5 packs).
  15 a: PHP 48M matches Unilever monthly GSV without VAT net of returns (47.75M, 2023-01..2025-12, SSIS workbooks); 36M is 48 x 3/4, not a held stock (SSM held 1.9-2.7 weeks on every
     basis); Del Monte not summed. b: stock intervals now on all three readings (g4_carried/results15b.out). c: cover-stage variants (32 tests) none win; removing the stage doubles lost
     sales under shortage. d: bonus "29.6% WAPE" and "22% stock-out" not in any file; bonus WAPE 29.8% TEST on the 115, month-end count 0 in 20.6%; bonus-only Z inert.
  HOLM: 115 candidates to date; one nominal win (2e), not surviving. At B = 2,000 the bootstrap floor 0.0005 now exceeds 0.05 / 115: no candidate can pass Holm without more resamples.
  FIXED (outside the closure, no figure moved): Charts.jsx LP tooltip (said costlier SKUs are always cut first, and called the 8-day layer SSM's 3-week rule); CLAUDE.md, ARCHITECTURE.md,
     BACKEND_GUIDE.md say the weights act only when the cover rule is met. NOT FIXED (closure): lp.py docstring lines 61-68 omit the cover stage's precedence; params.py:254 says SSM confirmed 90%.

SWEEP FOLLOW-UPS (2026-11-25, fourth brief; offline in local/prescriptive_sweep_2026-11-25/ f11_highs, f12_vat, f13_shortobj, recon_5_6; no database write, no closure file, plan 115 / 330,212
  unchanged; prereg.md addendum hashed 12:33 UTC before items 3 and 4 were scored; same frozen harness).
  1 COMMITTED a17b669 (the sweep block).
  2 HIGHS (scipy.optimize.linprog, method highs) on lp_run 10's rebuilt inputs, stage by stage with production's holds: all 5 stages Optimal, no retry (CBC needed its retry at stage 3).
     All 115 products within 0.01 piece of CBC before rounding (largest 0.0095, sku 64985759); after production rounding both give 330,212 pieces, 64 rows, 0 products different.
  3 VAT AND UNITS. On one basis: the LP (forecast, stock, need, allocation in pieces; cost c_i = GSV per case without VAT / pack; the cover rule pesos at that cost on both sides; the revenue
     weight a share of VAT-inclusive pesos, so the basis cancels), the policy card (pieces; pesos at last purchase price on both sides), the dashboard policy_comparison block (pieces),
     kpis.weeks_of_cover for Unilever (pieces since freeze package 1a), and every backtest of the audit and the sweeps (pieces; pesos at cost on both sides). MIXED: the Dashboard's "Weeks
     of stock" view (frontend/src/utils/periodComparison.js:131 via Charts.jsx weeksOfStock) divides month-end stock at last purchase price (GSV, no VAT) by the month's sales at selling
     price (VAT-inclusive for Unilever) and draws SSM's 3-week line beside it; on the 115 planned products in 2025 that ratio reads 9.2% fewer weeks than the same ratio in pieces (sales
     pesos / the same pieces at cost = 1.101). Del Monte's weeks of cover stays in pesos (stock at cost / ex-VAT sales), labelled. Not fixed (frontend, outside this brief's scope).
     SSM's own rule is stated in pesos (PHP 48M x 3 / 4 = 36M), basis unknown. Rescored (TEST / AUDIT bar population as served; audit basis): read in pieces, served vs rule lost sales
     -56.4% / -38.1% / -34.0%, stock +7.4% / +1.8% / +3.7%; read as stock at cost covering VAT-inclusive sales (k = 3 p/c, median 3.33 weeks) -46.5% [-76.4, -17.4] / -22.0% [-43.4, +0.3] /
     -21.5%, stock -2.1% / -7.6% [-12.0, -3.4] / -5.6%; read ex-VAT (median 2.97 weeks) -57.3% / -39.9% / -35.7%, stock +8.9% / +3.2% / +5.1%. The direction holds under every reading;
     the 34% is the pieces reading, 21.5% under the mixed one, where the plan also holds less stock.
  4 SHORTAGE-MODE OBJECTIVE (8 cells of family 1, reference the production LP): 4a service weight 0.35-0.95: the five give identical pooled TRAIN results (lost 761.656M, stock 5.717M/mo),
     so 0.35 was chosen and the candidate is the LP itself (inert). One month (2025-10, 20%, R 5, stock 0): without the cover stage the shortage plan orders 7 products at PHP 5.44 a piece,
     with it 69 at PHP 29.51. 4b lost sales at cost as the whole objective (scenario LP): TEST lost -3.9 to -4.4M against the LP (intervals < 0) but stock +1.4 to +3.6M/mo (intervals > 0):
     no win; against greedy, lost -0.07 to +0.83, stock -0.24 to +0.05: it reproduces greedy, extra stock included. 4c the LP with greedy's cut order as tie-break: equal to the LP
     (lost -0.04 to +0.03M, p 0.78-0.99). No variant matches greedy's lost sales without its extra stock (0 of 16): in this model the lower lost sales at cost and the extra stock come together.
     HOLM over 74 candidates: still one nominal win (2e, p 0.005), not surviving.
  5 SHORTAGE EVIDENCE (subagent, recon_5_6/): no file shows ordered against served between a principal and SSM, or an allocation cut. Del Monte purchase files are invoice pesos without
     quantity; Unilever SOH "PO Qty" is unverified (DEC-34; 1,644,300 pieces on the 2026-03-02 count); the SSIS RAW DATA return codes show "Stock not available" on 318 outlet lines in 27
     of 36 months (GSV -PHP 338,260, about 0.02% of PHP 1.719B), SSM-to-outlet, cause not stated. Settles: principal delivery records (ordered vs delivered per line) or Unilever's case-fill
     report. Supply shortage remains a scenario, not an observation.
  6 "38 OF 46" TRACED (correcting the line below that calls it unverified): docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md:291, backend/marts.py:1197 and this file (commit d623b9b, 2026-11-15),
     computed by the git-ignored local/q5.py from local/q2.pkl (marts.accuracy_rows_query, Mar 2025-Feb 2026, read 2026-11-15); recomputed without a database: 46 low months (actual > 0 and
     < 5% of the 12-month mean) in 39 products, 93.6% of the sum of percentage errors; 38 not preceded by a low month in the window. Definition, not collapse: 4 of the 38 are the product's
     first row in the window, and 11 are back at 5% or more the next month. "That nothing computed from the earlier months can see" is computed by nothing.

PRESCRIPTIVE SWEEP (2026-11-25, third brief; offline, git-ignored local/prescriptive_sweep_2026-11-25/; no database write except READ ONLY pulls, no closure file, plan 115 / 330,212
  unchanged; appended family by family). Population on every figure below: Unilever, the 115 planned products of lp_run 10 (Tier A as of 2026-02), product-months with a backtest row
  (run 21) and >= 6 earlier errors; TEST 2025-09..2026-02 (508 product-months), AUDIT 2025-03..2026-02 (985); 95% product bootstrap, 2,000 resamples; reference = the served plan's rule.
  0 FROZEN: harness/simx.py + bar.py, sha256 e4d0c1e8... and 8319a1af... (HASHES.txt, written 2026-11-25 11:25 UTC before any family was scored); reproduces the follow-up sweep exactly
     (repro.out). prereg.md lists every family, grid, window and primary measure. TRAIN starts 2024-07 because no product-month has 6 earlier backtest errors before then (0 of them;
     the backtest begins 2024-01): widening to 2024-01 adds nothing. BLOCKED before scoring: greedy-by-margin and the newsvendor fractile (recorded price 1.07-1.12 x purchase price;
     sales VAT-inclusive, purchase price GSV without VAT, so 99% of products show margin <= 0; settles: SSM's net purchase cost per SKU and both VAT bases; the holding cost is the 0.50 placeholder).
  1 SUPPLY SHORTAGE (ceiling = production allocation rule at 10/15/20/25% of the active products' prior-year pieces / 12; review 5 and 21 days; 8 cells; reference = the production staged
     LP; 1,040 LP stage solves all Optimal, 190 of them after lp.solve_lp's retry). TEST, challenger minus LP, lost sales at cost (PHP M over 6 months) / stock (M per month):
     proportional rationing +21.2 to +27.4 (all intervals > 0) / -0.73 to -0.87; equal weeks of cover +21.2 to +26.4 / -0.84 to -0.94; greedy lost-at-cost per piece -4.0 to -4.8
     (intervals < 0, AUDIT agrees -8.3 to -11.6) / +1.37 to +3.88 (intervals > 0). The LP beats both naive rations by about half the lost sales; greedy loses less at cost but holds more
     stock, which the bar forbids: no challenger wins (24 tests). Review 5 vs 21 days changes nothing under this shortage (only the demand layer is filled). LP TEST lost sales at cost:
     PHP 31.1M (10%) to 22.4M (25%) against 0.38M unconstrained.
  2 POLICY FAMILIES (TEST, candidate minus served; stock M/mo, fill pp, lost sales at cost PHP M over 6 months; TRAIN-chosen setting):
     2a per-product cover (k_i, theta 0.547): stock +0.08 [-1.79, +2.24], fill -3.05 [-5.24, -0.74], lost +0.90 [+0.10, +1.86]: LOSER (overfits 14 months per product).
     2c empirical error quantile (alpha 0.98): stock -0.13 [-0.62, +0.46], fill -1.11 [-2.05, -0.02], lost +0.19 [-0.35, +0.66]: no win.
     2d gamma / lognormal for intermittent products: INERT, 6 product-months of the 115 qualify (>= 30% zero months), the candidate equals the served plan.
     2e (s,S) minimum order 0.1 x forecast: stock -0.005 [-0.011, -0.001] (-0.05%), fill -0.000 [-0.000, +0.000], lost +0.002 [+0.000, +0.007]; AUDIT stock -0.003: NOMINAL WIN under the
        bar (p 0.005), worth about PHP 5,000 a month, and it does NOT survive Holm (see the end of this block).
  3 BUDGETED ALLOCATION (A = F + z sigma, equal fractile = greedy marginal under normal errors; z 1.5 chosen on TRAIN for both): 3a sigma from forecast error: stock -1.18 [-1.81, -0.59],
     fill -1.19 [-2.06, -0.25], lost +0.42 [+0.12, +0.80]: LOSER (a cheaper, worse point). 3b sigma from demand: stock -0.04 [-0.72, +0.70], fill +0.11 [-0.55, +0.94], lost -0.04
     [-0.30, +0.19], AUDIT stock -0.54 [-0.97, -0.13] with lost +0.18: no win.
  5 END OF LIFE (subagent, f5_eol/): of 12 signal x action settings the rule chose "no order after a zero-sale month" (fires on 4 TRAIN product-months); TEST stock -0.156 [-0.393, +0.000],
     fill equal, lost +0.002: no win (p 0.095). The successor signal fires on 227 TRAIN product-months and costs 7.9M to 37.5M of lost sales on TRAIN. On TRAIN 7 product-months sold < 5% of
     their 12-month mean, 6 of them the first month of their run, 1 caught by any signal; the brief's "38 of 46" was called untraced here; it is traced in SWEEP FOLLOW-UPS item 6 above (a different population: the card's 1,839 months).
  6 ROBUSTNESS (degradation of the same policy, TEST then AUDIT, lost sales at cost PHP M): count error +-10%: served +0.058 / +0.045, 3-week rule +0.092 / +0.099; delivery lag U{0,2,3,5,10}
     days: served +1.117 / +2.923 (least on AUDIT of 8 policies), rule +1.662 / +3.543; supplier fill U(0.8, 1.0): served +0.287 / +1.059 (least on AUDIT), rule +0.499 / +1.386. Every
     policy loses stock under short fill (about -1.3M a month). The served plan is the most robust or within 0.06M of it in all six cells; nothing is markedly more robust.
  7 REVIEW CADENCE: BLOCKED (monthly harness; Unilever SKU sales are monthly only, DEC-03; settles: weekly SKU sales or a sub-month simulation, which would be a new harness). The
     scored substitute, a per-product target window of 5 or 10 days, picked 5 for all 115 on TRAIN: identical to the served plan.
  10a SAFETY STOCK FOLLOWS THE LEVEL FOR EVERY PRODUCT (production option "all"): stock -1.02 [-1.69, -0.50], fill -1.09 [-2.29, -0.13], lost +0.38 [+0.09, +0.80]: LOSER (a cheaper, worse point).
  8 FRONTIER (f8_frontier/frontier_table.md, frontier.png; TEST and AUDIT): the served rule's curve (x m) lies below the 3-week rule's curve (k weeks); at the rule's stock the served curve loses
     about half as much. Each family's best against the served curve at the same stock (point estimates, post hoc, no interval): 3b -0.049M TEST / -0.120M AUDIT, 5 -0.024 / -0.043,
     2e +0.001 / +0.001; all others above it (2a +0.91 / +0.21, 2c +0.17 / +0.38, 3a +0.18 / +0.14, 10a +0.19 / +0.07). 3b's position was not pre-registered as a test and is not a result.
  9 COMBINATIONS: none (only 2e won, and only nominally).
  4 INTEGER CASE PACKS (subagent, f4_milp/; MILP with integer packs, production layers then least overshoot at cost, vs the LP + production rounding, the 8 cells of 1): no win in any
     cell with either solver. TEST lost sales at cost, MILP minus LP: HiGHS (scipy.optimize.milp, every one of 832 stage solves proven Optimal) +17.4 to +21.2 PHP M (all intervals > 0),
     stock -0.39 to -0.70 M/mo; CBC +20.3 to +27.6, with 56 of 208 months left without a plan (time limit, preprocessing off). The MILP spends the ceiling on cheaper products (about PHP 15-26
     per piece ordered against 24-47), and its shortage plan is not unique (CBC and HiGHS reach equal stage optima with 32-68 products ordered differently). Live inputs: the MILP gives
     the served plan exactly (330,212 pieces, 64 rows, 0 products different). DEFECT FOUND: the CBC 2.10.3 bundled with PuLP 2.9.0, called as PULP_CBC_CMD(msg=False), returns a wrong
     answer labelled Optimal on this MILP (live stage 3: -175,311.996 against the true -175,320.498, f4_milp/debug_cbc3.out); the production LP has no integer variables and is not
     affected. CBC could not be confirmed against HiGHS on 5 instance-solver chains (3 failures each); settles: a newer CBC, a longer limit, or a third solver.
  HOLM AND THE COUNT: 50 candidates scored on TEST with a win test (family 1: 24; 2: 5; 3: 2; 4: 16, both solvers counted; 5: 1; 7: 1; 10a: 1). Nominal wins under the bar: 1, 2e
     (p 0.005), which does NOT survive Holm (it would need p <= 0.05/29 at its rank behind the 21 smaller p values). Bootstrap p values floor at 1/2,000 = 0.0005, so Holm over 50 can pass
     only p values at that floor. VERDICT OF THE SWEEP: nothing beats the served plan under the bar. Under shortage the production LP beats proportional rationing, equal weeks of cover and the
     integer MILP by PHP 17-27M of lost sales at cost (TEST); greedy lost-at-cost loses less (PHP 4.0-4.8M) but holds PHP 1.4-3.9M a month more stock. The harness's bar.paired returns
     p = 2.0 when every draw is exactly 0 (capped at 1 in holm.py; the frozen file was not edited). Not proven: real deliveries, Del Monte, products outside the 115.

LP VARIANTS AND THE VALUE CLAIM (2026-11-25, second brief; offline experiments on the pickled READ ONLY pulls of the audit: no database write, no closure file, plan 115 / 330,212 unchanged;
  scripts and logs: git-ignored local/lp_variants_2026-11-25/; they need products.pkl and bt.pkl from local/lp_audit_2026-11-25/ beside them). Settings chosen on 2024-07..2025-08 (TRAIN) only, scored once on
  2025-09..2026-02 (TEST, 508 product-months); 115 planned products, same backtest forecasts and demand, start stock 0 at 2024-01, case packs rounded up as served, 95% product bootstrap, 2,000 resamples.
  0 COMMITTED c0ca983 (the audit's changes). check.sh --full GREEN against live, 732 s: suite 2,905 passed + 18 opt-in skipped = 2,923 collected (invariants excluded), invariants 42 passed: 2,947 passed,
     18 skipped, 0 failed of 2,965. The handover's 2,902 is the suite before the 3 new tests (2,905), its 2,962 the whole run before them: the +3 re-pin is right, and chapter_totals confirmed it from the run.
  1 SEVEN DAYS (plan rule vs 3-week rule, audit window 2025-03..2026-02, 1,138 product-months): R5 L2 = 7 days holds -5.7% stock [-10.1, -1.6], fill +0.43 pp [+0.03, +0.91], lost sales -18.6% [-32.7, -5.6]
     (PHP 2.85M against 3.50M); stockout product-months 4.75% against 4.83% (not distinguishable). TEST: stock -2.0% [-9.0, +6.2], fill +0.89 pp [-0.14, +2.18], lost -41.0% [-70.0, -8.0]; TRAIN: stock -12.3%,
     fill +0.04 pp, lost -9.2% [-20.6, +18.6]. At 8 days (as served): +3.7% stock [-0.7, +8.1], fill +0.63 pp [+0.22, +1.14], lost -34.0% [-47.6, -23.5]; TEST +7.5% stock [+0.1, +16.2], lost -55.9% [-83.8, -31.3].
     The service advantage survives at 7 days on lost sales (audit, TEST), less on fill. The plan never loses to the rule on lost sales at 7 or 8 days.
  2 EQUAL STOCK. LP variant: per month a scenario LP (PuLP/CBC, 2 stages: min lost sales at cost s.t. expected month-end stock <= kappa x what the 3-week rule would hold from the same state, then min stock)
     on each product's last <=12 forecast errors; all 2,000 stage solves Optimal, none retried or non-optimal. kappa 1.022 chosen on TRAIN (of 4 variants: absolute or relative errors, 12 or 24 months; relative
     much worse). It LOSES: against the plan rule at the same TRAIN stock, lost sales +43% [+11, +115] (TRAIN), fill -0.81 pp [-1.57, -0.03] (TEST); against the 3-week rule its lost sales are -47% [-82, +57]
     on TEST (not distinguishable), stockout share +3.9 pp [+1.9, +5.8] on TRAIN. Calibrating stock on TRAIN does not give equal stock on TEST (plan rule +11%), so the same-window comparison is the plan rule
     read along its own curve against the rule's point (nothing tuned): lost sales at the rule's stock -36.2% [-45.4, -22.2] TRAIN, -44.0% [-72.6, -19.1] TEST, -34.4% [-51.1, -20.9] audit window.
  3 EQUAL SERVICE. Plan rule scaled to the rule's fill, stock at the rule's own fill rate: -14.1% = PHP -1.22M a month [-1.96, -0.56] TRAIN; -19.1% = -1.65M [-2.44, -0.60] audit window; TEST -18.4% = -1.59M
     [-2.75, +0.07]. With the multiplier fixed on TRAIN (0.878): TEST stock -4.8% [-11.4, +2.9], fill +0.76 pp [-0.22, +1.93], lost -34.6% [-61.3, +0.4]. The LP cannot reach the rule's fill (kappa 1.8, the top of
     its range, gives 99.02% against 99.37%). "Capital freed" is a same-basis claim on TRAIN and the audit window (intervals exclude 0) and NOT on the held-out 6 months by the bar (interval reaches zero); and
     it is true of the plan rule turned down to about 0.88 (about R+L 7 days), not of the plan as served (+3.7% stock audit, +7.5% TEST).
  4 REFINEMENTS vs the plan as served (TEST; stock, lost sales, leftover piece-months; 95% intervals): 4a sigma from forecast error: stock -0.58M/mo [-1.08, -0.19], fill -0.84 pp, lost +0.26M [+0.04, +0.54]
     LOSER (raises lost sales). 4b case-pack threshold, theta 0.75 chosen on TRAIN of {0, .25, .5, .75, 1}: stock -0.107M/mo (-1.2%), lost +0.015M [+0.005, +0.026], leftover -0.047M [-0.059, -0.035]: raises lost
     sales, no gain against the plan curve (-0.003M [-0.016, +0.009]): LOSER; always-up against always-down is worth about 1.5% of stock. 4c promo taper: recon 21 promo-named products of the 115, 11 closed waves in
     9 products, median length 4, last month / previous median 0.091 and 5 of 11 at or under 0.06 (the "6%" is not in the repo, only partly supported, 11 waves); taper (wave month 6, 0.5 x forecast, chosen on TRAIN,
     milder always better) lost sales +4.18M [+1.24, +7.92], fill -2.32 pp: LOSER. 4d ABC class: BLOCKED, every one of the 2,130 product-months with a backtest forecast is Tier A (B and C products have no
     backtest row the month after); a split of Tier A by revenue share chose equal Z on TRAIN: no gain. Nothing in 4 passes the bar.
  5 DELIVERY LAG (a share of the month's demand falls before the order lands: 0, 3, 5, 10 business days of 21.7; eligible population). Plan as served vs the rule, lost sales, audit window: -38.1%, -30.9%, -22.3%,
     -13.3% (all intervals exclude 0). Plan rule at the rule's stock, lost sales: -34.4%, -27.6% [-36.5, -18.2], -19.4% [-26.9, -9.4], -11.9% [-17.3, -5.0]; at the rule's fill, stock: -19.1%, -11.8% [-17.8, -4.8],
     -8.8% [-14.2, -1.7], -7.8% [-12.7, -2.0]. One ranking changes: the 7-day configuration against the rule on lost sales goes -19.1% [-39.2, +0.9] (no lag), -9.2%, -2.6%, then +1.7% at 10 days, and TRAIN +13.7%
     [+2.4, +33.4] at 10 days: 7 days only works if delivery is 2 days or less. The as-served plan stays ahead at every lag; the edge shrinks with lag.
  6 SHORTLIST: ship none. LP equal-stock variant, 4a-4d: fail the bar. The one setting that clears it against the 3-week rule on TEST (R5 L2: lost -41% [-70, -8], stock -2.0% n.s.) raises lost sales against the plan as
     served (TEST PHP 0.509M against 0.377M), changes lead_days in analytics/params.py PLACEHOLDERS (INSIDE the 98-file closure: a 25-minute re-rehearsal, a re-plan that moves 115 / 330,212, so the NUMERIC GATE stops
     it), would move manuscript figures m, n (Tables 4.2.19 / 4.2.20) and o (policy comparison) and every plan pin, and rests on SSM's "2 to 3 days" read as 2. The defensible claim today: at identical stock the plan rule
     loses 34% to 44% fewer sales (intervals exclude 0 in all windows); stock freed is directional (-12% to -19% at equal service), not proven on the held-out months.
  NOT PROVEN: real deliveries (the lag is a share of a month, orders are one monthly lump), a binding supplier ceiling (none binds), Del Monte (no product-level data), products outside the 115 (chosen with 2026-02
     hindsight), months with no backtest row (their sales are not simulated), cost at last purchase price. Pickles in the local folder are this harness's own output, not external data.

LP AUDIT (2026-11-25, Kelvin's brief; live read only in READ ONLY transactions: no database write, plan 115 / 330,212 unchanged; the inputs of lp_run 10 were
  rebuilt with scripts/run_lp's own functions and re-solved offline: 115 rows, 330,212 pieces after pack rounding, 64 rows above 0, equal to live). Scripts and logs: git-ignored local/lp_audit_2026-11-25/.
  1 SOLVES: yes, to a proven optimum, but trivially. All variables are continuous (a plain LP, no gap or branching), CBC 2.10.3 with no time or iteration limit set, every stage Optimal;
     the first stage presolves to an empty problem (0 iterations). The third fill stage returns Infeasible on its first attempt (the holds are tighter than round-off) and is Optimal only after
     solve_lp's retry loosens the holds to 1e-7 of the value (0.02 piece); solver status, stage values and the retry are not recorded in lp_run (msg=False). The solution is unique: min and max of
     four random linear objectives over the held set all return the plan to 0.01 piece.
  2 BINDING: nothing binds but the per-product bounds. Supplier ceiling 1,307,963 pieces, plan 330,212 (25.2% used, slack 977,751); warehouse 3,816,842, used 2,608,145 (68.3%); soft cover rule
     needs PHP 8,861,503 of month-end stock, plan holds 14,166,261 (slack 59.9%); all three duals 0. All 137 layer variables sit at their upper bound, so Q_i = max(0, F_i + T_i - S_i) exactly
     (a closed-form order-up-to rule); the LP adds nothing a spreadsheet formula does not. The ceiling would bind only below 25.7% allocation (103% is the default), or with monthly review (R=21 days:
     1,225,598 pieces, R=21 L=5: 1,307,960 = the ceiling). The warehouse figure is the whole warehouse's peak count (812 SKUs, 3,800,930 pieces at 2026-02) set against the stock of the 115 planned
     SKUs alone (2,277,933, 60%): inert by construction.
  3 WEIGHTS: at the live inputs 66 weight combinations (simplex grid step 0.1, corners included) and storage cost 0 to 500 change 0 products (max 0.015 piece). Where something binds (ceiling at 90%,
     75%, 50%, 25% of need) the weights move up to 40 products, up to 22% of the pieces, up to PHP 1.1M at cost (small weight changes move almost none). The storage cost's LEVEL never matters (every product has the same 0.50, so the storage
     term is the same per piece; only w2/w1 orders the cuts): the PHP 0.50 placeholder carries no weight. Test: tests/test_lp_audit_properties.py.
  4 OBJECTIVE: each term is divided by its value at full fill, so all three read 1.0 there (no unit mixing); but per piece the cost rate runs 0.20x to 11.5x its average and the revenue-share rate 0.03x to
     2.7x (variance 1.19 against 0.055), so when a ceiling binds the cost term decides the cuts and the 0.35 service weight is a minor voice; storage is a constant. The service weight is the SKU's
     annual revenue SHARE per piece, not its price per piece.
  5 INPUTS (T_i = F_i x 8/5/4.345 + SS_i, SS_i = 1.28 x sigma_d x sqrt(8)): plan moves most with the stock count (x0.9: +33.1% pieces; x0.8: +68.4%), the review/lead window (R5 L2 -12.7%, L5 +33.8%,
     R10 +84.3%, R21 +271.2%), sigma (x0.5 -32.9%, x2 +108%), Z (80% -23.1%, 95% +29.6%, 99% +87.5%), forecast +/-10% (-21.9%, +32.2%). No effect: allocation 103/105/108%, warehouse 2.7M, storage cost,
     weights, cover weeks. Confirmed by SSM: none of the numbers. Stated by SSM in the meeting of 2026-09-29: weekly orders, 2 to 3 days delivery, the 103/105/108% allocation, "3 weeks of sales in
     stock". Z=1.28 is recorded as SSM's 90% (params.py cites the manuscript; no scribe note in the repo). Assumptions: weights (asserted, in no scribe note), storage 0.50, warehouse 3,816,842 (a floor),
     allocation level 103%, cover rule aggregate, R5 L3, sigma scaled from monthly by independence, cost per piece (stock file, 115 of 115 products priced, last price), stock count (Ilocos Sur counts vs
     La Union sales, unverified), the 8 planned SKUs missing from the count (counted as 0).
  6 VALUE CLAIM (same-basis backtest, 115 planned products, Mar 2025-Feb 2026, same backtest forecasts, same demand, start stock 0 at Jan 2024, instant monthly delivery as the LP assumes, run 21):
     the plan rule does NOT hold less stock than a literal 3-week rule: month-end stock PHP 10.25M against 9.89M (+3.7%, 95% by products -0.9% to +7.9%), average on hand +2.5%. It serves better: fill rate
     99.25% against 98.62%, product-months with a stockout 3.95% against 4.83%, lost sales PHP 2.31M against 3.50M at cost (-34%, interval -48% to -23%). At equal stock (rule at 3.13 weeks) the
     gain is lost sales -29% and the stockout share equal. The sign is set by the placeholder window: R5 L2 (7 days) holds 5.7% LESS month-end with fill 99.05%, R5 L3 holds 3.7% MORE, R5 L5 (10 days)
     22% more. The card's two numbers reproduce on the 115 (cycle 2026-03, cost per piece): target against 3 weeks +12.0%; (safety stock + one week) against 3 weeks -8.0%. SSM's observed stock on
     these products is higher than either policy: month-end PHP 11.71M, 3.89 weeks at cost (5.0 weeks pooled in pieces; median product-month 2.59; per product p10 1.3, p90 7.5), month-end count 0 in 10.8% of
     product-months against 3.95% simulated: observed practice is not a uniform 3 weeks, and the plan rule would have held 12.4% less than observed (not a same-basis comparison). SSM's rule, in the
     only record of it (reports/LP_CLIENT_ALIGNMENT_PLAN_2026-09-29.md section 1), is "keep 3 weeks of sales in stock" in the warehouse: total stock, not safety stock; CLAUDE.md, README and
     ARCHITECTURE said "safety stock" and now say what the record says.
  7 EDGES (synthetic mutations of the live inputs): zero need orders 0 and solves; infeasible (warehouse under stock on hand) returns None, run_lp writes nothing and exits 2, so the PREVIOUS plan stays
     on screen with nothing marking the failed re-plan (UNVERIFIED how run_month shows that exit); no cost: placeholder 33.48 (none used live); cap binding hard: plan cut, the soft cover shortfall is
     computed but no endpoint serves it (grep of backend/ finds no reader of cover_short or allocation_binds); one product with 1000x revenue weight: handled; one product forecast 50M: the plan orders
     the ceiling, 11 rows, cover shortfall PHP 5.95 billion unseen. Case-pack rounding raises 62 of 115 orders above need by 3,720 pieces in all (1.14% of need), 0 rounded to 0. The app's weights chart
     already says they only matter when supply is short.
  FIXED (outside the closure, 2026-11-25): README, ARCHITECTURE and CLAUDE.md state SSM's rule as the record has it (total stock); tests/test_lp_audit_properties.py (3 tests); Chapter 4 test totals re-pinned
     by hand for them (2962 / 2956 / 2944 / 2935 -> 2965 / 2959 / 2947 / 2938; pytest --collect-only reads 2965).
  NOT FIXED (inside the 98-file closure, a 25-minute re-rehearsal each): record solver status, stage values and the retry in lp_run.model (needs a live write path change); make the warehouse capacity
     the planned products' share; a robust hold tolerance. None would mislead at the defence if the answers above are the ones given.
MERGE INTO KELVIN-BE (2026-11-29, no database write; plan 115 / 330,212 unchanged): team/Main-Front-&-Back 39ca13e merged into kelvin-be by git merge
  (merge base f647865; brings Audrey's redesign, Maica's e4cf396 and tfibasanc's backend/act_now.py). One conflict, this file: both sections kept. One fix on top:
  backend/routers/dashboard.py imported recommendations._present twice; the duplicate line removed. Her backend files (auth.py, dashboard.py, act_now.py) are
  outside the 98-file load closure, so docs/MONTH_LOAD_REHEARSAL.json stays valid (tests/test_demo_rehearsal.py passed). Checked once on the merged tree:
  278 backend tests passed (auth, dashboard, act_now, decisions, demo_rehearsal, demo_session, challenger, lp_audit_properties); frontend 299/299, build OK,
  oxlint exit 0; check.sh --fast GREEN against live (8 of 8, 135 s). pytest collects 2976 against the Chapter 4 pin 2965: NOT re-pinned (check.sh --full's
  totals step fails until a re-pin on purpose: python -m scripts.chapter_figures --write). check.sh --full not run.
  Then bb2c3f4 (Audrey, pushed during this merge; frontend and this file only) merged on top: one conflict, her header line in this file, her dates taken.
  It also fixes tests/test_stated_behaviour_text.py, which fails on 39ca13e alone (3 MASE sentences; not in check.sh --fast, so the first merge commit carries it).
THEA-DASHBOARDEDITS (2026-11-29, Audrey's frontend branch; 39ca13e pushed to tamagaur that evening; 39ca13e and bb2c3f4 merged into kelvin-be 2026-11-29, entry above; no database write).
  Every menu page restyled to the 2026-11-25 mockup (Account & settings: its "Version A"). For the API: POST /auth/logout gained everywhere=true
  (admins only, 403 otherwise): sessions.revoke_user_sessions for the caller's account plus the audit entry "Signed Out Everywhere"; an option, not a
  route, so routes_total stays 95 (chapter_figures --verify OK on 2026-11-29). Sign out after inactivity is browser-only (frontend/src/inactivity.js; per browser, default 60 min, Off allowed).
  Tests 2026-11-29: 3 new in tests/backend/test_auth.py; pytest collects 2967 on Audrey's machine (2964 before them, derived), against the pins 2962
  (with data/raw) and 2956 (clean clone), NOT re-pinned: check.sh --full's totals step disagrees until a re-pin on purpose. data/raw is present there
  but 0 real_corpus cases collect (pin: 6). tests/test_demo_rehearsal.py 5 passed: no file of the 98-file load closure changed.
  Audit pass, later on 2026-11-29 (uncommitted when written; frontend text only; no database write; the plan untouched). SKU Forecast credited the
  calendar factor with a figure that a forecastability treatment (fading or succession) had set; it now names the rule and the value before it
  (frontend/src/utils/forecastModel.js withTreatment), shows a MASE under 0.01 to 3 decimals, and says when the tested months had no sales. Case read:
  a Surf fabric-conditioner code whose sales moved to a new code in Jul 2025, so its zero is correct. tests/test_stated_behaviour_text.py failed on 3
  MASE sentences that 39ca13e added; reworded, 7 pass. Still open: GET /batch/status answers in about 15 s; no endpoint timing, mock sweep or
  navigation sweep was run. 39ca13e's comments and title carry the date 2026-11-30, one day ahead of the commit (2026-11-29 21:06).
  The Dashboard's "Stock with no sale" card took the sign-out warning's .idle-card rule (narrow, centred): the warning's classes are now isl-*.
  Chart zones: Recharts 3 draws Area and ReferenceArea in one layer, so the opaque zones hid the actual-sales area (Dashboard forecast's Latest,
  SKU Forecast's Tested) and the trend's likely range (Category Trends' Projected). Zones now sit just below the areas (ui/lineDesign.jsx ZONE_Z_INDEX).
  Adviser consultation of 2026-11-29: rework the Summary Dashboard pieces first; other pages approved with additions. Build plan of 2026-11-30 in
  docs/ADVISER_FEEDBACK_PLAN.md Part 3 (by phase, tab and feature; untracked), code facts and decisions in its Part 2; mockup row "Revised after
  the adviser's consultation" on the canvas artifact. New backend code goes in new modules called from dashboard.py, dashboard_range.py, pareto.py
  or abc.py: marts.py, stock_status.py and routers/recommendations.py are in the month-load closure. Nothing built yet.
  DASHBOARD BUILD, first pass (2026-11-30, branch kelvin/dashboard-tabs from 29e9fa1; committed 2026-12-01 and merged with team Main-Front-&-Back 833ed1b, then pushed there; plan docs/DASHBOARD_TAB_PLAN_2026-11-30.md,
  untracked). Built: equal-months comparison (dashboard_range class-changes ends both windows at the principal's last real sales month; the
  Sales tile's comparison via periodFilter.endAtLatest); compare mode 'both' (default); GET /dashboard gains location_caveat, pieces_summary
  (new backend/dashboard_pieces.py, read only; skips counts flagged unusual) and safety_stock_exposure.below_pieces_short; reorder_preview rows
  5 -> 8; class-changes items gain pieces and price per piece (marts.product_yoy, Unilever). Frontend: ViewBySelect, LocationCaveat,
  changePill/changeVerdict (direction-aware tones), Summary tiles in pieces (Pieces sold, Stock on hand, Could run out with pieces short, To
  order in pieces), section caveat, heatmap "(₱)", top-seller View by + price per piece, forecast headline "the sum of N products'
  forecasts" + "How a model is picked" box, order card Need column + total footer + rules legend, and the order card's 3-week-rule wording
  corrected (live lp_run 10 uses cover_rule aggregate: a whole-plan check, not each product's target). Held for decisions: D2b (stock chart
  rule line, above/below, How far off, How fast, the stock tile's verdict), D3 (More than needed tile, money tied up), D7 (policy card).
  Not built: 1.7 highlights in pieces, 3.1 class share in pieces (B5), 4.2 By product (B7), 4.3 miss strip, 4.5, 4.6. Checks 2026-11-30:
  tests/backend 1421 passed / 1 failed (Audrey's rounding test, also fails on 29e9fa1) / 1 skipped; demo rehearsal + plan agreement 8 passed;
  no closure file changed; frontend 303/303, build ok, oxlint 0 errors. Plan unchanged (order total read 330,212 pieces through the new code).
  MOTION PASS (same branch, 2026-11-30): each Dashboard tab renders once every request it shows has settled (Dashboard.jsx
  tabReady: versus, chartPart, class-changes, heat; 2.5 s cap, then the late card fills in as before), with a TabSkeleton until then, and
  the entrance replay keys on the tab's data (both superseded 2026-12-03: the cards stay, each with a centred spinner, and the replay keys on the tab); KPI tiles now enter like the cards (staggered, then the highlights, then the tab's cards);
  CHART_ANIM_DELAY / --chart-draw-delay 150 -> 280 ms so lines draw once the card has mostly risen. Every line is the monotone curve: six
  type="linear" overrides removed (Charts.jsx, SKUForecast.jsx) and the hand-drawn SVG lines (tile sparklines, highlight trend, ABC
  concentration curve) use utils/smoothPath (d3 curveMonotoneX, Recharts' own); sparklines and the highlight trend draw in (chart-draw-line).
  Frontend 306 tests: 303 pass, 3 fail in ForecastErrorSummaryCard.test.js, which fail identically on clean 29e9fa1 (lucide useContext null,
  environment; passed in one earlier run). Not seen in a browser by Claude.
  TOP PRODUCTS LAYOUT (same branch, 2026-11-30): the top-seller rows show Pieces · Pesos · Price/pc as columns on one line (DivergingBars
  `columns`), not a second line; Share by ABC class gains Pieces sold and Stock on hand (pieces) rows from the new GET /dashboard
  abc_pieces_shares (dashboard_pieces.class_shares over the range Pareto's own pesos classes, D6: never re-ranked). Live 2026-11-30, Unilever,
  Jan-Feb 2026: Class A 80.0% of pesos, 90.7% of pieces sold, 89.5% of stock pieces (Mar 2026 count). The forecast card's line is monotone
  but a range with two months of sales draws straight segments (two points); the card follows the range by recorded design (dashboard.py).
  DECISIONS (Kelvin, 2026-11-30, "use the mockup's defaults"; PENDING AUDREY'S CONFIRMATION, easy to change): D2b SSM's 3-week rule
  in pieces = 3 x each product's pieces sold that month / weeks in the month for past months, 3 x the plan month's forecast for the plan;
  D3 "More than needed" = on hand above the plan's own need (this month's forecast + target stock, lp.py need = F + T - S; the mockup's
  wording), display only, stock_status.py unchanged; D7 the policy card on (SHOW_POLICY_CARD true): target stock against the rule (SSM's
  minimum-vs-average answer still open).
  DASHBOARD BUILD, second pass (same branch): GET /dashboard gains pieces_series (B2, dashboard_pieces.stock_rule_series:
  sold, sold a year earlier, month-end stock, rule, above/below summed per product, never netted), plan_gaps (B3/B4: per plan product
  need, rule, gaps, more than needed, could run out, money tied up at the count's last purchase price) and portfolio_forecast.by_product /
  .movement (B7/B9, new backend/forecast_breakdown.py: stored method and stored value_before_calendar / calendar_factor). New
  frontend/src/components/DashboardPieces.jsx: PiecesStockCard (View by: pesos = the old Sales vs Inventory card), HowFarOffCard,
  HowFastCard, TiedUpCard, ForecastDetails. Summary: More than needed tile replaces Stock cover; the stock tile's verdict reads
  above-rule pieces month on month. Stock with no sale moved to Sales & stock. Headlines skip a count flagged unusual (Feb 2026).
  Live 2026-11-30, Unilever, Mar 2025 - Feb 2026: more than needed 46 of 115 plan products, 569,505 pcs, P4.19M tied up; could run out
  15 (= Reorder's 15 critical; the Summary tile's own population is the range-end count's Tier A cohort, so it can differ); forecast by
  product sums to 1,146,782.62 = the card's total; level 1,148,262.71 + calendar 29,999.50 + rules -31,479.59 = forecast. Not built:
  the forecast-minus-actual strip (no stored backtest per past month in the served series), the model comparison dialog. Checks:
  dashboard/pieces/range/permissions tests 304 passed, 1 failed (Audrey's rounding test); rehearsal + plan agreement 8 passed; no
  closure file changed; frontend build ok, oxlint 0 errors, 303/306 (the 3 environment failures); the five new cards rendered from a
  live payload. Not seen in a browser by Claude.
  SUMMARY TILES AS THE MOCKUP (same branch, 2026-11-30): heading "Where things stand · <month>, the latest month / How far is our stock
  from what each product needs?" on Summary; tiles without icon chips or inline charts; the pesos line is its own block under the value
  (in the value row it sat beside "pcs" in the browser); comparison pills stacked one per line; Could run out reads the plan (plan_gaps:
  products, pieces short, "N not in stock count · treated as 0 on hand", the plan's count named), so it equals Reorder's Critical and
  How far off; To order is labelled with the plan month, "See each product · most urgent first" (the act-now split stays on Reorder).
  LAYOUT (Kelvin, 2026-11-30): the new stock cards (pieces chart with its pesos view, How far off, How fast, Money tied up) are on
  Summary under the tiles, section "Does our stock match what we sell?" (#dash-stock-need); Sales & stock is back to the Sales vs
  Inventory Value chart, then Stock with no sale, then the heatmap. Summary's gate also waits on the chart's comparison part.
  Then (same day, the mockup's "In pesos · What is that stock worth?"): Stock with no sale moved to Summary beside Money tied up, one
  height (#idle-stock now maps to Summary in DashboardSteps); Sales & stock = Sales vs Inventory + heatmap. How far off uses the mockup's
  three colours (blue above target, amber below target, red below safety stock; bar length = gap to the plan's need).
  Readability pass (same day): How fast draws only up to the latest month with data, marks the flagged Feb 2026 count grey, and keeps
  the turnover box with the reason when the month before is outside the range; Stock with no sale is now IdleStockTable (adviser G1:
  "value of inventory", Pieces on hand and Value columns, as the mockup; the served list is the top items, so Others' pieces read "—"
  unless every product is listed); bold column names and larger figures on both tables and the formula boxes.
  One line design (same day): the new charts use the shared kit (ui/lineDesign.jsx SOLID_LINE / COMPARISON_LINE / LineShade / lineDots /
  lineHoverDot, ChartZoom GRID_PROPS, 11.5px #8792A2 axis text); the Sales vs Inventory weeks-of-cover line moved onto SOLID_LINE.
  A scan of every Recharts Line/Area found no other line off the kit (the rest are shaded bands). Meaningful dots stay (flagged count
  grey, a month under the rule red), as the kit's own comment allows.
  Date range minimum removed (Kelvin, 2026-11-30): MIN_RANGE_MONTHS 6 -> 1 in DashboardLayout.jsx and SKUForecast.jsx, and
  DateFilter.jsx DEFAULT_MIN_RANGE_MONTHS 6 -> 1, so a 3-month (or 1-month) range can be picked. The adviser never asked for a
  minimum (none in the 9 Nov or 29 Nov notes); the 6 was the team's own choice of 2026-09-11 (5bcefb8).
  Sales vs Inventory chart (Kelvin, 2026-11-30, options 1 + 3): the chart fetches its own whole-range comparison (chartVersus /
  chartFull in Dashboard.jsx), so a calendar year in progress shows last year's real bars in the months after the latest sales (the
  equal-months fix had cut the overlay to Jan-Feb); the tiles keep the equal-months comparison. Months after the principal's latest
  sales are shaded and labelled "Not yet happened · sales are loaded monthly" (ReferenceArea, latestPeriod prop). Nothing generated.
  TRANSCRIPT AUDIT (2026-11-30, Group7_Consultation_Transcript_2026-11-29.pdf read in full by a subagent: about 150 adviser remarks,
  T1-T151 with timestamps). Fixed in this audit: Sales vs Inventory lede no longer compares first vs last month (T43-T46); its title
  follows the weeks view (T70-T71); Summary states the problem under its heading (T148); the forecast card says "selective modelling"
  upfront (T115); the Summary forecast highlight says what its total sums (T105). Open, outside the Dashboard: status rules on the ABC
  page / SKU Management / Reorder (T130), Reference Guide layout (T144), the model comparison on screen (T113-T116, optional per T120),
  Category Trends pieces (T143, optional); on the Dashboard: per-product movement speed (T33), forecast-vs-actual on the Dashboard card
  (T138; it exists on SKU Forecast).
  DERIVED FOR THE ADVISER (2026-11-30): (1) "Could the extra stock spoil?" (T51/T56): SSM has no per-product spoilage (bad-order
  returns are Del Monte only, no product column), so GET /dashboard shelf_life_risk splits the plan's products above SSM's rule by
  category, food = expires (Condiments, Cooking Aids, Dressings, Scratch Cooking Aids), household/personal care = keeps. THE GROUPING
  IS THE TEAM'S ASSUMPTION (Kelvin), pending SSM's shelf-life list; the card says so. Live: 20 food products above the rule, 46,312 pcs,
  P1.81M; 71 keeping products, P9.69M. (2) "What goes into a forecast" (T7/T111) on the
  Forecast tab and "What goes into the order plan" (T7) on What to order: definitions from router.py, global_model.py FEATURE_NAMES,
  calendar.py, treatments.py and lp.py. Tests: dashboard/pieces/permissions 276 passed, 1 failed (Audrey's); rehearsal + plan 8 passed.
  VISUAL EXPLAINERS (same day, Kelvin: "those are just texts"): Forecast tab: ModelMix (products per model, live 75 XGBoost+MA3 /
  25 MA3 / 15 TSB = 115) and ForecastRecipe (pick a top product: its months-of-sales track picks the model, its last 12 months of
  pieces with the 3-month average and the same month last year marked, then model values -> averaged -> calendar factor -> forecast,
  all stored model_params; served as portfolio_forecast.by_product.model_mix / .examples). What to order: OrderRecipe (pick one of the
  8 most urgent: the need stacked as demand + safety stock + rest of target, against on hand + order). The word lists fold under each.
  Side note, not investigated: a plan order can sit slightly above F + T - S (one product 44 pieces above it; likely case rounding).
  Resolved by reading the Reorder page's own method note: orders are rounded to whole cases (migration 0066), so that gap is rounding.
  OTHER PAGES TO THE REVISED BOARDS (same branch, 2026-11-30; Reorder-v2, ABC-v2, SKUManagement-v2, Forecast-v2,
  ReferenceGuide-v2). No new route; no closure file edited (rehearsal attestation passes); nothing written to the database.
  Reorder: "What each status means" card above the table (PagePieces.jsx StatusRulesCard: the three zones drawn, a plan row worked
  through, the location caveat from GET /sku's new location_caveat); the rule under every badge and on the Act now tile
  (utils/statusRules.js, tested). ABC: "What the stock labels mean" card under the stock check (a top seller worked through; GET /abc
  now serves safety_stock / target_stock with lp.view only, pieces_sold / pieces_share over the run's 12 months via backend/abc_pieces.py,
  location_caveat); the rule under each label in the table; the brand chart has "View by" (Quantity default, GET /pareto now serves
  pieces / pieces_share for Unilever; classes stay the pesos classes, D6) and a panel listing the clicked brand's products (Of brand /
  Of all, shown only when the chart's 12 months are the ABC run's). SKU Management: Top sellers "View by" (Quantity ranks the run's
  products by pieces sold, with their pesos class; Pesos is the Class A list as before). SKU Forecast: "How this product's forecast
  was made" (stored model_params: months track, model values -> averaged -> calendar -> fading/succession -> forecast), "Forecast vs
  actual, the tested months" (GET /dashboard/accuracy rows: actual and forecast lines, miss bars, WAPE, a "repeat last month" toggle
  computed on the page from the same months), and "How the model compares on this product": ONLY the model used vs the 3-month
  average (holdout_metrics_served wape / ma3_wape, one protocol). holdout_metrics_all_methods (MA3, SBA, naive) is NOT shown beside
  them: run_baseline_forecast.evaluate_sku scores those as one forecast from the split, not rolling one step, so they do not compare.
  Reference Guide: one word open at a time (grouped list, search, topic pills, "Most asked" chips, prev/next, technical details
  folded), pictures that draw rules only (ReferenceVisuals.jsx), 5 new words for this session's cards (weeks of cover in pieces,
  turnover, more than needed, shelf life, test error). Shared styles moved to components/ui/viz.css and the months track to
  ui/ModelTrack.jsx. Checked 2026-11-30 on a top seller with 38 months of sales (XGBoost + MA3): the three cards render from its stored
  figures, and its card states plainly where the model used scored above the 3-month average on its holdout. Brand pieces vs pesos share:
  KNORR 33.1% vs 24.8%, LADY'S 3.8% vs 12.2%. Not done: Category Trends pieces switch (T143, optional; no revised board).
  Checks: backend 1,435 passed, 1 failed (Audrey's class-shares rounding test, failing before); rehearsal attestation and plan
  agreement pass; frontend 307 of 310 (the 3 ForecastErrorSummaryCard environment failures, failing before); lint and build pass;
  figure provenance red only on scripts/make_demo_sales_file.py:37 (failing before).
  ABC PAGE REBUILT TO BOTH ABC BOARDS (same day, Kelvin: "not built the way it is on the mockup"; checked against the live mockup's
  project/ABC.dc.html and ABC-v2.dc.html and against local screenshots at 1440 px). Order now: eyebrow + title + "Rank by" row,
  tiles, pair (How concentrated / Do the top sellers have enough stock?, titles inside the cards, the stock card as one stacked bar
  per class: Class A by status, B and C "not checked"), "What the stock labels mean" full width (it had been put inside the right
  column, leaving the curve's card half empty), "Top 10 products by sales" (was missing), "What drives sales: brands" (board
  layout: picked brand's lede, bordered rows, product panel; a row's click also filters the table without scrolling), and
  "Where does each product rank?" (class pills in the card head; columns Rank, Product, Class, Change, Sales, Share, Running share,
  Stock status). GET /abc adds pesos_sold (12 months, mart pesos; within 0.013 pp of revenue_share over the top 15, read
  2026-11-30), rank, previous_period/tier/rank (the month-before run, same method; live: 26 class changes, 34 newly ranked vs
  Jan 2026) and pesos_basis, all for the current run's rows only: computing per old run had cost 27 queries (last_known view
  6.7 s, now 3.1 s). Reorder's status card now draws only Reorder-v2's four cells. Kept against the board, on purpose: the label
  for stock at or above target stays "Stocked enough" with "More than needed (Proposed)" beside it (D3 open with Audrey), and
  Del Monte gets the curve full width with a note, as it has no stock count. Checks: ABC/SKU/Pareto tests 75 passed with the
  rehearsal attestation; plan agreement 3 passed (run alone); frontend 310 of 310; lint and build pass.
  CONCENTRATION CURVE, presentation (same day, Kelvin): 0-100% ticks on both axes with hairline gridlines, A/B/C as tinted bands,
  both cut points marked from the served class summary (A: 81% of sales from 17% of products; A + B: 95% from 38%), the tail in
  words (C: the other 62% of products, 5% of sales), a legend (curve, equal-sales diagonal, bands), a crosshair readout by pointer
  or arrow keys (role slider), and height clamp(240px, 30cqw, 340px) so a full-width card is not flat. Frontend only. The three
  ForecastErrorSummaryCard tests fail in some runs and pass in others (307 or 310 of 310); that card is not touched here.
  Then REDRAWN to Kelvin's picture (same day): icon tile and "Share of products vs. share of sales" tag in the head, the curve
  over a soft fill, A and B callouts floating above the curve with lines to their points, the 81% / 17% / 38% values as coloured
  pills on the axes, the C callout, a legend with class dots, and three class cards (A: top 17% generate 81%; B worded "With A,
  the top 38% generate 95%", since that figure is A and B together; C: the remaining 62% make 5%). Class colours A #E4572E,
  B #7A3FD1, C #0E9AD6 passed the dataviz palette validator (the first blue tried, #2F7FE8, failed against the violet). The
  ABC pair is now one column, so this card has the row's width; narrow cards hide the callouts. Same figures as before.
  TAKEN BACK the same day (Kelvin: "the graph is so big, bring back the one before"), then, on his next ask ("put it back but
  apply the improvement to that same card"), the picture's design is IN the half-width card beside the stock check: icon tile,
  soft fill, coloured axis pills, A/B/C callouts, legend dots, three class tiles. Under 640px of card width (the laptop pair)
  the A and B callouts sit just under their points and the "share of products vs share of sales" tag is hidden; at 640px or
  more (the card alone on a row) the callouts float above the curve and the class cards lie flat, as in the picture.
  STOCK CARD TO BOARD 1 (same day, Kelvin): lede "N% of Class A is below safety stock · M% more below target", one 30px bar
  per class under "Class A / B / C" (B and C grey "Not checked: only top sellers get a target stock", as they have no plan
  levels), legend "Below safety stock · Below target · At or above target · Can't check yet", count date and plan moved into
  "How this is measured"; the hint line and "See what to order" link removed. Kept against the board: Class A's grey "Can't
  check yet" part (46% of Class A has no target stock or is not in the count). The card keeps the board's spacing at its top;
  on Kelvin's ask the two cards end level again: the stock card stretches to the curve card's height and its "How this is
  measured" sits at the bottom, level with the curve card's (the space between its legend and that fold is left empty).
  FULL AUDIT against the 29 Nov transcript (same day, end): every page read in the local app (headless Chrome, sign-in check
  stubbed on a local-only port, read only). On screen and matching: problem-first Summary, pieces first, the 3-week rule in
  pieces, how far off by product, speed as supporting (weeks of cover, turnover), money tied up, value of inventory, spoilage
  split, last-month and same-month-last-year comparisons, separate pesos and weeks views, View by on top sellers and class
  share, forecast by product and its drivers, selective modelling, per-product order, status rules (ABC, Reorder), brand drill,
  SKU Forecast forecast vs actual (12 tested months), Reference Guide. Partly: turnover not in days; December stock-up not
  explained; forecast inputs folded; forecast total not by brand; all-products model comparison off screen (Chapter 4).
  Not done: Category Trends quantity view (optional). Not code: defense question-to-screen map, IREB, Dec 6 slot.
  SKU FORECAST (same day, Kelvin: "where are the add ons"): they were there but below the tall chart card; that card now has
  "More on this product" jump links, and "Forecast vs actual" takes the 12 tested months up to the month before the stored
  forecast's (Mar 2025 - Feb 2026 today) from GET /dashboard/accuracy, whatever range the page shows (it showed 2 months on
  the calendar-year default).

CLOSE-IT-OUT RUN (2026-11-18, Kelvin's master prompt; live read only in READ ONLY transactions: no database write; plan 115 / 330,212 unchanged).
  THE BRIEF'S ERRORS. The tree was already clean and 7e75ed4 (with the 2959 pin) was already on team/kelvin-be, so item 1 had nothing to commit. "98 files a month load runs":
  98 is the import closure of the load, rollback and run_month; it over-approximates what executes (the ETL loaders, fill_missing and the apply_/build_ scripts are
  imported but not run by a load) and it OMITS the HTTP entry backend/routers/monthly_batch.py (not hashed). "27-minute re-rehearsal" is about 25 minutes.
  FSN (backend/routers/fsn.py): a month whose every row has a NULL quantity (a blank capture) was read as a zero month. Live, read-only, Unilever, window 2025-03..2026-02:
  34 product-months in 33 products. Before F/S/N 619 / 351 / 121, after 620 / 350 / 121; one product (key 736, Class A) moves Slow -> Fast, 33 products' ADI and months observed
  change. Figure e (manuscript_figures.py): Class A F/S/N 164/20/5 -> 165/19/5, B and C unchanged; FIGURES.md regenerated. The chapter's sentence "Of 1,091 products, 619 (56.7%) were
  Fast-moving" becomes 620 (56.8%): the chapter is out of scope and was NOT edited. A month with no row at all is still zero (Unilever gap rule); a blank in the last 6 months does not rescue
  a product with no other sale (stays non-moving).
  STAFF BADGE: the Reorder tab badge counts requests waiting on the plan the page shows (pendingByCycle); older-plan requests stay pending and listed, are counted apart in a note, nothing is closed.
  CATEGORY TRENDS (preview): revenue column, Trend header and each row say "sample months" when the revenue window or the fit window reaches the generated months; nothing hidden.
  CLOSURE (read in full by four reviewers; files edited => re-rehearsal): scripts/demo_session.py (resume now allowed once the next plan is written; a resume with a different file is refused),
  analytics/month_file.py (impossible dates, decimal commas, nan/inf refused with a reason; no more 502), scripts/run_baseline_forecast.py (git absent no longer stops the step; month count in the log),
  scripts/cycle_feedback.py (Philippine day), backend/marts.py (YoY blank_capture reason), backend/routers/recommendations.py (stock-count run label date compare), scripts/fill_missing.py and
  scripts/build_unilever_demo.py (refuse while a generated month is loaded), backend/routers/monthly_batch.py (a read timeout answers 504; not in the closure).
  REHEARSAL re-run on the final closure (restore of full_backup_20261117T083516Z into ssm_rehearsal on 127.0.0.1:55432; live not written): 11 of 11 steps EXACT (start 115 / 330,212;
  March 131 / 1,016,754; April 138 / 985,960; every rollback back to 115 / 330,212; crash mid-run and the refused third month exact); docs/MONTH_LOAD_REHEARSAL.json rewritten, tests/test_demo_rehearsal 5 passed.
  MEASURED on the final tree (2026-11-18): check.sh --full GREEN against live, 995 s, 13 of 13 steps (provenance, invariants 42 tests, suite 2902 passed / 18 opt-in not run / 0 failed, Chapter 4
  totals 2944 passed + 18 skipped of 2962 collected: the pin is now confirmed by a run, re-pinned 2959 -> 2962 for 3 new tests: 2962 / 2956 / 2944 / 2935; manuscript 265 statements, 193 agree, the same 72
  held; frontend 264 tests; build). Audit passes: 1 the four closure reads (about 30 findings, fixed or listed below), 2 my own diff (found two defects of my own: FSN read a no-row month as blank, and a
  docstring's numbers failed the provenance check, so the rehearsal was restarted), 3 the final run (nothing new). Not exercised against a database with a loaded month: the fill_missing and build_unilever_demo refusals.
  NOT FIXED, decisions (see the session report): expected_on from the decision date (April and May plans take every accepted order as arriving, cumulatively); Reorder page stock is the count while the
  plan uses stock_opening_v; accuracy_mart mixes data_kind and source_tag (a migration); review flags are not produced for a loaded month; treatments.py reads blanks as 0 (moves forecasts);
  no database lock between two writers; free storage unread.

MASTER FIX-AND-AUDIT SWEEP (2026-11-18, Kelvin's brief; live read only, READ ONLY transactions: no database write; plan 115 / 330,212 unchanged;
  no file of the month-load closure edited, so docs/MONTH_LOAD_REHEARSAL.json stays valid). The tree was committed first (5efd0dc, pushed to team/kelvin-be).
  FIXED. (1) Sign-in lockout: per email 5 -> 10, per network 20 -> 100 failures in 15 minutes (backend/login_limiter.py; the 15-minute lock and the refusal of a
  correct password during it are unchanged, by design: a correct password that got through would tell a guesser which attempt was right). The 429 now names its cause:
  "Sign-in is paused on this network after too many failed attempts from it, which may not have been yours" / "Too many failed attempts on this account"
  (LoginLimiter.locked() reports which limit holds). The forgot-password flood guard keeps its own 5 / 20 (MAX_RESET_REQUESTS_PER_*). The audit-log write budget stays
  100 per window. Team-set (Kelvin, 2026-11-18), not measured. (2) Class A: the three counts answer three questions and now say so: SKU Management = who is in each
  principal's latest monthly run (190 = 189 Unilever SKUs + 1 Del Monte category, split in its tooltip), the ABC page the same list, the Dashboard ring the range's own
  ranking (177 under All principals, Mar 2025 - Feb 2026), now with a line on the ring card. (3) Rollback vs audit log: the Audit page says entries stay and describe
  decisions a rollback undid; the "Month Rolled Back" entry says so too. (4) Server restart mid-load: the Data Management panel says the server stopped following the
  job (or that the month's sales are in but its plan is not) and where the exit is, instead of showing nothing. (5) Sidebar light: GET /status?db=1 runs SELECT 1 (cached
  15 s) and the light reads DATABASE OFFLINE when it fails; plain /status stays database-free for the login wake check. (6) Pinned: mean MASE and mean R2 beside the
  medians, each also without SKU 68763994, all populations and windows (docs/EVALUATION_METRICS.*). Existing pinned figures did not move.
  AUDITS (three passes, see the session report). Found and fixed outside the closure: "62 of 115 ... the other 53 get less" now says "the same or less" (5 zero-forecast
  SKUs have target 0); Dashboard preview range Jan 2021 - Dec 2022 no longer reads "nothing to show" over labelled back-cast; Category Trends no longer says "all real"
  for a fit that uses sample months; the ABC range page no longer blanks on a range or principal change; the comparison strip uses the preview floor; a UTC timestamp's
  first ten characters (plan run day, forecast run day, closed-on day, preview built-on day) now name the Philippine day (formatDate.philippineDay); decision, approval and
  request timestamps are aware UTC instead of naive. Timezone: nothing asks the clock what "this month" is (every month comes from the data); tests/test_clock_reads.py fails on a
  new reader of the date clock and lists why each existing one is safe (live session time zone read: UTC; no timestamp-without-time-zone column in public).
  MEASURED on the final tree (2026-11-18): check.sh --full against live, 961 s: 12 of 13 steps PASS (provenance, invariants 42 tests in 10 files, suite 2899 passed /
  18 skipped (opt-in, not run) / 0 failed, manuscript 265 statements with 193 agreeing and the same 72 held, frontend 263 tests, build); the 13th, the Chapter 4 test totals,
  FAILED only because the pin read 2945 collected and the run collected 2959 (14 new tests): re-pinned by hand to 2959 / 2953 / 2941 / 2932 in docs/CHAPTER4_CODE_FIGURES.json,
  `pytest --collect-only` reads 2959 and chapter_figures --verify passes, but that one step was NOT re-run end to end. Pinned evaluation figures: 180 (144 before; the 36 new
  are the means), all equal live. Three audit passes, a fourth was not run as a separate pass (its checks are the full run above).
  NOT FIXED, with reasons: inside the closure (recommendations.py: accepted quantity 0 or any size, Accept not pinning the quantity seen, naive decided_at; expected_receipts.py:
  expected_on from the UTC date); policy comparison "peak" uses T_i as the stock after a delivery, which flips the "rule read as a peak" sign on another reading (a decision);
  FSN reads a blank capture as 0 and Del Monte FSN rests on 6 observed months (no page calls it; manuscript figure e reads it, so a change would move a verified figure);
  staff requests are not closed when an LP re-run supersedes their cycle (a decision; since 2026-12-04 the Reorder page's requests tab shows such a request as "Replaced by a newer plan", out of Pending, Approve disabled, frontend only: reorderRequests.madeOnEarlierPlan); abc.py counts every row carried forward under All principals (API only);
  a failed ABC refetch keeps old rows under new labels (not reproduced); weeks-of-stock chart basis (pesos at purchase vs selling price) undisclosed in its tooltip;
  verdict thresholds in kpiMath.js and the Dashboard have no named origin.

SCENARIO AND LOGIC AUDIT (2026-11-18, Kelvin's brief; four read-only trace agents, findings re-read in code before use; no live write: live read only in the
  invariants' READ ONLY transactions; plan 115 / 330,212 unchanged; no file of the month-load closure edited, tests/test_demo_rehearsal passes, so no re-rehearsal).
  FIXED (outside the closure). (1) Dashboard quick range "2023" (any Unilever range starting before Jan 2024): /dashboard/class-changes compared with 2022, ranked
  from nothing, and said every top seller "entered" from 0; it now answers blocked_reason "No comparison ..." when the compare window starts before the principal's
  first real month (dashboard_range.py; live 2025 range unchanged, 167 / 161 / 44). (2) /dashboard/yoy: a prior window wholly before the data now carries
  prior_pesos_reason "before_data_began" and the class list prints "No data a year earlier", not "new" (ClassProductsModal.jsx). (3) PeriodContextStrip no longer says
  "compared with Jan 2022 - Dec 2022". (4) Reorder banner: a pending row that orders nothing is counted apart ("N order nothing, so need no decision"), not as "not decided"
  (decisionCounts.js + test); the Total Suggested Order tooltip says decided rows stay in the total. (5) Login matches the e-mail without regard to case, like register and
  forgot-password (auth.py + test); a non-JSON 5xx at sign-in no longer says "Check your email and password" (auth.js). (6) SKU Forecast's browser MA3 no longer averages a blank-capture month as 0.
  NOT FIXED at the time, decisions in the session report (the lockout thresholds, /status and the Class A labels were fixed later the same day: see the sweep above): accepted quantity 0 or any size
  (recommendations.py is in the closure); Accept does not pin the quantity the planner saw (closure);
  (a load killed by a server restart now says so on the page; the admin rollback is still the exit). CHECKED, no defect: two planners on one row (row lock + guarded UPDATE), double submit, cache after a write,
  staff reaching URLs (every route gated server-side), self-demotion and last admin, deep link when signed out, the rollback dialog (it does warn about accounts and permissions).
  MEASURED: tests/backend test_dashboard_range 27 passed, test_auth + test_mfa + test_accounts 140 passed, frontend 261 tests, build OK, figure_provenance GREEN,
  tests/invariants test_i every GET route on live (read only) passed. The full check.sh --full was NOT run.

DEMO RUNS 10-12 (2026-11-17, Kelvin's brief; live read in READ ONLY transactions, nothing written or removed).
  WHAT THEY ARE. Three demo.run rows labelled demonstration_unilever, the same generator digest (b7b5d938...). 10: written
  2026-10-16 08:57 UTC by scripts/build_unilever_demo --write --replace; its order plan is 96 rows all 0 (the CBC false-Infeasible
  of 136529e, scripts/run_lp.py refuse_empty_demo_plan docstring). 11: 2026-10-20 13:23 UTC, notes.cloned_from_run 10, by
  `run_lp --source demo --principal unilever --write --new-run` (added in 4a8d389, committed the same minute): sales, back-cast
  exclusions and forecast copied unchanged (EXCEPT ALL = 0 rows), a new plan of 106 rows, 300,556.74 pieces. 12: 14:00 UTC,
  cloned from 11 the same way after the freeze package (090bba8), 106 rows, 301,979.21 pieces, 9 plan rows differ from 11.
  NOT A LOAD OR A ROLLBACK. All three predate the month-load mechanism (2026-11-06); run_month calls run_lp without --source demo;
  the rollback point copies schema demo and resets its sequences, and refuses unless every table fingerprints as before; live
  holds no demo_revert_* schema; demo.run's id sequence stands at 12 (nothing inserted and removed since). A load and rollback
  adds no fourth run. Only `run_lp ... --new-run` would; build_unilever_demo --replace deletes ONE row of its label (fetchone).
  READERS. Every reader takes the newest Unilever run (backend/demo_data.py:60, data_mode.py:115, marts.py:115 and 226), so
  10 and 11 are served by nothing. Removing them would cascade (ON DELETE CASCADE) to 12,740 sales, 360 forecast, 202 plan and
  246 back-cast-exclusion rows; tests/invariants/test_g reads docs/DEMO_DATA.md's "10, 11, 12 (each)" row, which would have to
  change with it. Not removed: a live write, not asked.

FIGURE PROVENANCE (2026-11-17, Kelvin's brief; live read only, READ ONLY transactions: no database write; plan 115 / 330,212 unchanged).
  THE CHECK. scripts/figure_provenance.py --verify (check.sh, both modes; no database) over docs/FIGURE_PROVENANCE.json: all 2,383
  tracked files classed (current, code, record, generated, data, fixture, manuscript); every figure in a current file or a code comment
  dated, read by a named test or constant, a definition, a ledger non-claim, or marked UNTRACEABLE (settle: ...). How to add a figure,
  the limits, and the sweep: docs/FIGURE_PROVENANCE.md. Ledger: 40 rules, 34 checked, 74 not_claims, 33 ledger-side dates (files in the
  month-load closure, not edited, so docs/MONTH_LOAD_REHEARSAL.json stays valid). tests/test_figure_provenance.py (12) tests the check.
  scripts.manuscript_figures --verify now FAILS when the committed reports/figures/FIGURES.md or the tables file is not what the code
  writes from live (it discarded them before; FIGURES.md had stayed at 2026-11-13). Six new live tests in test_g: the blank captures and
  Unilever gap months (CLAUDE.md, DEMO_DATA), the governance inventory counts, DEMO_DATA's demo rows / stock / order plan, the runbooks'
  51 pinned figures, chapter_figures' 326,491 before rounding, accuracy_as_served's run-5 38.72%.
  THE BRIEF'S THREE. "about 40%": no stored Tier A run gives it: replaced by the computed 33.2% over 222 (run 21). "35.49%": stored
  run 11's median product WAPE, replaced the same way. 32.00% / 36.43%: run 21's rows on Σ|f−a| ÷ Σ|a| (local/q9.py), now named in
  place. MASE 0.871 vs 0.901: one forecast (run 16), two scales (fixed 2023-01..2025-08, 270 products, exact on live; the change before
  the window, 188, 0.904 on live: 0.003 unresolved). The earlier sweep had listed all three as unresolved; it had not missed them.
  FIXED. DEMO_DATA's Unilever demo row (run 8, 24,906 / 12,816: live holds runs 10-12, 4,786 / 1,584 each); MONTHLY_LOAD_PROCEDURE's
  "51 pinned figures read frozen rows"; RENDER_SETUP's "21 files" (98); README's "about 10 min"; fig q's axis (PHP 38.2 M -> 43.8 M);
  fig p's suggested sentence (749 of 4,370, PHP 38,187,551 -> 852, PHP 43,767,343); figure sources still naming frozen files; the basis
  of four held checks (values and counts unchanged: 265 / 193 / 72). LABELLED: 106 records, LOCAL_DEMO_RUNBOOK, BASELINE_FORECAST_RUN
  (it is 2026-10-21's forecast, not live's), 69 code comment lines. UNTRACEABLE: the 72-hour breach rule in DATA_GOVERNANCE.
  Chapter 4 test totals re-pinned for the 18 new tests (2921 -> 2939 clean clone, 2927 -> 2945 with real data); nothing else moved.
  MEASURED on the final tree: check.sh --full GREEN against live, 847 s, 13 of 13 steps (provenance 82 s inside the run, about 7 s
  alone); suite 2927 passed, 18 opt-in not run, 0 failed of 2945; manuscript 265 / 193 / 72 held unchanged; frontend 260 tests from 24
  files; build OK. Negative test: a tampered FIGURES.md fails manuscript_figures --verify. The four new files are untracked (no commit
  asked at the time; committed with this sweep 2026-11-17); scanned directly, they have no residue. docs/MONTH_LOAD_REHEARSAL.json still valid (no closure file edited).

THE SIX EVALUATION METRICS ARE PINNED AND CHECKED AGAINST LIVE (2026-11-17, Kelvin's brief; live read only, in READ ONLY
  transactions: no database write; plan 115 / 330,212 unchanged).
  THE SET. docs/EVALUATION_METRICS.json (+ .md, its rendering), written by `python -m scripts.evaluation_metrics --write`: MAE, RMSE,
  WAPE, MAPE, MASE, R² x forecastable / order plan / all scored x Mar 2025-Feb 2026 / Jan 2024-Feb 2026, each with its products and
  product-months and its definition; mart.accuracy_mart run 21 (DEFAULT_BACKTEST_LABEL), Unilever, actual = max(net, 0) for every
  metric. Mar 2025-Feb 2026: forecastable 179 / 1,647: MAE 3,881.6, RMSE 11,855.5, WAPE 29.38%, MAPE 32.42%, MASE 0.722 (145),
  R² 0.272 (161); order plan 100 / 1,010: 3,351.5, 9,019.6, 28.17%, 27.21%, 0.626 (83), 0.331 (96); all scored 233 / 2,052: 3,898.1,
  11,551.3, 31.95%, 38.70% (218), 0.718 (190), 0.299 (203). Jan 2024-Feb 2026 in the .md. MASE here is the backtest's (scale = the
  product's naive month-to-month change before the window), not the stored entry-test MASE (115 of 175, median 0.755). R² benchmarks
  month t against the product's mean over the months BEFORE t. The recon's in-window R² (each product against the mean of the scored
  months themselves, median -0.03) is a hindsight benchmark: computed nowhere in the repo (tests/test_evaluation_metrics.py fails if
  the benchmark reads month t or later), labelled as such in the two git-ignored scratch folders that hold it.
  THE CHECK. `--verify` recomputes from live and FAILS on any figure or count that differs, a changed definition, a different run or
  plan (cycle, LP run), a hand-edited .md, the full-span all-scored WAPE not equal to the published headline (28.866153988%: same 4,370
  rows), or live not read (exit 3). scripts/check.sh runs it in --fast and --full. tests/invariants/test_j_evaluation_metrics.py runs
  it and holds the error card's served figures equal to the pinned cell of the same population (pooled WAPE / all scored 233; MAPE /
  forecastable 179; every-product MAPE / all scored 218; planned line / order plan 100).
  CARD AND LABELS. Near-zero MAE / RMSE now count a net-negative month as 0 sold like the WAPE beside them: 4,280 / 10,696 -> 4,241 /
  10,676 (39 products, 368 months, 42 net-negative). The card line says "those 39 only", the pooled WAPE "near-zero ones included",
  the entry test "forecast products with a MASE"; the pooled WAPE's label no longer shares "typical product" with the MAPE. Every
  other place a metric is stated, yes or no per figure, and what was fixed: docs/EVALUATION_METRICS_INVENTORY_2026-11-17.md.
  MONTH-LOAD GATE. backend/marts.py is in the load's hashed closure, so the rehearsal was re-run (restore of
  full_backup_20261117T083516Z into ssm_rehearsal on 127.0.0.1:55432; live not written): 11 of 11 steps EXACT, March 131 / 1,016,754,
  April 138 / 985,960, every rollback back to the start; docs/MONTH_LOAD_REHEARSAL.json rewritten.
  MEASURED on the final tree: check.sh --full GREEN against live, 719 s, 12 of 12 steps (the new one: 144 pinned figures equal live);
  invariants 36 passed (10 files); suite 2873 passed, 18 opt-in not run, 0 failed; Chapter 4 totals re-pinned 2915 -> 2927 collected
  (12 new tests); manuscript 265 statements, 193 agree, the same 72 held; frontend 260 tests from 24 files; build OK.

FINAL SWEEP (2026-11-17, Kelvin's brief; read side only on live: no live write, plan 115 / 330,212 unchanged; backup of live
  backups/full_backup_20261117T083516Z, read-only, PASS, for the rehearsal below).
  DEFECTS FIXED. Dashboard reorder preview read the decided quantity as NULL (select_one without `present`), so after an accept at
  another quantity Dashboard and Reorder disagreed; its test passed because the fake returned decided_q_i whatever the SQL said
  (fake now honours the SQL; the test fails on the old code). Dashboard's forecast counts and latest-forecast date took every
  principal's latest (now the scope's / Unilever's). Decision, approval and request routes found "the current cycle" without the
  plan-status rule. Not-planned rows read a missing sales window as 0. marts.flow_by_period: a NULL real row wiped the period's sum.
  segment.py's "as of 2026-02" now read from sku_traits. Del Monte FSN window crossed the 2025 regrouping (now cut at 2025-01;
  no page calls it). Del Monte category projection over uncollected months now refused (none was available: 6 months < 12).
  Frontend: Category Trends pop-up drew an uncollected month as PHP 0; the order tooltip printed "- 0 in stock" for NO DATA rows;
  Data Management hid every /batch/status failure as "not available"; the rollback-failure banner said "Nothing was changed" though
  the restore commits before the plan/pins checks; the rollback dialog did not say accounts, passwords, MFA and permissions go back
  too; live loads could choose calendar factor off (backend now refuses it live, 422). Live job logs and job state said "practice".
  scripts/demo_session.py: the waiting-order accept query lacked the principal and lp_run_key filters of the count; its refusal
  pointed at a stock-count upload the page cannot do. /health now names the Render commit (RENDER_GIT_COMMIT).
  CHECKS THAT COULD NOT FAIL, FIXED. manuscript_figures h-k read the committed snapshot CSVs (now live_inputs: the stored as-served
  runs, the demand view, the latest Unilever forecast, mart.error_decomposition_row; same 72 held, values unchanged);
  snapshot_published_figures --verify returned 0 when live could not be read (now 3); manuscript api_get ran routes outside a
  read-only transaction; demo_rehearsal.FILES hashed 21 of the 98 files a load runs (now the computed import closure) and nothing
  failed when the attestation went stale (tests/test_demo_rehearsal now fails); no check ran most routes' SQL on Postgres
  (tests/invariants/test_i: every GET route on live: 48 asked, 4 /batch excused, 52 in all; plus the six _Real views' definitions on live);
  npm test exits 0 on "tests 0" (check.sh now passes every file by name and fails on 0); an invariant file collecting nothing passed
  --fast (check_helpers every-file); check.sh never said which database it read (now in its first and last line); the gzip-order
  test compared source positions; two data-driven loops passed on an empty list.
  MONTH-LOAD REHEARSAL re-run on the widened hash (98 files): restore of full_backup_20261117T083516Z into ssm_rehearsal
  (127.0.0.1:55432), all 11 steps EXACT (start 115 / 330,212; March 131 / 1,016,754; April 138 / 985,960; every rollback back to
  115 / 330,212 with the 51 pins reproducing; crash mid-run and the refused third month exact); docs/MONTH_LOAD_REHEARSAL.json rewritten.
  MEASURED on the final tree: check.sh --full GREEN against live, 745 s: invariants 34 of 34 (9 files, each ran), suite 2863 passed,
  18 opt-in not run, 0 failed; Chapter 4 totals re-pinned 2901 -> 2915 collected (the 14 new tests; no other pinned figure moved);
  manuscript 265 statements, 193 agree, the same 72 held with live's values unchanged; frontend 260 tests from 24 files; build OK.
  STALE DOCS: dated-record banners on BACKEND_GUIDE, SUPABASE_SETUP, DATABASE_ARCHITECTURE, COVERAGE_MAP, ROADMAP,
  Context-from-the-data-side; LIMITATIONS item 1 (0067 applied 2026-10-23); CLAUDE.md and the runbook said the oldest rollback point
  is released before a third load (code: after it loads).

ERROR CARD AFTER MARCH, MEASURED (2026-11-17, recon; read-only: ssm_rehearsal on 127.0.0.1:55432, the restored copy with March loaded
  (cycle 2026-04, 131 / 1,016,754), every connection default_transaction_read_only, the whole app in-process on 7355b6f, no sign-in row written; no live access).
  Range Mar 2025-Feb 2026 after March: WAPEs and MAPEs equal live's (8.5 / 32.0 / 32.4 (31.8) / 38.7, near-zero 39, MAE 4,280, RMSE 10,696). Order-plan line:
  28.7% over 105 of 131 (Apr 2026 plan, the copy's LP run 11; 14 near-zero, 12 not scored). MASE: entry_test withheld (passed/scored/median null).
  The defect this recon found (RangeCards.jsx:527 and :565 called entry.median_mase.toFixed on that withheld entry, so the SKU Forecast page fell to its
  error boundary after a month load) is FIXED: entry below.

ERROR CARD RENDERS A WITHHELD ANSWER; ACCURACY QUERIES FILTER THE PRINCIPAL (2026-11-17, Kelvin's brief; read side only: no database write; plan 115 / 330,212).
  CARD. RangeCards.jsx ForecastErrorSummaryCard: every figure on both lines goes through a guard (onePct, formatCount, wholeCount, decimals), and the MASE
  entry test has three states (entryTestState): figures; withheld (the line reads "MASE, plan entry test on the latest forecast, not this range: withheld",
  the "?" gives the answer's own reason); empty (—). The order-plan line guards its counts and its "Of the other N" sentence. InfoTip renders in place when
  there is no document (server render), so the card can be rendered in a test. frontend/src/components/ForecastErrorSummaryCard.test.js renders the card
  (Vite SSR + react-dom/server) against a full, a withheld and an empty answer: fails on 7355b6f's card (toFixed of null), passes now. check.sh --full now
  runs the frontend unit tests (npm test); no step ran them before.
  PRINCIPAL. backend/marts.accuracy_rows_query (both branches, and the month and run choice inside it) filters product_dimension.principal =
  ACCURACY_PRINCIPAL ('unilever'); accuracy_summary_query inherits it. coverage on GET /dashboard/accuracy and GET /dashboard forecast_accuracy comes from
  the scored rows (marts.accuracy_coverage over the mart's principal column), no longer written in by the routes ([] for an empty range). The MASE entry test
  (dashboard._forecast_counts_query) takes Unilever's own latest forecast date and rows; before, every principal's latest date. Live, read-only: all 88,809
  mart.accuracy_mart rows and all 189 forecast_result rows are Unilever. Before/after on live, 5 ranges x (default + 22 runs) = 115 combinations: every
  summary (both paths), category row, product row (hash) and the entry test identical; the only difference is the new coverage field.
  Chapter 4 pins re-pinned for 6 new backend tests (2895 -> 2901 collected with real data; 2889 -> 2895 clean clone).

CATEGORY WAPE ON THE CARD'S RULE, ONE DECIMAL ON THE CARD LINE (2026-11-17, second brief; read side only: no database write; plan 115 / 330,212).
  backend/marts.accuracy_by_category: wape_pieces = wape_abs_miss_pieces / wape_actual_pieces (net-negative month = 0 sold, POOLED_WAPE_RULE,
  wape_pieces_rule in each row); raw sums unchanged. Live, read-only, Mar 2025-Feb 2026, before -> after: COOKING AIDS 31.79 -> 31.61%,
  FABRIC ENHANCERS 43.95 -> 43.70, HAIR CARE 36.19 -> 36.15, CONDIMENTS 26.67 -> 26.66, ORAL CARE 37.17 -> 37.15; the other four unchanged
  (SCRATCH COOKING AIDS has no sales there: null). The frontend does not render this field (the category table shows pieces and pesos).
  RangeCards.jsx: both WAPEs on the card line show one decimal like the MAPEs (8.5% and 32.0% on Mar 2025-Feb 2026; were 9% and 32%).
  docs/DEPLOY_AND_TEST_2026-11-13.md row 6 rewritten to the card line as read from live; the other rows' code and data have not changed.
  check.sh --optin run once after this (seed full_backup_20261102T170343Z on 127.0.0.1:55432): 18 of 18 passed, guard refused 0, torn down.

ONE RULE FOR THE POOLED WAPE, AND THE SEED'S PLAN NAMED AS THE SEED'S (2026-11-17, Kelvin's brief; read side only: no database write, no
  forecast, order or plan change; plan 115 / 330,212).
  POOLED WAPE. The card's pooled product WAPE (typical_product_weighted, wape_pieces, and each month's wape_pieces) now counts a
  net-negative month as 0 sold, the rule of scripts/accuracy_as_served.py and the manuscript (backend/marts.POOLED_WAPE_RULE; the two
  sums it divides are in the answer, wape_abs_miss_pieces / wape_actual_pieces; the raw sums beside them are unchanged). Live, read-only,
  before -> after: Mar 2025-Feb 2026 32.04% -> 31.95% (78 net-negative product-months of 2,052; the card shows 32% both ways);
  Sep 2025-Feb 2026 36.53% -> 36.33% (59 of 1,078; 37% -> 36% on the card); 2024-01..2025-08 27.25% -> 27.24% (137 of 3,292; 27%).
  Company total, median, MAPE, pesos and pieces totals did not move. accuracy_by_category's per-category wape_pieces (level=category)
  is on the same rule since the entry above.
  THE SEED'S PLAN. scripts/rollover_scratch_test.py pins no plan any more: check 6 reads the plan of the database it runs on before and
  holds it equal after (it never runs on live; scripts/optin_guard.py). scripts/optin_run.py keeps (109, 435988.0), named as what it is:
  the plan inside the seed backup full_backup_20261102T170343Z (lp_run 6), pinned on purpose to identify the seed, never the live plan;
  it hands that figure to the rollover test. `check.sh --optin` was NOT re-run after this edit (see the session report). Other
  current-tense "109 / 435,988" fixed: ARCHITECTURE.md DEC-42 and DEC-45 ("the plan invariant"), docs/MONTHLY_BATCH_REVIEW.md,
  docs/MONTHLY_LOAD_PROCEDURE.md, a comment in ReorderRecommendations.jsx (51 of 115 order 0). Left as dated records: docs/TEST_PLAN.md
  (the run at 4a80d41), docs/LOCAL_DEMO_RUNBOOK.md (it restores that same backup), KNOWN_ISSUES A12/A13, the CH4-5 edit files.

BACKEND FINISH (2026-11-16, Kelvin's brief; read side and checks only: no database write, no forecast, order or plan change; plan 115 / 330,212).
  THE PLANNED-PRODUCTS LINE. The error card's MAPE is over every scored Tier A product; the plan orders for 115. The card now carries the
  plan's own line (backend/marts.planned_products_block, mape.planned_products; frontend RangeCards.jsx .fc-plan-line): the headline's
  measure, near-zero treatment and window, on the products with a row in the current cycle's plan. Live, Mar 2025-Feb 2026: 27.2% over 100
  of the 115 products of the March 2026 plan (lp_run 10), against 32.4% over all 179; mean 30.7%, 0 at 100%+; of the other 15, 14 have a
  near-zero month and 1 has no scored month in the window. Sep 2025-Feb 2026: 27.2% over 100 (12 near-zero, 3 not scored); 2024-01..2025-08:
  29.1% over 87 (8, 20). Backtest errors on past months, not the plan's quantities. No other card figure moved.
  THE 233. The two WAPEs are over all 233 scored products, the MAPE figures over the 218 that sold in the window (179 + 39 near-zero); the 15
  others sold nothing there. The card line did not say 233; it does now, and the tooltip says why 233 and 218 differ.
  THE HEADLINE WAPE IS TIED TO LIVE. Its as-served backtest rows ARE stored: mart.accuracy_mart runs 20 and 21 (labels of
  scripts.accuracy_as_served.AS_SERVED_RUNS), 4,370 rows each, the frozen file's product-months and forecasts to 6e-11. The one difference
  is a scoring rule: as-served counts a net-negative month as 0 sold, the mart keeps the raw net quantity (196 rows of each run).
  snapshot_published_figures.live_headline applies it and --verify now compares all 51 pinned figures to live (37 before) and fails on a
  figure live cannot give.
  CONSTANTS AGAINST LIVE. tests/invariants/test_g_constants_match_live.py (check.sh --fast): CLAUDE.md's numeric gate (rows, pieces, lp_run),
  manuscript_figures.PLAN_TOTALS / TIER_B_URGENCY / TIER_B_CATEGORY (every cell of Tables 4.2.19 and 4.2.20), this file's plan note, next
  migration and forecast figures, CLAUDE.md's Tier A count and calendar range. `python -m scripts.manuscript_figures --verify` (check.sh
  --full; read-only, writes nothing in the repository): 265 manuscript statements against live, 193 agree, 72 disagree and are on record in
  docs/MANUSCRIPT_HELD_CHECKS.json (figures h, i, j, k, l, o, p, q; NOT passed: the chapter text and live differ there). A new, moved or
  settled disagreement fails.
  THE PATH LIVE SERVES. tests/backend/test_recommendations.py ran only the per-request joins (a fake session is never asked for the mart).
  Its response-level tests now run on both paths (`served`), A13's test is behavioural on both, and the fake applies the row query's cycle
  clause. tests/invariants/test_f_reorder_served_path.py runs the real SQL on live: live serves the mart; mart = joins field by field for the
  plan and for cycle=all over the plan's cycle; cycle=all flags exactly the rows the plan clauses leave out (row 4 and the 179 of earlier
  cycles); /sku, /abc and /inventory/current show a target for the plan's 115 products and no others (was a source-text search,
  test_every_plan_read_uses_the_plan_statuses). tests/invariants/test_h_error_card_populations.py recomputes the planned line by SQL.
  SWEEP. Stale literals fixed: "MASE 109 of 175" in snapshot_published_figures --march-impact and in figure k's source line (the pin holds
  115); the card's "included:38.7%" (missing space). The two items reported here on 2026-11-16 as not changed are closed below (ONE RULE).

SMALL FIXES (2026-11-16): log lines no longer carry an e-mail address in full (backend/error_redaction.mask_email: 5 calls, 2 of them multi-line in routers/auth.py; the
  secret-redaction test now reads whole calls with ast, so a split call is seen); tests/test_published_snapshot / scripts.snapshot_published_figures --verify now also compares the
  pinned MASE and error-decomposition figures (37) and the actuals version to live and FAILS on divergence (the headline WAPE was left on frozen rows that day on the belief that its backtest rows are not in the
  database; they are, and it is compared to live too: BACKEND FINISH below); CLAUDE.md route count corrected to 95. Plan unchanged 115 / 330,212.

THE CALENDAR ADJUSTMENT UNDER AN OUT-OF-SAMPLE PROTOCOL (2026-11-16, recon only: no database write, nothing applied; plan still 115 / 330,212). Protocol
  committed first (docs/CALENDAR_SELECTION_PROTOCOL_2026-11-16.md, sha256 27ae3eef...); report docs/CALENDAR_SELECTION_2026-11-16.md. NOTHING BEATS LIVE: choose-on-past,
  test-on-next pooled WAPE 31.85% against 31.93% for the live settings in the panel (the panel applies the factor before succession and fading, so this is not the card's live 31.95%) and none 33.39% (2025-03..2026-02). Shrink 0.5 survives out of sample (flat 0.4-0.8). No grain is right
  throughout; March is the open case (company 1.136 / 1.169, product median 0.906 / 1.033; live moves March 2025 -13.9% -> -15.6%). The December rule is 31.8% of
  the factor's gain and cannot be tested out of sample (first honest test: December 2026). March 2026 has two usable earlier years, not three. Seasonal-naive blend fails.

THE STOCK-LIMITED FLAG AND THE MAPE BASIS (APPLIED 2026-11-15 at read time, no database write; recon 2026-11-13). Label: backend/stock_signal
  RULE = "absent_at_close": a product-month is possibly stock-limited when the product is missing from the month-end count (unknown with no
  count or a possibly partial one). Was mart.accuracy_mart.possibly_stock_limited (0043/0050, 3226cc4 Part 0.1; opening or closing count 0,
  or below 1 week of the 12-month average), which fired on 59.6% of Tier A product-months and whose "below 1 week" branch sold 0.93x vs
  0.94-0.95x unflagged (no threshold 0.1-4 weeks separates them); the stored column is untouched and CURRENT_RULE stays selectable.
  Card: 1,169 / 538 / 2,066 flagged product-months -> 257 / 149 / 559 (Mar 2025-Feb 2026 / Sep 2025-Feb 2026 / 2024-01..2025-08).
  MAPE: the HEADLINE is Chapter 3's measure with no month set apart: 38.7% / 40.7% / 37.9%. Beside it, labelled as what it does, the same
  leaving out the stock-limited months: 36.7% / 39.8% / 33.6% (mape.stock_limited_variant). Until 2026-11-15 the card's single MAPE
  (34.0% / 35.2% / 32.8%) set apart a zero opening OR closing count and said "as Chapter 3 defines it" (from ae196dc via 163b42f, no
  decision on record): that wording and figure are gone. PERFECT-AVERAGE FLOOR (scripts/mape_floor.py; each product forecast with its own
  true mean over the window, scored with the card's own MAPE on the card's own rows; an oracle): Chapter 3 basis 37.4% / 36.5% / 36.9%
  against the headline 38.7 / 40.7 / 37.9; stock-limited basis, level over all months 36.5 / 35.0 / 33.2, level over the months that
  count 35.5 / 33.6 / 29.9, against the variant 36.7 / 39.8 / 33.6. A mean is not the MAPE-optimal constant, so it is the floor for a
  perfect average only. WAPE, the plan, every breakdown and every pinned chapter figure: unchanged (read through the card's own route).
  Old/new for each figure: docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md section 9 and 9.1.

THE NEAR-ZERO FLAG (2026-11-15, read side only: no forecast, order, plan or database row changed; plan still 115 / 330,212). The card's
  mean MAPE was 1,057% (median 38.7%) on Mar 2025-Feb 2026 because 46 product-months where a product sold under 5% of its usual level carry
  94% of the percentage errors (38 are the first month of a collapse). backend/marts.NEAR_ZERO_SHARE = 5%: such a product is labelled, counted
  and scored on MAE / RMSE (pieces); the card's headline MAPE is the forecastable products', with the every-product MAPE in the tooltip.
  Default range: 39 flagged products (368 months, MAE 4,280, RMSE 10,696 pieces on raw net pieces; 4,241 / 10,676 since 2026-11-17, a net-negative month counting as 0 sold); 179 forecastable: mean 51.7%, median 32.4%, 36 at 50%+,
  15 at 100%+. Planned products: mean 30.7%, median 27.2%, 0 at 100%+. Variant leaving out stock-limited months: 31.8%. Windows, 2% / 10%
  sensitivity, the worst-50 causes: docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md 9.2 (names in git-ignored local/WORST_50_2026-11-15.md).
  A launch-handover forecast fix was tested and does NOT hold (WAPE worse in all windows); not applied. scripts/mape_floor.py floors on the
  forecastable set: 32.0 / 32.5 / 27.0.

THE 2 MARCH 2026 COUNT (recon, 2026-11-13; read only, nothing changed). The count the live plan opens on (Unilever, period 2026-02,
  PHP 46,576,778.51) is NOT shown to be wrong. Per product against 3 Feb (PHP 24.34M) and 6 Apr (PHP 22.70M): 0 duplicate rows, 1 file;
  price effect PHP 0.07M of the +PHP 22.24M (23 products changed price); 4 products whose cases jump by about their pack size
  (PHP 0.29M); 106 products new to the count (PHP 2.03M); the rest, PHP 20.43M, is more cases on unchanged prices, spread over 177
  products above twice both neighbours (top 25 carry 51% of the excess: Surf 288x65g, Knorr Singles 48(12+2), Sunsilk (11+1)
  sachets, mostly promo bundles near 0 -> hundreds of cases -> near 0). Those top 15 products reach the same peak every few
  months (7,963 cases on 2 Mar vs 8,744 Dec 2024, 7,703 Jan 2025, 7,074-7,320 Jun-Jul 2025, 6,270 Dec 2025): a load-in, as the
  2026-10-03 balance check found (two-month balance 0.98x sales, normal). 6 Apr is an ordinary trough, not the anomaly; 3 Feb is
  itself low (0.59x its neighbours). Not provable without Unilever's Feb-Mar 2026 delivery invoices for the Ilocos warehouse (SSM).
  The plan's 115 products open on 2,277,933 pcs (620,403 at 3 Feb, 772,433 at 6 Apr); were the count overstated, their requirement
  would be 1.40-1.47M pcs (the pinned Chapter 4 dependence figures), capped by the 1,307,963-pc allocation. Other out-of-line counts:
  2025-05 partial (404 products), 2026-01 low; no plan rests on them (every lp_run is cycle 2026-03) and no reported accuracy figure
  reads a count (only the stock-limited flags, shown on the error card and product chart). Per-product evidence kept out of git.

DEPLOY + FIXES (2026-11-13, Kelvin's brief "finish the fix and make it deployable"; LP unchanged by decision, its descriptions changed).
  The non-restore of the calendar-grain apply is confirmed: apply_calendar_grain.measure with the committed byte-ordered _md5, live vs
  ssm_grain, every result key EQUAL; ledger differs by 0079 only; definitions/privileges differ copy-vs-live as before the apply.
  0080 (live): run 20's label ends ", calendar factor not applied" (it applies no factor: same forecasts as run 15); the twin lookup
  (backend/marts.unadjusted_twin_query, forecast_bias_diagnosis) prefers that label, falls back to the bare one (run 16 -> 15); and
  mart.accuracy_mart's copies of the product-calendar runs' label/cohort set from mart.forecast_run (25,620 rows; 0079 had left runs
  21-23's cohort saying "company calendar factor" there). Plan unchanged 115 / 330,212.
  Del Monte regroup count, queried SellOut_Fact_Real: 82 category paths with real rows 2023-01..2024-02 (62-69 in any one month,
  median 66), 5 categories from 2025-03 (4-5 a month); 80 of the 82 ever ranked in ABC (2 had only net-negative sales). Page, code
  comments and abc.py corrected ("about 63", "about 80", "~63 per month" were all off).
  Fixed: LP weight labels (0.45 purchase cost, 0.35 the revenue-weighted share of need met, 0.20 storage; the 90% is the safety
  stock's) on the Reorder page, the review drawer, the dashboard widget and the Reference Guide, which now reads the weights from the
  stored plan; every repo description of the LP objective that was wrong (list in the session report); "(company total)" on SKU
  Forecast; the Reference Guide's live date; the fallback months (no constant: the layout waits for GET /data-mode, loading state /
  retry); the upload's bypass of the expired-session check; the post-sign-out return to the page; a range ending before a loaded
  month losing its MAPE (backend/practice_copy._range_stands); SUPABASE_KEY required by analytics/config though read by nothing
  (it would have stopped a month load's ABC step on Render); a frontend build without VITE_API_URL (now refuses).
  Not a defect (the brief's item 6): mart.forecast_run.label is UNIQUE on live (forecast_run_label_key, 0041:155), so two runs cannot
  share the default label; no change.
  Loading March on live, measured on a restored copy with the same file: default range moves to Apr 2025 - Mar 2026 (by design:
  the loaded month counts), the banner appears, the plan becomes cycle 2026-04 131 / 1,016,754 (it opens on the real count of
  2026-04-06, PHP 22.7M, against the flagged PHP 46.6M count of 2026-03-02), the error card is withheld in the default range and
  showed 8.52 / 32.04 / 34.0% on Mar 2025 - Feb 2026 on 2026-11-13 (dated: since the MAPE basis of 2026-11-15 and the WAPE rule of 2026-11-17 the card reads 8.5 / 32.0 / 32.4 / 38.7). Every figure as it is now: docs/DEPLOY_AND_TEST_2026-11-13.md row 6.
  Deployed backend (fourisa-caps2-group-7.onrender.com) still serves 84 routes (no /batch/*): it must be redeployed from kelvin-be
  before a month can be loaded there. Which branch Render watches is not in the repo (no render.yaml).
  Security: no secret value in any of 70 remote refs, the unpushed commits, the tracked tree or the deployed bundle (exact-value and
  pattern scan); the data API is locked (anon/authenticated: no SELECT on any public/app/mart/demo table or view; RLS on all 64
  tables); Supabase Storage has no bucket (avatar upload cannot work until one is made).

CALENDAR GRAIN (2026-11-12 build, branch kelvin/calendar-grain 163b42f, fast-forwarded into kelvin-be; APPLIED to live 2026-11-13).
  THE DEFECT: analytics/forecasting/calendar.py computed the factor from the company total (volume-weighted) and router.route() applied it
  to every product. Product grain (Unilever_SKU_Demand_Fact_Real, 419-543 products per month-year) disagreed in direction in 4 of 35
  month-years (2023-06, 2023-12, 2024-03, 2025-06) and by over 10% in 8 more. March 2026's company factor 1.0762 rested on March 2024
  (company 1.136, product median 0.906) and March 2025 (1.169 vs 1.033).
  THE FIX: calendar.ProductCalendar (analytics.params.CALENDAR_GRAIN = "product", CALENDAR_OWN_YEARS_PRIOR = 2): each product's own month
  ratios pulled toward the typical product's (weight n / (n + 2)), geometric mean over earlier years, halfway to 1; DECEMBER_DIP_RULE on the
  same grain. Callers pass calendar.for_product: run_baseline_forecast, accuracy_as_served, compute_review_flags, and since 22c4cae
  challenger_forecast and forecast_bias_diagnosis. backtest_forecast_run's run-7 recreation stays company grain on purpose (its label).
  DECEMBER, decided by the 2026-11-13 brief's rule (grain alone passes AND grain + December passes AND December's own gain has an interval
  excluding 0 in a window), re-scored from the 2026-11-12 backtest frames (4,370 rows; C0 = live run 16 exactly), pooled WAPE [95% product
  bootstrap]: grain alone vs company 38.07% -> 37.15% [-1.57,-0.34] Sep 2025-Feb 2026, 27.86% -> 27.53% [-0.62,-0.05] 2024-01..2025-08,
  MASE 0.731 -> 0.674, 0.901 -> 0.869: PASS. Grain + December vs company 36.33% [-3.43,-0.19], 27.24% [-0.91,-0.34], MASE 0.646, 0.869: PASS.
  December over grain alone: [-2.37,+0.63] Sep-Feb, [-0.38,-0.20] earlier (excludes 0). INCLUDED (= what 163b42f built).
  THE APPLY (backup backups/full_backup_20261113T075729Z PASS; preflight passed: every public and mart table equal to the rehearsal's start).
  Every step exited 0; it exited 1 at its comparison on grain_runs_md5 alone (live 0384798b, rehearsal 56b56b9c). Diagnosed read-only: a
  collation artefact. apply_final_bundle._md5 ordered row text by the server's collation (live en_US.UTF-8, copy
  English_Philippines.1252) and these rows start with labels full of spaces and commas. Same 25,620 rows on both (max difference 5e-10
  pieces; status, treatment, method, bin identical); byte-ordered hash b78fb9ca on both. Re-measured byte-ordered: live equals the copy
  ssm_grain on every result key (plan, forecast, the four runs, review flags, decomposition, treatments, refresh status, ledger, RLS);
  definitions and privileges unchanged on live before -> after (they differ live-vs-copy by restore formatting, as on 2026-11-11).
  NOT restored, against the brief's literal rule: the rule is for a result that differs from the rehearsal and this one does not. Fixed:
  _md5 and table_fingerprints order by COLLATE "C" (22c4cae). The script is spent (its preflight refuses).
  MERGED (check copy since 2026-12-02 Phase 2a; live since 2026-12-03 Phase 3b): March forecast 1,837,349.64 over 167 'ok' (factor 0.7103 to 1.2605 per product),
  MASE < 1 108 of 167, review flags 32 of 177. ON LIVE 2026-11-13 to Phase 3 (measured): March forecast 1,837,120.87 over
  175 ok (factor 0.7103 to 1.2608 per product; was 1,952,313.32 at 1.0762);
  MASE gate 115 / 175 (110); flagged for review 40 / 189 (63); mart runs 19 (forecast_result snapshot), 20-23 (product calendar: plain twin,
  the card's default, Tier B, Tier C); runs 15-18 stay stored; decomposition rebuilt on run 21. Every figure old and new:
  docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md section 9.
  0079 (live 2026-11-13 after backup full_backup_20261113T082012Z, PASS): accuracy_as_served had described runs 21-23 as "x the company
  calendar factor" and GET /dashboard/accuracy/runs serves that text; the 3 stored descriptions now say each product's own factor.
  THE TRADE (item 5 of the 2026-11-13 brief; Tier A, the decomposition's 26 months 2024-01..2026-02 (not 29: the backtest runs from
  2023-10, the decomposition from 2024-01), 310 products, 4,370 product-months, the same rows before (backup) and after (live)):
    short side  months beyond safety stock 797 -> 852; pieces beyond +284,979; +PHP 3.27M at sales value (+2.96M at cost)
    long side   end-of-month stock the forecast leaves, max(0, F + SS - A): -1,253,794 piece-months, -PHP 14.60M at cost
    priced      holding saved = storage PHP 0.50 per piece-month (DEC-44 placeholder) PHP 0.63M + capital 1-3%/month PHP 0.15-0.44M
                + spoilage 0-1%/month PHP 0-0.15M = PHP 0.77M to 1.21M; stock-outs cost the lost gross margin, measured 9.21% (LP
                cost per piece vs sales price), x the share never recovered (25-100%) = PHP 0.08M to 0.30M
    net         +PHP 0.47M to +1.14M over 26 months for the fix (central: 2%/month, no spoilage, all lost: +PHP 0.62M). It turns
                against the fix only if a peso of shortfall costs more than 24-37% of its sales value (about 2.6-4x the margin);
                counting the whole sales value as lost: -PHP 2.35M.
    March plan  -48,488 pieces = PHP 8.83M -> 7.57M at cost (-1.26M committed); safety stock PHP 5.13M -> 5.20M.
    Assumptions, not SSM figures: storage cost (DEC-44), carrying rate, spoilage (no Unilever figure exists; Del Monte's bad orders are
    0.051% of purchases 2023-09..2025-12), the share of a shortfall never recovered. Measured: margin, pieces, pesos.
  MONTH-LOAD GATE: scripts/demo_rehearsal.FILES now also hashes what a load runs (ABC, forecast, LP, marts); re-rehearsed 2026-11-13 on a restore of backups/full_backup_20261113T082354Z (live after 0079):
  all 11 steps EXACT (start 115 / 330,212; March 131 / 1,016,754; April 138 rows; both rollbacks back to 115 / 330,212; crash and third-month
  cases), docs/MONTH_LOAD_REHEARSAL.json rewritten for the new hash.
  Report for the panel: reports/CALENDAR_GRAIN_2026-11-12.md.
  STOPPED AT THE BRIEF'S SECOND GATE (2026-11-13): python -m scripts.manuscript_figures against live (exit 2, the same 8 figures held,
  0 table problems) shows seven manuscript statements that agreed with lp_run 9's served backtest and disagree now: Table 4.2.18's 2025-04 and 2025-12 over/under direction (figure 4.2.26), its 2025-05 and 2025-06 monthly WAPE (4.2.27), and its 2025-05, 2025-07 and 2025-12 shortage pesos (4.2.28).
  The 2026-11-12 re-pin had not redrawn figures h-k, p, q (its FIGURES.md still read lp_run 9's 110 / 0.823); they are redrawn from live
  in this commit. Not reconcilable in code (they describe the served forecast's backtest). Left for Kelvin (the chapter text). The
  push, the two relabels and the deletion held back at that stop were done the same day (DEPLOY + FIXES above).

SPIKE CAP + DECEMBER DIP RULE REFUSED (2026-11-12, Kelvin's recon brief; scored, NOT applied; nothing written to live). The code is
  NOT on this branch: it lives on kelvin/spike-cap (459f299..c100f9a), kept as the record, not to be merged. Its rehearsal plan is
  SPIKE-COPY (116 / 295,210; the copy numbered it run_key 10), a plan that exists only on the rehearsal copy ssm_spike; since 2026-11-13
  that branch's plan line, gate line and pins state live's plan and its own figures sit in reports/SPIKE_CAP_RECORD_2026-11-12.md. ssm_spike is a restore of live's backup
  full_backup_20261111T142748Z and its forecast read real history only (Unilever_SKU_Demand_Fact_Real 24,906 rows, 0 labelled, last
  month 2026-02): rule 2 is not engaged. SPIKE-COPY values reached no chapter text (Ch4-5 drafts on disk predate it; Google Drive
  search for 295,210 empty); they are in that branch's history (its commits before 2026-11-13) and the git-ignored local/nonlive_reports/.
  Scored by re-running scripts.accuracy_as_served.served_backtest four ways on ssm_spike (current = live run 16, 4,370 of 4,370 rows
  exact; both rules = ssm_spike's backtest run 21, a copy-only run, not live's run 21, exact). Pooled WAPE change in points [95% product bootstrap], all products / lp_run 9's 110 planned:
    Sep 2025-Feb 2026  cap alone -0.56 [-1.60,+0.42] / -0.51 [-1.94,+0.92]; December alone -1.25 [-2.81,+0.27] / -1.72 [-2.92,-0.57];
                       both -1.72 [-3.50,-0.14] / -2.10 [-4.44,+0.25]
    2024-01..2025-08   cap alone -0.37 [-1.10,+0.29] / -0.61 [-1.88,+0.54]; December alone 0 (changes no forecast there); both = cap
  Median product MAPE (points): Sep-Feb cap -1.2, December -1.9, both -3.1; earlier cap -0.7. MASE median (scale = each product's
  month-to-month change before the window): Sep-Feb 0.731 -> 0.652 (both), earlier 0.901 -> 0.876.
  Why refused: (1) the cap fails lab.py's bar (lower in both windows, an interval below 0 in at least one, MASE not higher) for all and
  for planned products; its interval excludes 0 only on 2024-03..2025-08 ([-1.48,-0.02]), the window its value 1.3 was chosen on.
  (2) The December rule acts on one scored month, December 2025, the month it was written after; SSM has not confirmed the holiday-break
  reason; the three Decembers disagree (1.20x, 0.68x, 0.62x). (3) The gain is a level shift: the current forecast scaled to the bundle's
  monthly total gives the same company-total WAPE (8.18%) and a better pooled product WAPE (36.12% against 36.35%) in Sep-Feb, and
  against it the bundle is better for 93 products, worse for 110. The company-total fall 12.96% -> 8.18% is the December rule alone
  (cap alone 10.97%). (4) Stock-out exposure (Tier A decomposition, 26 months 2024-01..2026-02, 310 products): months beyond safety stock
  797 -> 931, PHP 40.49M -> 51.64M (about 1.56M -> 1.99M a month); 90 products gain months; the top 10 carry 48% of the increase.
  Scoring scripts and per-product rows stayed in the session scratchpad (rule 9), not in the repo.
  MAPE gate (read 2026-11-12, not changed): run_lp.py gated plan entry on Forecast_Result.mape < 20 from its first commit a28560c
  (2026-08-28) to bf8a3a3 (Maica, 2026-09-06, MASE < 1); the dashboard's portfolio gate stayed mape < 20 until c63b1d9 (2026-09-29).
  DEC-46 recorded the MASE gate on 2026-11-03. Chapter 3 (CP-1 manuscript, 3.4.2.2) still states the MAPE gate; the Ch4-5 drafts
  say it was replaced. The forecast live on 2026-11-12 (lp_run 9's, replaced 2026-11-13) on the Chapter 3 reading (own 80/20 holdout): 17 of 170 products under 20%, median 39.6% (dated; not re-measured on today's forecast; why 170 and not 175 is unresolved).

FINAL BUNDLE (2026-11-11, Kelvin's brief "last bundle before the code freeze"; APPLIED to live 2026-11-11, see the plan line; do not
re-run: its preflight now refuses, the ledger ends at 0078). Verifier defect, not fixed (script is spent): it compares definitions_md5
even when the copy's start already differed from live's. The command was:
  python -m scripts.apply_final_bundle --target-public
It refuses (exit 2, nothing written) unless the tree is clean, the files it runs hash to docs/FINAL_BUNDLE_REHEARSAL.json, the
live ledger ends at 0074 with exactly 0075-0078 pending, the plan is lp_run 8 110 / 381,484 with nothing decided, and every public
and mart table and sequence equals the rehearsal's start. Then: full backup (PASS required), migrations 0075 0076 0077 0078,
accuracy_as_served --backfill-treatment, run_lp --retire-stale-pending --replan, a check that the result equals the rehearsal's
(plan rows md5, decomposition rows md5, ledger, RLS, privileges, definitions, the changed-table set), then check.sh --fast on live.
`--check` runs the preflight alone, read-only. What it changes on live: 0075 (PUBLIC loses EXECUTE on
public.inventory_fact_count_month; default denying PUBLIC EXECUTE on new functions), 0076 (empty forecast_challenger table, RLS on),
0077 (mart.forecast_run_value.treatment, mart.error_decomposition_row.safety_stock_level_factor, the decomposition function), 0078
(RLS on the 11 demo tables, no policies), the treatment flag on runs 15-18 (301 / 301 / 340 / 240 flagged), the decomposition rebuilt
(4,200 of 21,250 rows scaled; Tier A beyond-safety-stock months 762 -> 797), and lp_run 9 (110 / 378,700 / 67 ordering / SS
459,359.47; was 381,484 / 69 / 462,133.41). Rehearsed on ssm_bundle (restore of backups/full_backup_20261111T103426Z, live's read-only
backup of that morning, PASS; every public and mart table equal to live by fingerprint before the steps): exit 0, 9 tables changed.
  Built: run_lp.TREATMENT_QUERY adds zero 'ok' forecasts to the follows-level set (68212522 and 64957377 are NOT dead-SKU rows, as the
  brief said: status ok, MA3 of three zero months, 9 months of history, under the 6-month dead window); 0077 (the decomposition's
  rebuilt safety stock was 21,250 of 21,250 rows, not "months with no stored plan" only); accuracy_as_served records and backfills the
  treatment (both checks: every stored value a fixed point of apply(); every row differing from its untreated twin flagged, 0
  exceptions); the decomposition's freshness on all four routes (stale when its stamp is older than the last full refresh; no page
  shows the decomposition, so the "stale split on screen" of the brief is an API and published-figure risk, not a screen one); 0078.
  Pins re-pinned ONCE from the rehearsal copy and promoted deliberately past report_target (the apply proves live equals the copy):
  CHAPTER4_CODE_FIGURES (6 figures moved), the published snapshot (Tier A/B/C decomposition), manuscript tables and figures, charts
  8-10 (first redraw since 2026-09-29). The complete list for the chapter: docs/CHAPTER4_MOVED_FIGURES_2026-11-11.md.
  Month-load rehearsal re-run from a backup of the post-bundle copy (backups/full_backup_20261111T105224Z_LOCALCOPY_ssm_bundle_after_bundle,
  renamed so it is not mistaken for live): docs/MONTH_LOAD_REHEARSAL.json.
  Swept: KNOWN_ISSUES B4, B5, B6 (fixed); two UI texts (donut 'Long tail' -> 'Low sellers'; the glossary placed the accuracy card on
  the Dashboard). D1 confirmed still only logged (_UPDATE_DECISION_SQL unchanged). Not changed, logged: analytics/classification/
  recovered/apply_and_write.py connects to SUPABASE_DIRECT_URL at import and writes public.abc_classification (byte-exact evidence
  with recorded sha256, DO NOT RUN README); build_preview_outputs.py can overwrite the tracked reports/preview/app_meta.json from a
  local run.
  MEASURED on the final tree 1b68298, against the rehearsal copy (ssm_bundle = live's 2026-11-11 backup + the bundle; against live
  itself the plan line and pins were RED until the apply, which ran 2026-11-11 12:52 UTC): check.sh --full GREEN, 2810 passed, 18 skipped, 0 failed of 2828
  (13 invariants + 2797 suite; 3 of 3 real-data tests), 429 s. A first --full run on the tree before was RED on 8 tests, all one
  defect of this run (tests/backend/test_error_decomposition_views.py's fake session did not answer the new freshness query): fixed,
  one test added, totals re-pinned, run again. Clean clone of 1b68298 (own .venv, npm ci, no .env, no data/raw; only SUPABASE_DB_URL
  = the copy and a placeholder SUPABASE_KEY): check.sh --full GREEN, 2801 passed, 21 skipped, 0 failed of 2822, 375 s = the pins.
  Frontend 255/255 (node --test). Side finding, not changed: scripts/evidence/_common.SHARED_ENV defaults to the main checkout's
  .env by absolute path, so an evidence script in another checkout reads live's URLs for any SUPABASE_* key it was not given.
  Deploy: kelvin-be pushed; Main-Front-&-Back (the branch Render deploys) NOT moved. The backend reads no column 0077 adds, so the
  code serves either schema; it is held only so the deploy and the apply happen in that order (Kelvin's call).

Frontend calendar-year dashboard filter and action-first KPI order (local branch `kelvin/calendar-year-dashboard`, pushed to `team` as 0abf184): defaults to Jan-Dec of the latest overall data year; calendar-year choices include months not yet recorded, while rolling ranges remain available. The annual card shows recorded sales for the selected year, compares with the previous year only when the exact recorded months match, and shows the selected year's allocation based on the previous year's sales, including that prior-year sales amount. A partial basis year shows a monthly reference only, with no annual projection; generated demonstration months remain chart-only and do not enter the allocation reference. The annual chart keeps historical bars but moves its basis-year highlight and selected-year target band with the year filter. KPI order is Pending reorders, Below safety stock, Stock cover, annual allocation, then Inventory value. LP quantities and plan pins are unchanged. The local Uvicorn API on port 8000 was restarted 2026-11-19 after its 2026-11-14 process was found to predate the per-year allocation-level API change; `/health` responds, and no database was queried or changed.

Page-footer navigation (same local branch; feature commit 0abf184 pushed to `team`): Reorder Recommendations points to SKU Management, ABC Classification to SKU Forecast, and SKU Forecast to Category Trends, following the sidebar order and skipping pages the current user cannot access. It does not wrap after the last accessible page. Dashboard's existing link to Reorder remains unchanged; no plan or API behavior changes.

Dashboard reorder-flow clarity (2026-11-24, local branch `kelvin/calendar-year-dashboard`, local and not pushed): kept the existing plan/count logic and used informational labels (Below Target Stock, Other Planned Orders, Zero Suggested Quantity) because Yuan's recorded approval gate for prescriptive reorder claims has not been lifted. The below-safety-stock and aggregate-cover relationship is stated without changing either metric. Reorder details explain stock/target/forecast triggers and missing inputs, show incoming PO Qty as informational only, and state that allocated stock is not supplied or deducted. Per-product purchase cost is unavailable in this recommendation response; no cost or quantity was invented. No backend, plan, database, or pinned figure changed.

Succession + fading SERVED (2026-11-10, kelvin-be; reports/experiments/error_reduction_2026-11-10/README.md): analytics/forecasting/treatments.py, called inside router.route() (switches analytics.params.SERVE_SUCCESSION / SERVE_FADING), so Forecast_Result, its holdout MASE (the plan's entry test), accuracy_as_served and compute_review_flags all score the treated forecast; every caller passes a context from run_baseline_forecast.fetch_contexts (a caller passing none gets the untreated forecast). Backtest of the exact served version (4,370 rows, both windows): all products pooled WAPE -3.47 pts [-7.26,-1.35] main, -2.63 [-4.43,-1.45] earlier, MASE 0.776->0.731 / 0.888->0.871 (strict hold); planned -3.39 [-8.70,-0.22] / -0.48 [-1.18,+0.17]. LIVE, after full backup backups/full_backup_20261110T112912Z (PASS): Forecast_Result 2026-03 rewritten (175 ok; 10 succession, 8 fading; total 2,054,193.51 -> 1,988,935.82; MASE<1 109 -> 110), review flags 64 -> 63 of 189, run_lp --retire-stale-pending --replan -> lp_run 7 (110 rows, 419,344 pieces; 2 products in, 1 out, its pending row saved to reports/lp_runs/retired_2026-03-01_20261110T114529Z.csv; 7 rows changed quantity). Rehearsed first on a clone of ssm_challenger (ssm_rehearse): identical figures. Re-pinned once: docs/CHAPTER4_CODE_FIGURES.json (9 plan figures moved; queries now read lp_run 7; test totals re-derived by --write from pytest --collect-only, passed counts DERIVED, not run), docs/ACCURACY_AS_SERVED.md + the published snapshot (see the README). The card and decomposition were moved to the treated backtest later the same day (entry below); no migration was needed. The compute_review_flags live-read trap found here was fixed later the same day (entry below). Tasks 2-6 (backtest only, same README): temporal aggregation not accepted; forecast + safety stock dominates the cover target at every percentile; top 13 and the 14 planned MAPE>100% explained by rule; two small new classes hold for all products only, not served.

Deploy branch (2026-11-06): Main-Front-&-Back was fast-forwarded to kelvin-be 6b7197e (b9e2be4 merged into kelvin-be first, no conflicts; check.sh --fast GREEN on 6b7197e, 77 s) and pushed to team; Render deploys it. team/kelvin-be and team/Main-Front-&-Back both at bc74637 since 2026-11-11 (fast-forwards; Main-Front-&-Back 066efe6 was merged into kelvin-be first, then fast-forwarded to it; the push to Main-Front-&-Back triggers the Render deploy, not confirmed from here: Render Deploys tab). abc-tab-edits (8010f11, based on 7b91936) untouched; not yet rebased.
  CORRECTION (2026-11-06 probe of fourisa-caps2-group-7.onrender.com, the frontend's service): it is NOT running 6b7197e. It serves 84 routes (repo: 95), /batch/status is 404, /docs is open (APP_ENV not production): a build from before 36f0b90, exact commit unknown (Render Deploys tab). So "Render deploys it" above is unconfirmed. New-service setup sheet: docs/RENDER_SETUP.md (env var is CORS_ALLOWED_ORIGINS, not ALLOWED_ORIGINS; rollback points are in the database, only uploads/logs/validations are under local/).
Challenger forecast (2026-11-10, kelvin-be; docs/CHALLENGER_FORECAST.md): signed-error diagnosis Sep 2025-Feb 2026 (scripts/forecast_bias_diagnosis.py, d147951): 162 of 208 products have a positive mean error, net +13.9% in pieces; the card's 'too high 3+ months in a row' is 61 (49 with the calendar factor off; ~46 expected from the general 62.4% over-rate alone); mechanism = lag on a falling level (company pieces 2.82M/month Mar-Jun 2025 -> 2.10M Jul 2025-Feb 2026; 26 of the 61 runs), spike 4 of 38 testable, calendar factor tips 12. Calendar factor OFF: MASE<1 101 of 175 (ON 109, the pin). Challenger damped_trend_v1 (analytics/forecasting/challenger.py, never served). Selection rule committed BEFORE any comparison at fe9ed9d (docs/CHALLENGER_SELECTION_RULE.md: Dec/Jan turn, Jan-Dec of the closing year minus 2025-09..2026-02, >=6 months, pooled WAPE lower overall, in both halves, bootstrap 95% below 0). Stored on ssm_challenger only (backtest 4,370 + cycle 2026-03 180, served side reproduces mart run 11 and Forecast_Result exactly). Past turns: 2024/2025 served (challenger +3.05 pts, CI [+0.70,+4.97]); 2025/2026 served (+0.60, CI [-1.32,+2.29]); 2026/2027 insufficient (no real month after 2026-02). Live untouched: nothing in this work wrote to it. To store on live: apply 0075+0076 (Kelvin), then challenger_forecast backtest/cycle --write --target-public.
Forecast horse race (2026-11-10, backtest only, reports/experiments/horse_race_2026-11-10/): 16 approaches on the as-served frame, ssm_challenger only. No approach wins in both windows: top-down company YoY wins Sep 2025-Feb 2026 (-2.21 pts pooled WAPE all, -2.95 planned; December -12.6) but ties (all) / loses (planned +0.88, Dec 2024 +8.9) in 2024-01..2025-08. Most consistent: mean of served and top-down (-1.93..+0.15 pts), inside the noise. January peak real (1.29-1.35x prior 3, 3 of 3 years); December trough not established (1.20x 2023, 0.68x 2024, 0.62x 2025). Weekly grain impossible (no sub-monthly SKU data). Error rise Mar-Aug 2025 -> Sep 2025-Feb 2026 (error_rise.py, same MASE scale both windows): MAPE 26.7% -> 44.5%, MASE 0.714 -> 0.752; company-wide level miss + December explain ~10 of the 17.8 MAPE points and all of the MASE rise; calendar factor and product mix do not.
Forecastability classes (2026-11-10, backtest only, reports/experiments/forecastability_2026-11-10/; rules committed before scoring at f3ffe47; ssm_challenger only). Checks: within-SKU price flat (+0.5%); same months a year apart pieces -23.5% vs constant-price value -4.1%, so ~85% of the piece fall is composition (packs/products), not less buying -> GATE: company-wide level correction NOT built. Stock-limited flag on 342 of 673 over-forecast months (main) but also on 43.5% of under months (not discriminating); closing count zero 111 months, 9.7% of excess pieces. December working days 0.87-0.89x prior 3 every year; per working day 1.34 / 0.77 / 0.72: not the cause. Classes: SUCCESSION (new: old code < half its 12-month level while the brand x category starts a same-content code; treatment last month) and FADING (live collapse rule acting: min(served, last-3 mean)) HOLD in both windows for all products; system of the two: pooled WAPE -3.5 pts [-7.3,-1.3] main, -2.6 [-4.4,-1.5] earlier, MASE 0.776->0.731 / 0.888->0.871; planned -3.4 [-8.7,-0.2] / -0.5 [-1.2,+0.2], MASE flat. Burst: Syntetos-Boylan rule finds nothing; post-hoc BURST2 (trailing served MASE >= 1) only after spikes; family split and 12-month mean not holding; cover target = less stock, 2-3x months short. Promo/low treatment worse for planned in both windows: stay on served, report as own population. Surf Fabcon SOL 360X28ML is a re-code (STR took over): succession fires Sep 2025, collapse Oct 2025, served never by the March cycle. Nothing served, planned or pinned changed.
Error hunt (2026-11-10, backtest only, reports/experiments/error_hunt_2026-11-10/README.md; ssm_challenger + three READ ONLY run_lp --dry-run on live, nothing written). ~45 candidates vs S1, both windows, all and lp_run 7's 110 planned: nothing holds strictly; best combination c_all4 (clip + global XGBoost + peso top-down + company bias) holds for all (-1.21 pts main, -0.03 earlier; selection-biased), planned inside the noise. Oracles: true per-product level only -3.53 / -1.07 pts, so the monthly product error is near its floor for any level forecast; S1 WAPE 38.1% at 1 month, 26.6% at 2, 19.7% at 3 (main). Unit is not the lever (S1 per product-month pesos 40.8% vs pieces 37.9%; monthly totals ~12% in either; 10.77% vs 37.88% is aggregation). No Unilever sell-out, no Unilever pricelist; promo-sibling timing no effect. Croston/SBA/TSB/Willemain, MinT, flavour groups, adaptive ensembles, gated temporal aggregation: dead. Safety stock follows the level: scripts/run_lp.level_factor + analytics.params.SAFETY_STOCK_FOLLOWS_LEVEL (False | 'treated' | 'all'), decided 'treated' and LIVE (next entry); dry run on live: 'treated' 381,484 pieces (Surf Fabcon SOL 23,400 -> 0), 'all' 324,202; backtest: 'treated' less stock at matched service for all products both windows, planned mixed.
Decided changes LIVE (2026-11-10, Kelvin's brief; backup backups/full_backup_20261110T130708Z PASS before, full_backup_20261110T132309Z after). (1) Safety stock follows the level, TREATED only (analytics.params.SAFETY_STOCK_FOLLOWS_LEVEL = 'treated'; scripts/run_lp.level_factor x sigma_d for products whose Forecast_Result.model_params treatment is succession/fading): run_lp --retire-stale-pending --replan -> lp_run 8, 110 rows, 381,484 pieces (was 419,344), 69 ordering (72), safety stock 565,961 -> 462,133; 8 products' SS changed, 5 orders (Surf Fabcon SOL 23,400 -> 0); GATE checked by a full-table fingerprint before/after: only lp_recommendation (cycle 2026-03), lp_run, planning_mart and refresh stamps moved. (2) Error card + decomposition on the treated backtest: scripts/accuracy_as_served --write-run / --write-tier-runs wrote runs 15 (plain), 16 (calendar, the card's default: backend/marts.DEFAULT_BACKTEST_LABEL), 17/18 (Tier B/C counterfactual, notes.counterfactual set); runs 10-13 kept, scripts/challenger_forecast.py still reads run 11. No migration: 0064's label pattern already matches and the decomposition takes the newest matching run. Card, Mar 2025-Feb 2026: company-total WAPE (pesos) 10.07% -> 10.29%, pooled product WAPE (pieces) 35.22% -> 32.28%; 2023-10..2026-02: 12.24% -> 10.91%, 32.51% -> 29.73%. (3) Card names its measures (frontend RangeCards.jsx): 'Company-total WAPE (pesos)', 'Pooled product WAPE (pieces)', and MASE, the plan's entry test on the latest forecast (GET /dashboard forecast_accuracy.entry_test from the existing forecast-counts query, no new statement): 110 of 175 under 1, median 0.823; its keys are in practice_copy.STORED_ACCURACY_KEYS so a copy with generated sales withholds them. (4) compute_review_flags.connect reads SUPABASE_DB_URL only, no fallback (the trap was real: .env's SUPABASE_DIRECT_URL is live). Same pattern still in analytics.config.long_read_db_url (prefers SUPABASE_DIRECT_URL; every backup and long read uses it), scripts/evidence/_common.py, scripts/convert_synthetic_to_staging.py: not changed. (5) Re-pinned once: CHAPTER4_CODE_FIGURES (queries read lp_run 8; 10 plan figures moved; test totals 2751 -> 2772 collected on a clean clone, +14 new tests and +7 parameter pins), published snapshot (27 error-decomposition figures moved; headline and MASE did not). tests/test_params.py had been red since a1dd407 (the six succession/fading params were never pinned); pinned now with SAFETY_STOCK_FOLLOWS_LEVEL. (6) Month-load rehearsal: START_PLAN now read from this file's plan line (was a literal 109 / 435,988); re-rehearsed on the post-change backup (see docs/MONTH_LOAD_REHEARSAL.json).
Backend sweep (2026-11-11, Kelvin's brief; nothing written to live; Main-Front-&-Back 066efe6 merged into kelvin-be first, no conflicts). FIXED: (1) analytics.config.long_read_db_url used SUPABASE_DIRECT_URL whenever set, so every backup, rehearsal and long read told SUPABASE_DB_URL=<a copy> read live; now the direct URL is used only when it names the same database (same_database: host, user, database), else SUPABASE_DB_URL with a stderr note (tests/test_long_read_db_url.py). Ten more places preferred SUPABASE_DIRECT_URL or fell through to it on a failed connection, all now through it with no fall-through: run_sql.py (its --scratch mode writes), restore_abc_purge.py (restores), orchestrate_segment.py (writes), evidence/_common.py, convert_synthetic_to_staging.py, model_bakeoff.py, arima_bakeoff.py, xgboost_bakeoff.py, bakeoff_to_xlsx.py, tools/dsd_dev_viewer/build.py, tests/demo/test_canonical_total.py. (2) run_lp.planned_sigma_d is the one sigma the plan uses (treated scaling included); scripts/evidence/lp_charts.py (charts 8-10, its check G7 would have failed) and build_preview_outputs.py now call it, and lp_charts also reads the opening count (DEC-32) and the end period as run_lp does; dry run on live still 110 / 381,484, SS 462,133. Charts 8-10 not regenerated. (3) The error card moved to SKU Forecast (ba0396d) reads GET /dashboard/accuracy, which had no entry_test: the MASE line would not have shown; added (no new statement on /dashboard). (4) KNOWN_ISSUES B1, B2 (test), B3 fixed (see that file); JWT_SECRET_KEY no longer required by check_helpers. (5) Two regexes held backspace characters where  was meant: tests/etl/test_fills.py's 'the _Real views are not touched' guard could never fail (since 739fe7a), and check_helpers' skip-variable hint never matched. (6) scripts/manuscript_figures.py checked Tables 4.2.19 / 4.2.20 against lp_run 6 (109 / 73 / 435,988 / SS 557,612 / forecast 1,217,634): now lp_run 8's, measured (110 / 69 / 381,484 / 462,133 / 1,184,313) with its urgency and category splits; tests/test_plan_pins_follow_state.py holds it, the rehearsal and CLAUDE.md's gate to this file's plan line. NOT FIXED: products 68212522 and 64957377 are forecast 0 by the dead-SKU rule and still order 1,104 and 1,680 pieces of safety stock (the treated scaling covers succession/fading only; changing it moves the plan: decision); run_month.py:507 still prints '109 rows / 435,988' (run_month.py is one of the 9 attested files, an edit forces a re-rehearsal); the decomposition SQL's rebuilt safety stock (0064, product-months with no stored plan) has no treated scaling (needs a migration, and the runner would apply 0075 first); a failed decomposition refresh keeps old rows with a printed note only; optin_run / rollover_scratch_test pin 109 / 435,988 by design (their fixed seed backup holds lp_run 6). 0075: nothing here depends on it; 0076 and any new migration wait behind it. MEASURED on the final tree 4c2c1d0, once each: check.sh --full GREEN, 2790 passed, 18 skipped, 0 failed of 2808 (3 of 3 real-data tests ran); a clean clone (own .venv and npm ci, no .env, no data files, only SUPABASE_DB_URL and SUPABASE_KEY set) check.sh --full GREEN, 2781 passed, 21 skipped, 0 failed of 2802: the first clean-clone total measured at a current tip, equal to docs/CHAPTER4_CODE_FIGURES.json. The clean-clone run at a6865b6 before it was invalid (the script read no SUPABASE_DB_URL) and is not a result.
kelvin-be (2026-11-05): new local branch, base Main-BE tip 4f12e24, merged with tamagaur/4ISA-CAPS2-GROUP-7 `Main-Front-&-Back` (7b91936) by `git merge` (remote `team`; that repo is public, default branch Main-Front-&-Back, unprotected, no rulesets). 10 conflicting files resolved by hand keeping both sides (monthly_batch.py: Audrey's checklist/validate/signoff + the practice sign-in/cache invalidation; MonthlyBatchPanel.jsx: her layout + the plan_state notes). Her gate stays: run_month refuses while this month's plan has an undecided order. Tests: the 5 batch test files 253 passed, frontend 239 passed, vite build ok; check.sh --full on the working tree at a6a71bb GREEN, exit 0, one run: 2652 passed, 18 skipped, 0 failed of 2670 (pinned in CHAPTER4_CODE_FIGURES.json); no clean-clone run of this tip. Live untouched: nothing in this work wrote to it.
  Added: scripts/demo_revert.py + scripts/demo_revert_proof.py (revert proven on a restored copy: 20 tables changed by a whole demonstration month, all 60 tables equal to the snapshot after, plan 109 / 435,988, 51 pins, 12 invariants; details CLAUDE.md "Demonstration month on live"); the data-keyed label (practice_copy.PracticeBodyLabel data_keyed=True, mounted on the deployed API; passes through while no generated sales are in the database); Login says the server is waking up after 4 s.
  Month load and rollback (2026-11-06, kelvin-be; runbook docs/MONTH_LOAD_RUNBOOK.md; supersedes the one-month demonstration below): Data Management's Monthly Data Processing panel is the ONE way a month is loaded, on the database the pages read. March loads, then April on top; each load saves a rollback point first; any loaded month (the last 2) can be rolled back by an admin (new admin-only permission data.rollback), which also removes the months after it. The file's month is read from inside the file (analytics/month_file.py), never its name. The separate card, /live-demo, LIVE_DEMO_ENABLED and the old drop zone ("Ingestion is not connected yet", "Loaded through the ETL scripts") are gone; backend/routers/monthly_batch.py is always mounted (permissions decide), so the API now serves 95 routes (was 84; docs/CHAPTER4_CODE_FIGURES.json re-pinned for routes and test counts: manuscript tables that print 84 / 74 / 59 are now out of date, the manuscript was not touched). Gate: docs/MONTH_LOAD_REHEARSAL.json (committed) attests THIS code: scripts.month_load_rehearsal on a restore of backups/full_backup_20261104T175951Z, 11 steps each exact by a fingerprint of every table, view, function and sequence: load March (121 rows / 920,486 pieces) and April (133 / 1,021,568), roll April back (equals the state after March), roll March back (equals the start; 109 / 435,988; the 51 pins reproduce), again, roll March back with April still loaded, a March load killed during the ABC (reads "started, not finished", blocks April, rolls back exact), a third month (May) refused up front because its plan has no opening stock count. Browser walk (headless Chromium, real page, restore ssm_ui, no password): load March 2 min 05 s to 2 min 32 s, April 3 min 05 s, roll April back 33 s, roll March back 37 s; every page's text changed at every step; dashboard range followed the newest month without a reload (Apr 2025 - Mar 2026, then May 2025 - Apr 2026); banner "Generated sales. Sales for March 2026 is generated: SSM has not sent that month..." on every page, none of the words practice, demonstration, rehearsal on any page. Fixed in this run: the date range now re-reads "today" when a month is loaded or rolled back (the layout only read it at mount or on Refresh); the product chart's "Stock may have run out" months vanished when the range reached the loaded month because the whole accuracy answer was withheld, rows included (practice_copy._withheld_range now keeps the real months' rows; the walk shows Mar 2025 - Feb 2026 before and Apr 2025 - Feb 2026 after for SKU 62687212); "Likely range: Not available" says why. NOT DONE on live (2026-11-06): the new load, load, roll back, roll back cycle has not been run on live, and no person has walked it in a browser (no password was available to me and none was forged). Live itself is back at its start: the 2026-11-05 session was undone with the OLD tool (git worktree at 01cf69c) by Kelvin (his statement, not a run of mine); read since by check.sh --fast GREEN (plan 109 / 435,988 equals the `plan:` line, 13 invariants) and by check.sh --full GREEN, both 2026-11-06 at 36f0b90. The three live-reading tests that failed while the session was open (test_marts, test_planning_mart, test_views_real_rows_only) pass. Storage: a rollback point is ~106 MB on live (read 2026-11-05, when live was 383 MB with the old session's copy inside it; not re-read after the undo).
  Earlier line (2026-11-05, superseded): the one-month demonstration (scripts/demo_session.py open, load, settle, run, undo; backend/routers/live_demo.py; LiveDemoPanel.jsx; scripts/live_demo_app.py) was rehearsed on ssm_rehearsal and run once on live by Kelvin at 17:16-17:26 UTC; its code is replaced by the above, its session on live is undone (see above).
Main-BE: read the tip from `git log newrepo/Main-BE` (this line would lag by one commit). There is no local Main-BE branch: push with an explicit refspec. Test totals pinned in docs/CHAPTER4_CODE_FIGURES.json (check.sh --full fails on drift), MEASURED by one check.sh --full on the working tree at 36f0b90 on 2026-11-06, GREEN, exit 0: invariants 13 passed of 13, suite 2697 passed, 18 skipped, 0 failed of 2715; together 2710 passed, 18 skipped, 0 failed of 2728, with data/raw (3 of 3 real-data tests ran, 6 real_corpus cases). The clean-clone pins (2722 collected, 2701 passed, 21 skipped) are DERIVED, not run, and not measured at 36f0b90. Routes: 95 (was 84; /batch is always mounted), 22 cached GET routes unchanged. Table 4.3.12 of the manuscript still carries the older totals.
Main-FE (d80f405) is already an ancestor of Main-BE: merging it is a no-op, so there were no conflicts. Main-FE lacks Main-BE's frontend changes (21 files); the corrected text is 14 of them, +90/-66. Its cover text says pieces, and Main-FE's backend and the deployed Render still compute days_of_cover in pesos, so that text must ship with the backend. Nothing sent to Main-FE; the group decides how it goes.
Machine-only items, judged 2026-11-03: kelvin-etl-backup 409814b obsolete (2026-08; its 17 files predate the re-check, its 0003 migration is superseded by 0013/0014). Stashes 5b40620, 0c560b2, 49ea2dd, d1c1787 obsolete (5b40620's content is on Main-BE; the others touch retired or superseded code). Tag archive/target-transforms-2026-09 kept: summaries, per-bin results and code are on Main-BE in reports/experiments/; the per-SKU result files stay only under the tag (rule 9). All of those remain on this machine, nothing deleted. kelvin/fe-merge deleted (tip 5968a85, no unique content).
Purchase price in git (settled 2026-11-03, Kelvin): history stays as it is, and the record says what it holds (docs/DATA_GOVERNANCE.md section 7, gap G14, open; repository disposition is a handover decision). The price IS in git. In the tree: profiling/sheet_profiles holds 375 real price values in 67 files (Unilever Last Purchase Price and Moving Average Price per case, Del Monte price and list-price columns), not tied to a product. In history on Main-BE, Main-Final and Main-FE: 8 CSV blobs, 73 rows each, give cost_per_piece per SKU (added 2026-09-30 and 2026-10-03; 97e564d deleted them from Main-BE and Main-FE, and Main-Final's current files still hold all 8). Repo is private. Leaving the price out of docs/MANUSCRIPT_WORKED_CALCULATIONS.md (edfe9c4) kept it out of that one file only; that commit's message and 6e88978's line read as more than that, and the messages stay because history is not rewritten.
Main-FE merge (2026-11-02): newrepo/Main-FE 1590a97 and d80f405 merged into Main-BE, pushed to Main-BE by Kelvin's instruction; check.sh --fast GREEN and the whole pytest suite passed (2166, 27 skipped: no data/raw client files, no local policy csv, opt-ins). lp.decide stays admin-only; quantity-change reason required (8+ chars).
Reorder page (2026-11-02 and 11-03, in commit "Audrey Comm 1" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend, plus the run log's binds line in scripts/run_lp.py and the page's fields on GET /recommendations' not_planned): redesign plus 12 fixes (Act Now is every row below target, 23 today, was a fixed 20; a forecast under 1 piece stays out of Accept all with a warning; the No order reason names the flagged count; read-only Not in This Plan list, 80 Class A as of 2026-02, no order quantity, routes still 84; reads the whole plan, not status=pending; provisional notice; cover labelled in pieces; revenue share labelled 12 months; rows ordering nothing have no Accept/Dismiss and leave Accept all and the Act Now/Review Later counts; cycle is a label unless there is a choice; quantity labelled the month's total; opening_basis shown; run log reads binds from the LP's total before rounding). Plan unmoved. 5 plan items written up for Yuan (Kelvin), not yet sent.
Sidebar and Sales vs Inventory chart (2026-11-03, in commit "Audrey Comm 1" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend only): the closed sidebar is a 72px icon rail that opens over the page on hover or Tab (Sidebar.css --rail). The chart follows Audrey's two mockups of 2026-11-03: both periods on one peso axis (a bar pair each month, a solid plus a dashed inventory line), a year band under the months, a bordered percentage-change panel lined up with those months, and month windows for long ranges (12 at a time, about 6 on a phone; the table lists the whole range). The hover card adds one written line when sales and inventory moved opposite ways by at least 1% (Both view only; the 1% is a display choice awaiting Audrey's decision, not an SSM figure). Pairing and change are in utils/periodComparison.js, shared by plot, panel, hover and table. A comparison starting before the data gets a chart-only fetch of the part that exists; the cards still compare whole periods. At a 655px card width the card is 745px tall (was 665); Sales per year shares its row and grows with it. Plan unmoved.
Sales vs Inventory card size (2026-11-03, in commit "Sales vs Inventory card: one height in every view and in Table" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend only, Charts.jsx and Charts.css): one card height and one plot height in every view and in Table at each width tried, 360 to 1285px (Table was 115px shorter on a wide card, 204px on a phone; the plot moved up to 135px between views). A one-metric view's change row is taller so the panel keeps its height; the legend and the view-specific note reserve the tallest view's space. Measured in headless Chrome on the real widget with made-up layout data, not on the signed-in dashboard. Plan unmoved.
Line graphs (2026-11-03, in commit "Audrey Comm 1" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend only): every line graph takes one design from frontend/src/components/ui/lineDesign.jsx (Audrey's request; the forecast card's gradient, 0.26 to 0.02 in the line's colour): solid 3px with the shade, forecast dashed 2.5px, comparison dashed 2px, a ringed end dot, a halo on hover. On Sales vs Inventory (its solid line has the shade, which the 2026-11-03 mockups did not), Forecast demand, How close the forecasts were, SKU Forecast, Category Trends and its pop-up, the Del Monte demo chart, the Pareto curve, ABC cumulative share and the KPI sparkline (no card shows the sparkline today). Category Trends keeps a dot per month where its axis leaves out uncollected Del Monte months. skuActual and skuForecast now equal the Dashboard's teal and violet. Axes, bars and hover text unchanged on 11 compared views. Plan unmoved.
Main-BE merge (2026-11-04, on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo): origin/Main-BE 136edf2 merged in, backup at refs/backup/pre-mainbe-2026-11-04. GET /recommendations' not_planned is one list: Main-BE's (always served, reason is the code, reason_text, review flag) plus mase, revenue_share, days_of_cover and cover_blocked_reason for the page, which shows a short reason with reason_text on hover; the opt-in ?include_not_planned is gone, and the Not in This Plan list sorts lowest cover first on the page. ReorderModal stays deleted; Main-BE's wording changes to it (MASE, cover in whole days, no weekly split) are carried into the drawer, the page and MONTH_TOTAL_NOTE. Plan unmoved.
Card depth (2026-11-04, in commit "Data Management redesign and one shared card depth across every tab" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend CSS only): one recipe for every tab, in components/ui/ui.css. A card on the page takes --radius-card (16px), --shadow-card and --card-border; a panel inside a card takes --radius-nested (12px) and --shadow-nested; controls take --shadow-control. .ui-note carries the nested shadow too. A page should not set its own card shadow or corner. The Dashboard's "almost no shadow" override of 2026-10-10 is gone. Left on purpose: dashed empty and demonstration boxes, pop-ups, tooltips, the sign-in screens. Measured with computed styles on 14 views (the 11 tabs, a selected product, Reorder's requests tab, Preview), on a temporary backend over the local ssm_local copy: 6 corner sizes before, 2 after. Plan unmoved.
Data Management page redesign (2026-11-04, in commit "Data Management redesign and one shared card depth across every tab" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend, plus one button name in docs/LOCAL_DEMO_RUNBOOK.md): raised cards in three depth levels (the shared tokens, see Card depth); one five-stage bar with each stage's state in words (the status bar is gone, the month sits beside the title; monthlyBatchSteps.js workflowStages); a five-node run tracker (runTracker), validation being a gate beside the Run button, not a stage; Run beside Review with Close under Run. Designed states: run in progress (stage, time so far, from job.started_at), run failed, file chosen (name, size, Replace), file refused (inline in its slot, from the upload or the file check), before validation, month closed (a reload opens the next month, run_month.pick_month). Accepted formats are in the upload slots; card 1 says Unilever only. Colours are the system tokens; the warm canvas stays. Against the prototype on purpose: the calendar factor stays unselected (run_month has no default), and the close text says what close_cycle does. "Output of the last step" shows the job's stages and exit code, not raw lines: GET /batch/job stopped returning them in e778f90 because they can carry internals. NOT built: Remove on a chosen file. It needs a new route, which moves the pinned routes_total 84, routes_require_sign_in 74 and routes_named_permission 59 (docs/CHAPTER4_CODE_FIGURES.json), so it waits for a decision. Verified on the real page with /batch/* stubbed in the browser, and one real Run Validation on the practice copy (plan there unchanged at 109 / 435,988). Generate, Run and Close were NOT pressed for real. Check on this laptop: scripts/check.sh --fast goes red on the invariants because the direct database host does not resolve here (no IPv6); blank SUPABASE_DIRECT_URL for the process. Plan unmoved.
Elevated cards (2026-11-05, in commit "Elevated cards on every tab, to the Data Management layout" on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; frontend CSS and JSX only): every section's heading, note, controls and table sit in one raised card, as on Data Management (Audrey's request). Shared in components/ui/ui.css: .ui-card.is-flush with .ui-card-intro, .ui-card-foot and .ui-card-table (a table runs edge to edge with no second card shadow), .ui-card-stack, .ui-card-head, .section-lede.ui-card-label, and .icon-tile (Data Management's .mb-tile recipe, moved). Summary cards, pagers and phone-width rows inside a section card drop to the nested depth. Restructured: Audit Log, User Management, SKU Management, Reorder (Recommendations, Decision log, Staff requests), the Reference Guide's toolbar, ABC (one month and Selected range). CSS only: Category Trends' chart panel, the SKU Forecast panels, the Dashboard's inner panels, notes and table views, the Dashboard toolbar (still sticky, no longer edge to edge; Dashboard.jsx still sets is-stuck, which now has no CSS) and Reorder's tab strip. Left on the background by decision: page titles and page-level actions, the Dashboard's question headings and footnotes. Left flat by decision: dividers in small summary cards, My Profile's aside items, the Reference Guide's term rows, the dashed sample-data banner. Del Monte's SKU Forecast empty state is now a solid card; the same class also draws "Choose a product" and its loading skeleton. Corner sizes on cards and panels: 3 (16, 12, 8; 20 views at 1440); Data Management's 12px month tile and stage bar are unchanged, and the toolbar and tab strip copy them. Verified 2026-11-05: frontend tests 235/235, build, oxlint no errors, check.sh --fast GREEN; before and after screenshots viewed at 1440, 820 and 500 on real page data captured read-only (0 write statements), with a stand-in sign-in and Data Management's /batch answers stubbed; no shadow clipped at any width; Dashboard toolbar sticky at all three; table headers, Reorder's Filter menu and the SKU search dropdown checked at 1440. No wording removed (static comparison of the JSX). NOT verified: a real sign-in; loading and error states in the new cards were read in code, not rendered. Data Management, My Profile and Cards held back keep the same layout and sizes, but their screenshots differ in isolated letters (0.03 to 0.14% of pixels, largest spot 17x20px); two runs of the same code match exactly, so it is not noise, and the cause is not identified. Plan unmoved. Side finding: Audit Log's Recent changes table is 128px wider than its card at 1440, so Details is reached by scrolling sideways; the table's room is unchanged (1110px).
Dashboard simplification (2026-11-05, on Main-Front-&-Back, not committed when written; frontend, plus one backend field and its tests): less text, and the page leads with what to do. Page top: one title and one line, the greeting gone. Hint lines and lines under card titles removed in all 7 question sections, except lines that carry a period. New action strip (HeroKpis ActionStrip): orders to act on, stock value above target, stock not sold. New field: GET /dashboard reorder_preview.action_counts {act_now, review_later, no_order} (backend/routers/dashboard.py _action_counts), the Reorder page's own rule, because the response sent 5 rows and no count of rows that order nothing; tests in tests/backend/test_dashboard.py and tests/invariants/test_a_plan_agreement.py (the latter compares it with GET /recommendations on live). The frontend needs a backend with this field: without it the Pending card shows no rows and the strip drops its first tile. Pending reorders keeps the plan's figure as its headline, 109 = 23 Act Now + 50 Review Later + 36 No order needed, the same as the Reorder page. FY card leads with sales to date, allocation and behind or ahead; the rest and the target buttons are under Details. Top 3 rows and an existing See all on Changes, Suggested orders and Stock with no sale; the top-seller card keeps its three class rows and its one-line definition on the face (the adviser's request of 2 Oct 2026, Audrey's decision 2026-11-05), its bars under Details. One note for Del Monte's empty cards, real data only; with synthetic data on those cards are as before. Stock count date once per section in a chip; a card reading another count keeps its own. The API's unusual-count note is at the top, and left the Inventory card's pill and the Provisional list. Reader-facing name is "top sellers" with its period (Tier A and Class A are off the page's face, still in hovers). Fix 10: 18 Critical = 10 below safety stock + 8 not in the stock count, said on the card only when the API's figures add up (Reorder's Not in Stock Count is also 8). "?" icons moved onto card titles and figures, which open the same text; no dotted underline on numbers (Dashboard only); question headings 2px smaller. Measured, Unilever at 1440 by 900: words 1,551 to 1,222; "?" 27 to 8; height 5,078 to 4,437 px (5.6 to 4.9 screens); first figure at 443 to 329 px; Suggested orders at 4,165 to 3,830 px. Del Monte: 1,052 to 724 words, 20 to 9, 3,505 to 3,001 px. Verified 2026-11-05 on real page data captured read-only (0 write statements), stand-in sign-in: both principals, synthetic on and off, at 1440, 820 and 500; admin and staff at 1440 only, staff by its permissions in the browser. Keyboard reaches an exact value; section chips, Details, target buttons and all three tiles checked at 1440. NOT verified: a real sign-in; an account without lp.view (its response was not captured); loading and error states. The Reference Guide's Pending reorders technical line now gives the three counts (Audrey's decision 2026-11-05); its definition and plain lines are unchanged. Pinned pytest totals in docs/CHAPTER4_CODE_FIGURES.json need re-pinning on a machine with data/raw (2 more tests). Plan unmoved. Side findings: Del Monte's demo order plan looks hidden behind the empty Suggested orders card, and its demo forecast list sits outside its card (both before this work too); ui/Greeting.jsx, kpiMath.urgencyParts and utils/piecesTotal are now unused; the donut says "Long tail" where labels.js says "Low sellers".
LIVE PLAN MOVED, observed 2026-11-06 (not by this branch; the plan: line above is left at March on purpose until the team says which plan stands). check.sh --fast RED on test_state_md_plan_line_matches_the_live_plan: live is rows=121 pieces=920486 cycle=2026-04-01 lp_run=7. From a full read-only backup of live at 06:15 UTC: run 6's March plan still has 109 rows and 435,988 pieces, but 73 rows are accepted, decided_by 'demonstration (' followed by Audrey's app account email ')', 2026-11-05 17:19 to 17:20 UTC; run 7 (scope both, 121 rows pending) was created at 17:24 UTC. No code on Main-Front-&-Back writes that decided_by label. Same day, on Main-Front-&-Back, not committed when written: Topbar.css paints the page canvas pinned to the window in place of the flat frosted --app-canvas-bar, which hid the canvas's top glow and left a hard line under the bar behind every page title (at 1440: #FFF5F0 to #FFEEE6 between rows 64 and 66; after, 1 to 2 per channel); --app-canvas-bar is now unused. Local practice database on Audrey's machine: PostgreSQL 17.11 portable at C:\Users\Audrey\pgsql17 (PG_BIN set for the user), backup backups/full_backup_20261106T061510Z (scripts.backup_everything, read-only, PASS), restored by scripts.local_app --reset: 62 tables, 549,961 rows (its scratch schema demo_revert_live_demo, 547,232 rows, is not restored); all 74 migrations already applied.
Forecast accuracy card moved (2026-11-06, on Main-Front-&-Back, not committed when written; frontend only): "How close the forecasts were" left the Dashboard for SKU Forecast, shown only while no product is picked, under the product table, now titled "Forecast by SKU" (coral top edge; its line keeps "in the current order plan"). Same component (RangeCards ForecastErrorSummaryCard), same controls, its two lists; data from GET /dashboard/accuracy (summary) over the SKU page's own range, so GET /dashboard's forecast_accuracy is now read by no page (still served, unchanged). A product picked from the over-forecast list opens on that page. New line under the card's title, from the response's coverage (utils/forecastAccuracyScope). Dashboard: the Forecast row is the forecast card alone, its foot linking to /forecast?view=overview (no product even if one was picked earlier in the tab; scrolls to the card; not shown for Del Monte). The card's frame is repeated in SKUForecast.css because Charts.css loads only with the Dashboard; its switches are 28px tall there. The selected-product view is unchanged (no diff from its first line on). Verified 2026-11-06 on a temporary backend over the local ssm_local copy, reads only (0 writes sent): 1440, 768 and 390, both lists, a pick from the list, Clear, the link with a remembered product, Del Monte; figures 10% / 35%, ₱63.8M / ₱48.0M, 73 products, the same as the Dashboard showed on live. Frontend tests 238/238, build, oxlint 0 errors (9 warnings, all there before). NOT verified: against live, a real sign-in, the card's load-error state. Plan unmoved.
abc-tab-edits merged (2026-11-06, merge commit d095fb7 on Main-Front-&-Back, local only, not pushed; frontend only): tfibasanc's 8010f11 from tamagaur/4ISA-CAPS2-GROUP-7 (ABC tab layout, "Could run out" for below safety stock app-wide, "Synthetic" renamed "Sample data" in the interface, labels.js STOCK_STATUS_LABEL / abcMonthViewLabel / TO_BE_CONFIRMED, getFsn removed; nothing called it). One conflict, Dashboard.jsx: this branch's Slot and STORY.abc kept, the branch's "Sample data reaches the charts..." title applied. The uncommitted accuracy-card work above sits on top of the merge, unchanged. Verified 2026-11-06 on the merge plus that work: frontend tests 238/238, build, oxlint 0 errors (38 only-export-components warnings across src, none in a file the merge touched). NOT verified: the ABC tab in a browser. Plan unmoved. Side finding: labels.js's glossary and the Reference Guide's WAPE entry still place the company-wide accuracy card on the Dashboard.
kelvin-be merged (2026-11-06, merge commit 5aec9a0 on Main-Front-&-Back, local only, not pushed): Kelvin's 19 commits from tamagaur/4ISA-CAPS2-GROUP-7 kelvin-be (merge base f89c044), no conflicts. After it, everything outside frontend/ except STATE.md is identical to kelvin-be (backend, scripts, tests, CLAUDE.md, migration 0075); 25 frontend files differ, this branch's own work since f89c044. The uncommitted accuracy-card work sits on top, unchanged (STATE.md and SKUForecast.jsx combined without conflict). Verified 2026-11-06: frontend tests 246/246, build, oxlint 0 errors (38 warnings, as before). NOT run here: the backend tests (the code is kelvin-be's; its own record is above); the merge applied no migration (0075 still not on live). The backend on :8000 was started before the merge and still runs the old code. Plan unmoved by this merge. Side finding: the LIVE PLAN MOVED line's 17:19-17:24 UTC writes fall inside kelvin-be's one-month demonstration on live (17:16-17:26 UTC, recorded as undone); whether live is back at 109 / 435,988 was not checked.
ADVISER FEEDBACK (Sir Catubag) implemented 2026-11-09 on Main-Front-&-Back, NOT committed (built on 066efe6; carried, still uncommitted, onto kelvin-be 72245b2 on 2026-11-14 by a three-way merge, the two WAPE-wording conflicts in DataDictionary.jsx and labels.js kept local; findings, phases and Yuan's handoff in docs/ADVISER_FEEDBACK_PLAN.md, untracked). Frontend only: no backend, migration, calculation, API contract or permission changed; no plan figure moved. Team decisions, Audrey 2026-11-09: CALENDAR year (Jan-Dec), so every visible FY/fiscal label is a plain year (AnnualViewChart, HeroKpis, Dashboard, DataDictionary); Act Now = undecided rows below target stock that order something (the existing rule; backend dashboard._action_counts mirrors it). Read-only on live 2026-11-09 (lp_run 6, 109 rows): 23 rows below target, all 8 not-in-count rows among them (each CRITICAL, pending, ordering), so the adviser's 31 double-counts; RE-READ 2026-11-14 on lp_run 10 (read-only, counts only): Act Now 20 (= /dashboard act_now 20, critical_count 15), 8 not in the count: 3 CRITICAL and in Act Now, 5 PLANNED with ss_i and rop_i 0 and no order, so those 5 carry the red not-in-count marker but are not in Act Now (the adviser asked for all 8 there: decision open); the ABC ring filters 'Changes in the top sellers' only. DONE AND BROWSER-CHECKED (a side copy on the practice database, backend :8001 with its own key, frontends :5174/:5175; no real sign-in): F6 every not-in-count marker red (Reorder KPI card, table chip, drawer note, bulk-accept warning, filter chip, Dashboard mini-list, SKU Forecast table); utils/reorderView.js actNowSummary feeds the Act Now card and the table heading; red sub-line 'Of which N are not in the stock count (treated as 0).'. F3 'sample data' on the annual chart's year-on-year pill and bar values, '(sample data)' on 2021/2022 in the picker and quick ranges, ABC 'placeholder' -> 'sample data' and visible under the class badge, the banner sentence corrected, SKU Forecast 'Preview' -> 'Recalculated' for the real-sales recompute. F5 ring class A/B/C filters the changes card ('Class B · Clear' chip; keyed to the request; Enter works). F8 Category Trends passes ?category= (UNCLASSIFIED = Unilever products with no category_path), resets the selection on a new answer, drops old tables on a failed load. F4b ranking lines on Suggested orders (urgency, then revenue share x pieces short of target stock) and on Changes (biggest revenue change first). F7a 'As of' line on SKU Management; F7b the ABC card note on its face; F7c new TopSellersByPeriod card on SKU Management (GET /abc classification_period, ABC permission). F9 one finding line per Dashboard section (summary, sales, orders). F10 on the face: stock value an estimate, forecast check team-adopted, forecast range assumes independent misses, cost/capacity placeholders, Tier A rule sign-off pending (TierBasisLabel, every page). F2 accuracy card: direction sentence counted from by_month net_miss_pesos, 'Miss ... (WAPE). A forecast is an estimate of customer demand, not a sales target.', allocation no longer called a target, Reference Guide location fixed; WAPE kept. Checks, run once at the end: oxlint exit 0 (38 warnings, the same 38 as 066efe6), npm test 265/265, npm run build OK, check.sh --fast GREEN; check.sh --full NOT RUN. Re-run once on the merged tree 2026-11-14: oxlint exit 0, npm test 266/266, npm run build OK with VITE_API_URL set (the build now refuses without it), check.sh --fast GREEN against lp_run 10; browser checks not repeated. The practice copy withholds forecast error for ranges reaching its generated March 2026, so the F2 card was browser-checked on Jan-Dec 2025. WAITING ON YUAN: F4a idle-stock history (BE-3 GET /inventory/history) and F7d stock-outs (BE-3, BE-4); BE-2 recalibration is his; BE-5 open (can real-mode /dashboard send synthetic_months for Unilever?); BE-1 not needed (calendar year). OPEN QUESTIONS: Q3 error metric (WAPE kept), Q6 stock-out wording, Q7 which build the adviser saw, Q8 sample-data switch at the defence (kept).
MERGE 4 2026-11-25 (local, NOT pushed): tamagaur/kelvin/calendar-year-dashboard e4cf396 (Maica, 2026-11-24, 'Clarify dashboard reorder flow', based on cad89a0, so without MERGE 3) merged into Main-Front-&-Back. 4 blocks in 3 files, all from her edits to the four-KPI-card top this branch replaced: the Reorder top stays tfibasanc's Act Now card + strip (Audrey's MERGE 3 choice), so her 'Below Target Stock' card title is not used; the table heading stays 'Act now' (its rows include out-of-stock rows, so 'Below target stock' would not describe them); her 'Other planned orders' wording (already in the table group row) applied to the strip item and its filter label; reorderView.test.js imports both sides plus her recommendationReasons. Everything else of hers merged cleanly (Dashboard, HeroKpis, DataDictionary, ReorderReviewDrawer reasons, 'Suggested quantity: 0', urgency.js, labels.js). Local kelvin/calendar-year-dashboard (a67b670) not updated. Checked: frontend 295/295, build OK with VITE_API_URL set, oxlint 0 errors (warnings pre-existing). check.sh not re-run. Plan unmoved (frontend only).
MERGE 3 2026-11-20 (local, NOT pushed): tamagaur/dashboard-edits 158459e (tfibasanc, 2 commits, based on 8010f11: backend/act_now.py + reorder_preview.act_now, the Reorder page's Act Now card ReorderActNowCard.jsx, out of stock first and red, label 'Out of stock (not counted)') merged into a LOCAL kelvin/calendar-year-dashboard (from tamagaur cad89a0) as a67b670 (8 blocks in 4 files: Kelvin's action_counts split and Annual sales + Inventory hero row kept, actNow added to the Pending reorders card; the 'Of the N shown' strip stays removed per f89c044), then that branch merged into Main-Front-&-Back (16 blocks in 8 files). Audrey chose tfibasanc's Reorder top section (Act Now card + Review later / No order needed / Total to order strip) over her four KPI cards; actNowSummary/actNowHeading/notInCountVsActNow stay in reorderView.js, unused by the page; two source-text tests repointed to the card. Colours keep Audrey's tokens. Checked: frontend 293/293, build OK, oxlint no errors; backend test_act_now + test_dashboard + test_recommendation_decisions 180/180; check.sh --fast GREEN against live (8 of 8). Open: the dashboard's Pending reorders card now shows both action_counts.act_now (Priority rows, below target and undecided) and act_now.total (backend/act_now.py, also out of stock), two different 'Act now' counts. FULL CHECK 2026-11-20 on e3df759: check.sh --full RED, 12 of 13 PASS (pytest 2901 passed, 21 skipped; frontend 293/293; build OK; manuscript 193 agree, 72 disagree all on record). The one FAIL is Chapter 4 pytest totals: collected 2964 vs pinned 2956, +8 = 2 tests from 09ef00c (calendar-year branch) + 6 from 158459e (dashboard-edits), both newer than the f647865 pin. Not re-pinned (python -m scripts.chapter_figures --write), awaiting decision. smoke_api 14/14 PASS.
MERGE 2 2026-11-19 (local, NOT pushed): tamagaur/kelvin/calendar-year-dashboard cad89a0 (6 commits, based on afc4d7e) merged as 4ad9a72. 27 conflict blocks in 9 files. Kept Kelvin's behaviour: calendar years lead the quick ranges and the default is Jan-Dec of the latest overall data year; the allocation card follows the selected calendar year (calendarYearView.js); reorder actions lead the KPI row; footer next-page links (navigation.js). Kept Audrey's: no fallback month (his branch predates its removal; quickRanges returns [] without a latest month, the layout reads initialCoverage), sample-data year labels, the summary finding line, the DATABASE OFFLINE status, and the plain-year wording ('2025 sales', 'allocation level') over his 'Calendar year 2025' / 'SSM target'. The sales finding now reads the selected-year view (the allocation no longer carries ytd_sales). Checked: build OK, 283/283 frontend tests, tests/backend/test_dashboard.py 131/131; live GET /dashboard answers Jan-Dec 2026; check.sh --fast GREEN against live (8 of 8, 171 s). Open: under All principals the annual series counts only months both principals reported (2023 9, 2024 2, 2025 6 months, no 2026 row; existing backend behaviour, unchanged here), so the 2026 default shows no combined 2026 sales on the card.
MERGE 2026-11-19 (Audrey's Main-Front-&-Back, local, NOT pushed): adviser work committed as 5290192, then tamagaur/kelvin-be f647865 (20 commits) merged as 87c115c. Two conflicts, both kept: Charts.jsx ABCDonutWidget takes Audrey's filterTier/onFilterTier AND Kelvin's planningNote; DataDictionary.jsx WAPE text is Kelvin's. Checked: frontend build OK; 274/274 frontend tests (the 4 render tests fail only when run from a lower-case c: path, the Windows two-React case the test names); every API path the frontend calls is one of the 95 routes; smoke_api 14/14 PASS against live (/recommendations 115); 511 snake_case keys read by the frontend: none missing from the backend (12 not in live responses are computed in the page, preview fixtures, or script outputs served as JSON); check.sh --fast GREEN against live (8 of 8, 299 s, 41 invariant tests). Not deployed.
PHASE 1 of the pasted execution plan of 2026-11-14 (its section H), started 2026-11-14, PAUSED, no file edited: Task A (annual chart) verified, no change; Task C found one wording defect, not yet fixed: RangeCards.jsx IdleStockCard Details reads "{never_sold} products with no sale in the window; the other {products - never_sold} stopped selling", but every product on the card has no sale in the window, and never_sold means no real sale on record at all (migration 0050, last_sale IS NULL); Task B (inventory validation read) not finished, its background read stopped; Tasks D-G and the verification pass not run. D1-D6 undecided. 2026-11-16: completion plan given to Audrey in chat (25-item defence-readiness scorecard, 9 points of 25 today; 80% = 20 points, reachable without BE-3/BE-4 or SSM inputs).
Dashboard action strip removed (2026-11-06, on Main-Front-&-Back, not committed when written; frontend only, the user's request): the three tiles above the Summary cards (Orders to act on, Stock value above the 3-week target, Stock not sold in 6 months; HeroKpis ActionStrip, from the Dashboard simplification line above) are gone, with the component and its CSS. Their figures stay on the cards below them: Pending reorders' Act Now, Stock cover's above-target line, Inventory value's not-sold bar. GET /dashboard reorder_preview.action_counts is still read, by Pending reorders. Verified: frontend tests 246/246, build, oxlint 0 on Dashboard.jsx and HeroKpis.jsx. NOT viewed in a browser. Plan unmoved.
One chart motion on every tab (2026-11-06, on Main-Front-&-Back, not committed when written; frontend only, the user's request "graphs load with an animation … uniform in motion"): every graph draws in with the same timing: 700 ms, cubic-bezier(0.22, 1, 0.36, 1), starting 150 ms after its card, each further series 90 ms later (capped at 3 steps). Values are in theme/motion.js (Recharts, chartAnim/zoomAnim) and in the --chart-draw-* tokens in index.css (hand-built bars: classes chart-grow-x / -y / -mid and chart-sweep, a clip reveal, replayed by data-enter-cycle). Every Recharts series that had isAnimationActive={false} (in Charts, AnnualViewChart, CategoryTrends, DemoForecasts, ParetoCurve and RangeCards, and SHADE_ONLY in ui/lineDesign) now uses chartAnim. The hand-built bars (Dashboard summary cards, tier, share, policy; ABC stock check and brand bars; accuracy miss bars; Reorder weights; KPI sparkline; the change strip; the ABC ring) now use the classes, and the old tier-bar-grow and bar-grow-x keyframes are gone. Card frames share the curve (460 ms). Reduced motion turns all of it off. Guard: src/theme/motion.test.js (the CSS and JS values agree; every Recharts series spreads chartAnim/zoomAnim). Verified: frontend tests 251/251, build, oxlint 0 errors. NOT viewed in a browser. Plan unmoved.
ABC headings in the Dashboard's system (2026-11-06, on Main-Front-&-Back, not committed when written; frontend only, the user's brief with ABC_Classification_Heading_System_Prototype.html): page title as the Dashboard's (coral bar, 30px navy, "Classification" coral serif italic; "the most sales" in the accent in the subtitle, which stays dynamic). Three sections, each a question over its cards with a rule and a period tag: "Do the top sellers have enough stock?" (grey "Stock counted <date>", said once: the card's "Stock counted …" line and its header's "count …" are gone, the plan stays; the old title "Stock check: top sellers" is gone), "Which brands (or categories) bring in most of the sales?" (drawn by ParetoCard, tag = GET /pareto's own window; the card's subtitle, the same question, is gone), "Where does each product rank?" (tag = the ranking's period). A "Ranked on the 12 months to <month>" line over the summary cards was added, then removed again the same day (it repeated the subtitle). Summary labels 12px uppercase (scoped to .abc-summary-grid). Selected range view: the same, teal tags of the range; its curve and Class A changes card labels became the section questions. Shared, opt-in, in ui.css and ui/SectionHeading.jsx (.page-header.is-accented, .ui-section, .section-heading, .section-card-title, .card-accent-top); the Dashboard keeps its own copies, untouched. No figure, calculation, control or link changed. Verified: frontend tests 251/251, build, oxlint 0 errors (38 warnings, none in these files). NOT viewed in a browser. Plan unmoved.
ABC charts corrected (2026-11-06, on Main-Front-&-Back, not committed when written; frontend only, the user's brief after a critique of a redesign picture): Stock check bars are each status's share of sales on a fixed 0-100% scale (utils/stockBarScale.js shareBarWidth, tests in stockBarScale.test.js); they were the product count against the largest count (48 of 93 drawn as half the track beside "21%"). No minimum width; a faint 0-100% track with a "0% ... 100% of sales" scale over the column; shares only in the Share of sales column (the bars never carried a %). "Can't check yet" (and "Not in the latest stock count" without lp.view): a divider above and a hatched grey bar, count and share unchanged. Phones keep the bars, on their own line (they were hidden at 600px and below), and the column header now wraps (it ran ~20px past the card). Sales by brand: horizontal rows (name | bar | share at the bar's end), 16px bars on one linear scale from one baseline, a dashed line in the top group's plum after its last row labelled with its combined share, "Others (N)" hatched with a muted name and not clickable, hover and focus on clickable rows only; the sentence no longer repeats the period (the tag has it). The code had vertical columns with a bracket and no "Top 5 brands" box: the picture critiqued was a redesign, so the box needed no removal. Table view, toggles, drill-downs, data and calculations unchanged. Verified: frontend tests 255/255, build, oxlint 0 errors (38 warnings, none in these files); the two charts rendered with the app's CSS in headless Chrome at 1440 and 390 px on the critique's sample figures (not the signed-in page): every bar within 0.01 of its share, one baseline, no page overflow at 390, rows at least 24 px. NOT viewed on the real page. Plan unmoved.
Governance (2026-11-02): docs/DATA_GOVERNANCE.md; roles named (team's own assignment; data owner Sir Abe has not acknowledged), retention and notice written, G2/G3/G5/G6/G7/G8 done, G4 open (backup list attached, nothing deleted), G13 handover open. G8 startup checks are on Main-BE (not deployed). G7 first review run 2026-11-02 (5 accounts, all admin, 2 to confirm, none removed); G12 answered (personal names present, 0 phone or email values in the customer, outlet, invoice and salesman fields of public or the raw files; 2,436 raw cells with a street-style word not read one by one; minimisation open); G4 table corrected (74 folders: 7 keep, 58 delete, 9 not governed, 653.81 MB; nothing deleted). Decisions never reach the forecast or safety stock; an accepted order becomes an expected receipt in the next opening stock (live holds none).
Chapter 4 code figures (2026-11-02): docs/CHAPTER4_CODE_FIGURES.json pins route count and sign-in split, @cached GET routes, opt-in list size and the pytest totals, each with its command; scripts/check.sh fails on drift (python -m scripts.chapter_figures --write re-pins). Frozen rows behind the 51 pinned figures are tracked in docs/published_snapshot_2026-10-24/ (trimmed columns), so a clean clone runs the pinned-figure check. TC82 (rollover scratch test) passes 61 of 61 after app.users was named in five queries.
  Latest 4: D3 per-SKU cover in pieces, D2/BE-2 Del Monte class changes, D1 audit-log session cap, D4 range-card cache.
  Then (2026-10-28): lp.view gate on error-decomposition + /inventory/current + the /dashboard demonstration plan; lp.decide implies lp.view (permissions.IMPLIES).
Connection route (2026-11-04): SUPABASE_DIRECT_URL now holds the session pooler (aws-0-ap-south-1.pooler.supabase.com:5432); the name is historical. db.<ref>.supabase.co has an AAAA record and no A record, and this network has no IPv6 route. The API server reads only SUPABASE_DB_URL (6543, unchanged). Compared through the new route: all 104 tables match the baseline, plan unchanged. Proves the route from this laptop, not from Render. Three stale worktree .env files still name the direct host (dsd-blank-capture, dsd-e2e-audit, dsd-fe-merge).
Singapore move, preparation only (2026-11-04): baseline, dump (session pooler, 13.4 MB, 63 tables, 547,449 rows, counts equal the baseline) and gap list are in local/sg_migration_2026-11-04/. Nothing restored, no new project. Any restore must lock the Data API default privileges first (GAP_LIST.md step 4).
Practice path on the pages (2026-11-04, on Main-BE): scripts.local_app serves the pages from ssm_practice, gated by backend/practice_copy.confirmed() (the forecast's own connection test), every answer labelled X-Practice-Copy, a banner on every page. Copy-only mart.data_kind (scripts/local_pg.py) makes the marts count the generated month. Live and every other database: same SQL, no connection made for it. Pages move at Run, not at Close. Reorder page shows "0 accepted, 0 dismissed, 109 not decided" from GET /recommendations?cycle=current. /batch/files checks a file before keeping it (scripts/check_upload.py, the loader's own rules; docs/RAW_FILE_REQUIREMENTS.md). Body label (backend/practice_copy.PracticeBodyLabel, copy only): every 2xx JSON answer carries practice_copy, and dated objects say generated_sales_month or rests_on_generated_sales. practice_artefacts now reads the body and calls the routes with real identifiers (it had counted nine 404/422 answers as clean). Stock count slot: the loader reads an SSIS --file (scripts/load_slices.py extract_soh, run_incremental, and since 2026-11-04 run_full: a 324-sheet --all-slices dry run on the throwaway database staged the given workbook in place of data/raw's, 162 slices, 0 refused; not run as a write). The data/raw manifest for 2026-02 + 2026-03 is unchanged, sha256:241d07e1..., measured 2026-11-04 on this tree.
  Forecast error on the copy (2026-11-04, hard rule 2): withheld with its reason, never labelled. backend/practice_copy.withhold_accuracy, in the copy-only middleware, no query changed: a range reaching a generated or uploaded month (/dashboard forecast_accuracy, /dashboard/accuracy at every level, the four /dashboard/error-decomposition routes), stored mase/mape/holdout metrics/confidence band dated on or after it, the undated evaluated and unreliable counts, "(MASE x)" in text, and error lines in the panel's job log. A range ending Feb 2026 showed 10.29% and 32.28% at the time of this entry (now 8.5% and 32.0%, run 21; run 16 since 2026-11-10; it was 10.07% and 35.22% on run 11). Uploaded sales count because nothing can tell a real file from a made-up one (found by walking one: 11% and 37% and "Error 36.1%" on February relabelled March); scripts/cycle_feedback counts those rows too (0 of 37,149 on live). Stays on the page: which products are planned or left out by the MASE test, and the threshold.
  Live unchanged, 12 GET answers byte-identical between f965489 and this tree in a READ ONLY transaction, label not mounted, plan 109 / 435,988.
  Sign-off on the copy: the system signs (scripts/practice_signed_load.SYSTEM_SIGNER), audit_log and etl_load_event carry that name, _signoff_practice_auto.json keeps the record and who pressed Run; --practice-auto-sign is refused on any other connection. The dry run is gone from this path, so workbooks are read once. Measured in Chrome: one count 466 s (763 s before), a sales file 189 s and 200 s, no file 165 s and 141 s (112 s measured earlier).
  plan_state on GET /recommendations (copy only, so live's answer is unchanged): the Reorder page says "This plan (2026-04) is run, not closed. 2026-03 is closed." The panel names the same two months: "Last month's plan" and "On the Reorder page now". The two months differ on purpose: the page moves at Run, the panel at Close.
  Open, report only: decisions are allowed on any pending row of the newest cycle (recommendations.py _UPDATE_DECISION_SQL), so April's rows can be decided before March closes and March's cannot be decided once April runs. Not changed.
  Verified 2026-11-04 on this tree: check.sh --full once, RED on 1 test of 2477 (test_secret_redaction: the word "body" in a log message from 1e9f24a) and on the pinned totals it drifted; every other step passed. Message reworded, that test file re-run and passing; the whole suite was NOT re-run after that one-line change. practice_artefacts: the full run ended on a false alarm from its new check, which was then corrected; after that the route check alone passed (51 GET: 48 read, 3 refused, 0 failed) and the full month was not re-run. Chrome walk, every page, in the report of this session: count file, sales file, reset, Generate, Run, Close. Not walked: the Del Monte view, a person deciding a row, reopening a cycle, any other machine, the deployed service.
  Measured 2026-11-05 at 77a5707: check.sh --full on the working tree GREEN, exit 0: 2459 passed, 18 skipped, 0 failed of 2477 (12 invariants + 2447 passed and 18 skipped in the suite). Same command on a fresh clone of Main-BE (own .venv and npm ci, only SUPABASE_DB_URL set, no .env, no data files) RED: 5 collection errors stopped the suite and 9 invariants errored, so no clean-clone total exists. SUPABASE_KEY is required by analytics/config.py, and JWT_SECRET_KEY by tests/backend/test_reorder_approval.py:40 and test_reorder_requests.py:41 at import; check_helpers names only SUPABASE_DB_URL. The pinned 2450 / 21 / 2471 is arithmetic (scripts/chapter_figures.py), not a run. The three things it stopped at (practice_artefacts, the lockdown migration, the known issues) were done later on 2026-11-05, next entry.
  Measured 2026-11-05 at fb2ff86 (final tree of that session): practice_artefacts, whole run, EXIT 0 (51 GET: 48 read, 3 refused, 0 failed, {"unlabelled": []}; plan 2026-03 109 rows / 435,988 pieces, 2026-04 121 / 1,213,168). check.sh --full on the working tree GREEN: 2462 passed, 18 skipped, 0 failed of 2480 (12 invariants + 2450 suite). A first --full run at the commit before the re-pin was RED on the pinned totals only (3 new tests); re-pinned, the whole check re-run green. check.sh --full on a fresh clone of fb2ff86 (own .venv, npm ci, SUPABASE_DB_URL + SUPABASE_KEY + a throwaway JWT_SECRET_KEY, no .env, no data/raw) GREEN: 2453 passed, 21 skipped, 0 failed of 2474 (12 invariants + 2441 suite) = the pinned clean-clone totals. Those three variables are prerequisites (KNOWN_ISSUES B1, B2).
  Provenance of the clean-clone total (settled 2026-11-05): 2453 passed, 21 skipped, 0 failed of 2474 was measured on a clone of fb2ff86. 935e0f9 differs from fb2ff86 in STATE.md alone (git diff fb2ff86 935e0f9 --stat), and the only thing tests read from STATE.md is the `plan:` line (tests/invariants/test_a_plan_agreement.py), which that commit did not touch. So the number belongs to the tree of 935e0f9 as well. The later commit of this date changes scripts/check_helpers.py, scripts/check.sh and adds scripts/rehearse_0075.py with no new test; no clean clone has been taken at that tip.
  0075 prepared, NOT applied (2026-11-05): full backup backups/full_backup_20261104T175951Z (the folder's stamp is UTC; all tables checked against live). python -m scripts.rehearse_0075 --backup <that folder> restored it into a database on 127.0.0.1:55432, fingerprinted every table, view, sequence, function, default and schema privilege of app, public, mart, demo against live (one READ ONLY transaction): 0 differences before; applying 0075 changed exactly two things: PUBLIC lost EXECUTE on public.inventory_fact_count_month, and role postgres gained the default that denies PUBLIC EXECUTE on future functions. Nothing else moved (anon, authenticated, service_role, row-level security, tables, sequences). Supabase's own roles and schemas are not compared (not restorable locally, not the migration's). Live ledger: 75 rows, 0074 the latest, 0075 the only file pending. A pending 0075 breaks no check: it blocks a real load on public ("refusing: migrations pending on public", run_canonical_load.py:2141) and makes any --schema-only apply it together with whatever else is pending, so it must go first. Side finding: a scratch build on live (scripts/rehearse_fills.build) would apply 0075 to the scratch schema, and its ALTER DEFAULT PRIVILEGES is database-wide for the role, not schema-scoped; the guard (assert_scratch_migrations_safe) looks only for explicit schema names and passes it. Not changed.
  Measured 2026-11-05 at 2de2a76 (final code tree of that session): check.sh --full on the working tree GREEN, exit 0, one run: 2462 passed, 18 skipped, 0 failed of 2480 (12 invariants + 2450 suite), pinned totals unchanged (no test added). Required-variable step passed. The commit that records this line differs from 2de2a76 in STATE.md alone.
  Measured 2026-11-05 at fcb5220 (the tip of Main-BE): check.sh --full on a fresh clone (own .venv, npm ci, SUPABASE_DB_URL + SUPABASE_KEY + a throwaway JWT_SECRET_KEY, no .env, no data/raw) GREEN, exit 0: 2453 passed, 21 skipped, 0 failed of 2474 (12 invariants + 2441 suite). This is the first clean-clone run of the B2 tip; the manuscript total belongs to it.
  0075 NOT on live (read-only catalog check 2026-11-05, after the brief said Kelvin had applied it): schema_migrations 75 rows, newest 0074; inventory_fact_count_month ACL is NULL (PUBLIC keeps EXECUTE); no global default denying PUBLIC EXECUTE for role postgres. The 'Next free migration' line below is therefore still right. Sweeps of 2026-11-05: chapter_figures/CHAPTER4_CODE_FIGURES.json `command` of the derived clean-clone and failed pins now says DERIVED, not run (values unchanged); REHEARSAL report rows corrected; live objects with no repository script: service_role's missing SELECT/INSERT/UPDATE/DELETE (earliest evidence backups/full_backup_20261002T160122Z; who applied it unknown). 
Verified 2026-11-10 after the re-plan: scripts/check.sh --fast GREEN (plan line vs live, 51 pinned figures, Chapter 4 figures, 13 invariants). --full NOT run this session.
Next free migration: 0079. 0075-0078 WRITTEN NOT APPLIED to live (2026-11-11): all four go together through scripts/apply_final_bundle.py (FINAL BUNDLE above); 0077 the decomposition's safety stock follows the level, 0078 RLS on the demo schema. 0076 (forecast_challenger table, additive, RLS on, WRITTEN NOT APPLIED to live 2026-11-10) waits behind 0075 because the runner applies every pending migration; applied only on the throwaway copy ssm_challenger. 0075 (Data API lockdown, catalog-driven, WRITTEN NOT APPLIED 2026-11-05) is in the repo: against live it is not a no-op (it revokes PUBLIC's EXECUTE on public.inventory_fact_count_month, a trigger function anon could reach through the default PUBLIC grant, and sets the missing default for new functions; tables, sequences, service_role and row-level security already match). Applying it alters live: Kelvin's go. Exercised on a disposable database on 127.0.0.1:55432 only (the throwaway server now also holds empty roles anon, authenticated, service_role). 0074 (product_demand_view and bo_monitoring_view read real rows only) APPLIED to public 2026-11-04 (backup backups/tables_20261103T174346Z with the old view definitions): rows 43,155 to 26,273 and 138 to 20, each equal to the real rows; plan and the 51 pinned figures unchanged. 0073 (comment-only, corrects 0062's "nothing reads it") APPLIED to public 2026-11-03 (backup backups/full_backup_20261102T170343Z). 0070 (dismissal requests + stock observations), 0071 (notification bell) and 0072 (audit_log append-only triggers) are APPLIED to public 2026-11-02 by Kelvin's go-ahead (additive: 0 rows written, audit_log 120 rows unchanged, lp_recommendation 289 unchanged; UPDATE/DELETE/TRUNCATE on app.audit_log confirmed refused). The files are on Main-BE (pushed 2026-11-02).

Review flag (2026-11-03): the collapse rule no longer needs 12 months since the first sale; it uses the months a product has (more than 3). WRITTEN to live 2026-11-03 for cycle 2026-03: 64 flagged of 189 (was 62): 27 of the 109 planned (was 25; 82 not flagged), 37 of the 80 not planned (unchanged; 34 not flagged, 9 not assessed). GET /recommendations serves the 27 on items and, since 2026-11-03, the 37 on not_planned (needs_review, review_reasons, review_over_run_months, review_collapse_ratio; 34 false, 9 null, read against live). API only; no page shows the 37 yet. The plan does not read the flag.
GET /recommendations not_planned (2026-11-03): the Tier A products with no plan row, 80 for cycle 2026-03 (66 MASE gate, 9 insufficient data, 5 dead), each with stock and recent sales, no quantity. API only; no page shows it yet.
Dependence figures (2026-11-03), pinned in docs/CHAPTER4_CODE_FIGURES.json with their query: for the 109 planned products the 2 March count is 3.7x the 3 February count and 3.0x the 6 April count; the requirement at those levels is 1.67M and 1.54M pieces.

Reviewer claims on Chapter 4, settled 2026-11-03 (read-only; manuscript not edited): need_i does NOT double-count (F_i is the month, T_i the 8 business days after it; the plan stands). No code splits the month's order into weekly POs; the comments that said so are corrected (see Manuscript figures pinned). The weekly reading is SSM's stated practice, neither implemented nor verified by the system. Whether SSM orders weekly or monthly only SSM can answer.
  Manuscript figures found wrong or unsupported, with corrections in that session's report: seasonality "10 of 132 vs 26 by chance" (no query behind it; live 3 of 72, expected 1.8 on the label's one-sided test), the 76,522 vs 2,009,490 comparison (97.0% of staged is ssis_summary; 27,282 of the 76,522 are not in the staged count), the -22.6% / +14.1% pair (mixes two readings of the rule; consistent pairs -7.1 / +14.1 or -22.6 / -2.2), 10 vs 18 below safety stock (18 = 10 counted + 8 absent from the count read as 0).
Manuscript figures pinned (2026-11-03), each with its query in docs/CHAPTER4_CODE_FIGURES.json (python -m scripts.chapter_figures --measure ID; check.sh fails on drift):
  one-delivery sensitivity max(0, F + w*L + SS - S) over lp_run 6: 292,268 in whole case packs (289,068 before rounding), against 435,988 (431,443); an alternative, not adopted, not written; SS kept as stored and no ceilings applied. Its query rebuilds 435,988 as a control.
  seasonality: 3 of 72 testable in the 132, 5 of 110 in the 189. The 'Repeats yearly' label is one-sided, so chance gives 1.8 and 2.75 (P(X >= k) 0.27 and 0.14: nothing beyond chance); the two-sided 3.6 and 5.5 are pinned beside them as not the label's. No hit is negative, and the pin fails if one appears. Critical: 10 counted holding 3,189 pieces, 8 absent read as 0 ordering 73,044, total order 118,644. Category sum 392,655,664.45 against net 391,113,139.25, gap 1,542,525.20.
GET /policy-comparison pesos (2026-11-03): `readings.rule_read_as_average` (-22.6 / -2.2) and `readings.rule_read_as_peak` (-7.1 / +14.1), each with its own average and peak; the old top-level average, peak and headline are gone, so the mixed pair cannot be read from it. No page calls this route: the Dashboard widget reads GET /dashboard's policy_comparison (target stock against 3 weeks, pieces: 19.7% more, 3.59 weeks), unchanged. reports/figures/fig_o draws one row, rule read as a peak (-7.1 / +14.1), with the other reading in its source note. Tables 4.2.22 and 4.2.25 of the manuscript still carry the old pair until the manuscript is edited.
Frontend text (2026-11-03, no behaviour): MASE is worded as the backend words it in every user-facing string; nothing says the order is split into weekly POs; the policy card says weekly ordering is unverified. Not deployed; Audrey's unpushed page changes may touch the same lines.
Opt-in tests (2026-11-03): scripts/check.sh --optin runs the 18 (marked in scripts/known_opt_in_skips.txt) on database ssm_optin on 127.0.0.1:55432, restored from backups/full_backup_20261102T170343Z plus pending migrations, 18 of 18 pass; it drops ssm_optin and stops the server only if it started it. Nothing connects elsewhere (scripts/optin_guard.py; a refused attempt fails the run). The tests refuse any other server when opted in by hand. That proves them on a disposable copy, not on live, where they must never run. The backup is git-ignored: on a machine without it the command fails, it does not skip. python -m scripts.rollover_scratch_test run directly is now refused anywhere but 127.0.0.1:55432. The database is dropped whether the run passes or fails, and one that cannot be dropped fails the run. Rollover: 61 checks, 60 with --keep (it leaves out the drop check; that is the 60 in the 2026-10-30 QA report). docs/TEST_PLAN.md records the 18 as Pass (R2-e, 2026-11-03).
Deployed Render backend (logincred.onrender.com, probed 2026-11-03): NOT redeployed. No security headers, GET /notifications 404, GET /recommendations/dismissal-requests 405; so it predates cd8988e (2026-10-31). Its data routes were not read (no token used).

Pinned (published) figures: docs/PUBLISHED_FIGURES_SNAPSHOT_2026-10-24.json, frozen rows in
  docs/published_snapshot_2026-10-24/ (tracked, trimmed to the columns the check reads). Headline as pinned now (the JSON, re-pinned 2026-11-12): MASE < 1 for 115 of 175, median 0.755 (the manuscript's 109 / 0.827 is a held disagreement); Tier A exceeds safety stock 852 of 4,370 months. Until 2026-11-17 this line said 109 of 175 and 749.
  Verify: python -m scripts.snapshot_published_figures --verify   (or scripts/check.sh --fast, which runs it)
  Loading March 2026 sales moves the live marts, never the pinned figures.

Weeks of cover: ONE basis, pieces over pieces (Dashboard 7.06, 2026-02 count, 12 months to 2026-02); the pesos basis gives 6.21. Del Monte has no pieces, so its card stays pesos. Two measures, two windows: Dashboard 12 months, Reorder page 3 months (docs/LIMITATIONS.md).
opening_basis (2026-11-03): no live cycle is closed (planning_cycle has 0 rows), and all 6 live lp_runs predate the field (0069). Closing 2026-03 from lp_run 6 as it stands records NULL in planning_cycle.opening_basis, with the count's period and date filled. No reader uses that column: the API derives 'count'. A cycle planned by current code records it. Not changed: run 6 does not hold the value. Open for Kelvin: leave it NULL, or have close_cycle.RECORD_SQL record 'count' when a run has a count period and no basis (runs before 0069 could only start from a count).

Open defects (2026-11-05): KNOWN_ISSUES.md: 9 left (A7 C1 M1 M2 M3 P3 D1 B1 B3; B3 the scratch-build guard misses default-privilege statements; B2's fix has no test; D1 the decidability rule, recorded in the wording given and not implemented; B1 import-time JWT token stops collection on a clean clone). B2 fixed 2026-11-05: check.sh now names SUPABASE_KEY and, with --full, JWT_SECRET_KEY. T1 fixed, M4 and M5 closed 2026-11-02. A13 Q15 P5b closed 2026-10-31 (committed in a29d683): dismiss reason 8-500 characters; close_cycle refuses an incomplete plan for the cycle being closed (the next cycle is only reported) (LP rows = ok forecasts with MASE < 1; 109 = 109 for 2026-03); row 4 labelled outside_plan in cycle=all. Every run_lp / close_cycle refusal now exits non-zero (2; errors 1). Eight SSM items are closed with a written limitation (L1-L8). run_lp refuses an already-planned cycle (--replan) and both runners refuse a stale ABC period (--allow-stale-abc), exit 2. check.sh --full allows only the 21 tests in scripts/known_opt_in_skips.txt to skip (18 skip where data/raw and the local policy table exist). Those 18, the 17 fill tests and the rollover test, run with scripts/check.sh --optin (below).
Checks: scripts/check.sh --fast (constant) / --full (everything). Skipped is a failure. Open defects: KNOWN_ISSUES.md.
Throwaway local Postgres for destructive QA (never live): scripts/local_pg.py, restored 2026-11-03 from backups/full_backup_20261102T170343Z (109 rows, 435,988 pieces; holds 25 flagged of the 109, 62 of 189, because it predates the flag write; compute_review_flags --calendar-factor --write on that copy gives 27 and 64, plan unchanged); 14 stale databases dropped 2026-11-03; 2026-10-30 results in reports/QA_PIPELINE_2026-10-30.md used the older 16 Oct backup. As of 2026-11-04 ssm_local and ssm_practice hold procedure test loads: run scripts.local_app --reset before the demo.

Figures h i j k p q (2026-11-03): redrawn PNGs differed from the committed ones only in the footnote's source path (local/ to docs/ published_snapshot, 9bde958); PNG metadata and every plot pixel identical; no value moved; two runs byte-identical, so the script needed no change. The PNGs are now committed with the corrected footnote. Copies pasted into the manuscript still show local/.
Manuscript figures (2026-10-31): python -m scripts.manuscript_figures (read-only; needs requirements-figures.txt) writes
  17 Chapter 4 figures to reports/figures/, the number map and captions to reports/figures/FIGURES.md, and Tables 4.2.19,
  4.2.20, 4.2.4 to docs/MANUSCRIPT_TABLE_DATA_2026-10-30.md. It exits 2 while a figure is HELD: figure l (block results)
  is held because cells_all.csv gives XGBoost+MA3 (long) 0/2/0 where the manuscript and DEC-26 say 0 wins/4 ties/1 loss.
Test plan + worked calculations (2026-10-31): docs/TEST_PLAN.md (test items, features, criteria T1-T83, results
  in two rounds, coverage) and docs/MANUSCRIPT_WORKED_CALCULATIONS.md (SKU 62687212 traced to plan_q_i 9,744; SKU 69668149
  ordered 0; urgency subtotals 118,644 + 67,276 + 250,068 = 435,988). The worked-calculations file is committed 2026-11-03 under hard rule 9's
  exception of 2026-10-23: Tables 4.2.22 to 4.2.24 trace to it (Kelvin). The purchase price per piece and per case was left out of this file because the chapter does not publish it; that did not keep the price out of git (see "Purchase price in git" above). Coverage (coverage.py 7.16.2, local .venv only):
  51.9% statements / 44.4% branches over the 216 imported files; backend 93.6% / 87.0%.
Tracked reports (2026-10-30): scripts that write a committed reports/ or docs/ file go through scripts/report_target.report_path; a run against the local Postgres writes local/nonlive_reports/ instead (git-ignored).
Monthly load procedure (2026-11-04): docs/MONTHLY_LOAD_PROCEDURE.md, corrected commands, checked on the throwaway database. Del Monte returns slices fixed (scripts/load_slices.py; 18 months refused before, all 18 load; real rows unchanged). The accuracy backtest is out of the procedure until after the defence (KNOWN_ISSUES M1). scripts/run_month.py still does not compute review flags; the procedure does it by hand. No step has run on a real new month.
Monthly batch (2026-11-02, on Main-BE): python -m scripts.run_month (dry run by default; load, ABC, forecast, LP,
  marts, review, then a separate --close) and python -m scripts.cycle_feedback (read-only). Rehearsed on the local Postgres only, with generated
  March sales: reports/MONTHLY_BATCH_REHEARSAL_2026-11-02.md. Never run on live; the real load step has not run as a write. Live plan unchanged.
  Data Management page (local only): python -m scripts.local_app signs in without a password on the throwaway database (the pages read ssm_practice since 2026-11-04) and shows the batch
  (backend/routers/monthly_batch.py, practice mode only when MONTHLY_BATCH_ENABLED and 127.0.0.1:55432; since 2026-11-06 the router is always mounted and mode() picks practice or live, so the API serves 95 routes). Deployed login unchanged.
  Everything a practice month writes now says so itself: python -m scripts.practice_artefacts runs the month and fails otherwise (list and markers: reports/MONTHLY_BATCH_REHEARSAL_2026-11-02.md; 2026-11-04: 3 files, 15 tables, 51 GET routes, 0 unlabelled).
  Browser walkthrough (2026-11-03, Playwright, twice, the second with the commands of docs/LOCAL_DEMO_RUNBOOK.md typed in PowerShell): generate, calendar factor on, Run, Review, tick, Close all worked from the panel. Review showed 2026-03 at 109 / 73 / 435,988 and 2026-04 at 121 / 110 / 1,213,168, with the 709 generated-rows label on screen; after the close 709 of 709 rows still labelled, ssm_local untouched. Proves the demo path on a practice copy today, not on the deployed service.
  Monthly batch safeguard (2026-11-04, on Main-Front-&-Back, pushed to tamagaur/4ISA-CAPS2-GROUP-7 only, not the canonical repo; PROVISIONAL, for Yuan's review, verified by nobody else: docs/MONTHLY_BATCH_REVIEW.md): run_month.preflight_refusals refuses while this month's plan has an order nobody decided or an open staff request (no override, panel and command line alike; it lifts once the next plan exists); the panel validates, shows a nine-item checklist (GET /batch/checklist), approves a file (POST /batch/signoff) and rechecks on POST /batch/run; decisions reach ssm_practice through decide_row (scripts/replay_practice_decisions.py). Still local-only; deployed API unchanged at 84 routes. Read-only on live: 73 orders undecided, 36 ordering nothing, 179 older pending rows. NOT RUN against a database: this machine has no PostgreSQL, backup or data/raw, so scenarios A to G, practice_artefacts and the runbook are unverified. The demo's April plan (1,213,168 with nothing decided) will change and is not measured. run_lp.py by hand is not gated. pytest totals pinned in docs/CHAPTER4_CODE_FIGURES.json need re-pinning (174 tests added). Two guard tests widened by exact exception (see that doc). Plan unmoved.
  Generated sales are is_demo = true and only in the local ssm_practice copy (scripts.local_app serves it, labelled). The practice month runs on them there (CLAUDE.md rule 2, path 2): that copy's demand view admits their tag, and analytics/forecasting/practice_switch.py, from the connection alone, lets the forecast accept them on 127.0.0.1:55432/ssm_practice and nowhere else. Closed end to end from backups/full_backup_20261102T114428Z: April plan 121 rows, 110 ordering, 1,213,168 pieces; 709 rows still labelled. Not a result, and not proof a real new file runs: none has ever existed. The forecast error is withheld whenever generated rows are in what it would score.
  Still unconfirmed: "batch processing" in a teammate's message was read as this month-end run; it could mean approving many reorders at once. Page text left as is: DataUpload.jsx cards say "Daily or monthly transactions" and "Stock-in and stock-out records"; backend/permissions.py calls upload.run "a mock page".
Forecast run (2026-10-30): writes its own cycle only; it no longer deletes other cycles' rows (own-cycle strays are flagged in model_params.retired). Tasks 2-5 of the rollover-hardening prompt: unresolved; neither the prompt nor that session report can be found (Kelvin, 2026-11-02), so what they covered is unknown.

Decided by the team, 2026-11-02 (the proponents; no external confirmation; entries in ARCHITECTURE.md):
  DEC-41 calendar factor (shrink 0.5, 3 prior months; live on all 175 ok rows; Sir Catubag has not signed it off, so the flag stays False)
  DEC-42 Tier A basis t12m_new (rule in DEC-38; 189 products as of 2026-02)
  DEC-43 Del Monte taxonomy: pre-2025 and post-2025 kept separate, no mapping
  DEC-44 the four optimisation inputs adopted as stated assumptions (NOT confirmed by SSM, see below)
  DEC-45 scripts/clean_dead_skus.py stays gated, not run before the defence
  DEC-46 (2026-11-03) reliability gate MASE < 1 (not confirmed by SSM or the adviser; reversible by restoring the 20% MAPE gate; the safety-stock scaling assumption is NOT part of it and stays pending)

Blocked (nothing below is ours to decide):
  Technical Adviser (Sir Catubag): DEC-40 Dashboard basis; safety stock from monthly sigma.
  SSM: the four cost inputs are still UNCONFIRMED by SSM (procurement, storage, warehouse capacity, supplier ceilings; DEC-44
    adopts them as assumptions, it does not confirm them); meaning of PO Qty;
    the 2 Mar count (about twice its neighbours); Ilocos Sur stock vs La Union sales; whether zero-sale months are omitted.
    SSM is not reachable; do not wait on it (team, 2026-11-02). Each open question is a written limitation, KNOWN_ISSUES.md L1-L8.
    New sales files remain the one thing no workaround replaces on live.
  Yuan: lifting the hold on prescriptive claims; approving any dead-SKU disable (837 would go; nobody approved; DEC-45).
  Whoever owns the Vercel project: the live frontend address. FRONTEND_URL in the local .env is https://ssm-dsd-six.vercel.app, which answered 404 DEPLOYMENT_NOT_FOUND on 2026-11-03 at /, /set-password, /logo.png and /email/warehouse.png, so account emails from a server using it carry a dead link and a broken hero image. No other Vercel address is named in this checkout; the hosted server's own setting is unchecked.

## API for Dec 7 revisions (2026-12-08)

For the frontend team. Code from branch `backend/dec7-revisions`, merged into "Main-Front-&-Back" (2026-12-08). The new routes answer only on a
server running that code: Render Auto-Deploy is off. Read-only GET routes; every existing route answers as before.
Send the usual `Authorization: Bearer <token>`. Unilever only: `principal=delmonte` answers `{"available": false, "reason": "..."}`.
**Every example below uses MADE-UP products and numbers to show the shape.** They are not SSM data (hard rule 9: real samples stay in the
git-ignored `local/dec7_samples/`). Lists are cut to one or two entries. A null value always comes with a reason; never draw it as 0.

### OPEN, not decided (2026-12-08)

The routes below are built as described, but none of these is settled; the frontend should not treat the wording or the peso rule as final.
- OPEN: the source of shelf life and stock age for the expected expiry percentage (section 4). Waiting on the teaching assistant.
- OPEN: the price rule for forecast pesos (section 2). The error card prices its misses differently (one average price per product per run), so its
  peso miss does not equal forecast_pesos minus actual_pesos here.
- OPEN: the "out of stock since" wording (section 3). The month named is the last count that HAD stock above zero.

Pinned counts that moved with these routes (docs/CHAPTER4_CODE_FIGURES.json, 2026-12-08): routes 102→106, sign-in 92→96, named permission
77→81, collected tests 3,264→3,303. The Chapter 4 manuscript may still quote the old numbers.

### 1a. GET /product-trend/products (permission dashboard.view): the product dropdown

Parameters: `principal` (optional). Sorted Class A first, then B, C, unclassified (`abc_class: null`).

```json
{"available": true, "principal": "unilever", "count": 2, "class_a_count": 1,
 "abc": {"method": "t12m_new", "period": "2099-02"},
 "products": [{"sku_id": "EXAMPLE-A", "product_name": "Example product A", "abc_class": "A", "has_sales": true, "has_stock": true},
              {"sku_id": "EXAMPLE-B", "product_name": "Example product B", "abc_class": null, "has_sales": false, "has_stock": true}]}
```

### 1b. GET /product-trend/{sku_id} (dashboard.view): stock on hand and pieces sold per month

Parameters: `months` = 6 or 12 (default 12; anything else is 422); `end` = `YYYY-MM` (default, and at most, the latest month with sales);
`principal`. Unknown code: 404. `short_history` is true under 6 months since the first sale.
`stock_reason`: `not_in_count` (a real 0), `no_stock_count`, `no_pack_size`, `outside_product_lifespan`.
`sold_reason`: `no_sale` (a real 0), `blank_capture`, `outside_product_lifespan` (before the first or after the last sale).

```json
{"available": true, "principal": "unilever", "sku_id": "EXAMPLE-A", "product_name": "Example product A", "abc_class": "A",
 "abc_period": "2099-02", "window": {"start": "2099-01", "end": "2099-02", "months": 12, "label": "Jan 2099 - Feb 2099"},
 "requested_end": null, "months_of_history": 2, "short_history": true, "stock_basis": "...", "sold_basis": "...",
 "points": [{"month": "2099-02", "label": "Feb 2099", "stock_pieces": 120.0, "stock_reason": null, "count_date": "2099-03-02",
             "sold_pieces": 0.0, "sold_reason": "no_sale",
             "bridge_query": {"principal": "unilever", "period": "2099-02", "start_period": "2099-02", "sku": "EXAMPLE-A"}}],
 "reasons": {"no_sale": "..."}, "gap_note": "..."}
```

### 1c. GET /dashboard/stock-bridge (existing): the new OPTIONAL `sku`

Pass a point's `bridge_query` as the query string. A month was already selectable (`period` = `start_period` = the month); `sku` is new and
makes every figure that product's alone. Without `sku` the answer is unchanged. With it the answer adds `product` and, per month,
`opening_not_in_count` / `closing_not_in_count`. Unknown code: 404. `implied_receipts` is worked out (closing - opening + sold), so for one
product it can be NEGATIVE; show it as it is, with `receipts_note`.

```json
{"available": true, "principal": "unilever", "product": {"sku_id": "EXAMPLE-A", "product_name": "Example product A"},
 "start_period": "2099-02", "end_period": "2099-02", "receipts_source": "implied", "receipts_label": "Receipts, worked out",
 "receipts_note": "...", "product_ranking_basis": "...",
 "months": [{"period": "2099-02", "label": "Feb 2099", "available": true, "reason": null, "opening_stock": 100.0,
             "implied_receipts": 70.0, "pieces_sold": 50.0, "closing_stock": 120.0, "generated_sales_month": false,
             "top_products": [{"...": "the one product"}], "eligible_products": 1,
             "opening_not_in_count": false, "closing_not_in_count": false}]}
```

### 2. GET /forecast-pesos (dashboard.view): forecast beside actual, pieces and pesos

Parameters: `period`, `start_period` (as GET /dashboard); `sku` (one product; omit for the Forecast card's total); `principal`.
Pieces equal `portfolio_forecast.tested` and the card's plan-month forecast. Pesos are at SELLING price, VAT-inclusive (the actual sales'
own basis): each product-month at its own recorded price, or its latest earlier one when it sold nothing and for the plan month. A product
with no price is left out of BOTH peso figures and counted in `products_without_price`; its pieces stay in. Pesos are null, not 0, when
nothing is priced. With `sku`, each month also has `price_per_piece` and `price_month`, `plan_month` has `status` and `passes_plan_check`
instead of `by_product`, and a product with no stored forecast answers `available: false` with a reason.

```json
{"available": true, "reason": null, "principal": "unilever", "product": null,
 "window": {"start_period": "2099-01", "end_period": "2099-02", "label": "Jan 2099 - Feb 2099"},
 "price_basis": {"label": "selling price, VAT-inclusive", "price": "selling", "rule": "..."}, "run_label": "...",
 "months": [{"month": "2099-02", "forecast_pieces": 110.0, "actual_pieces": 100.0, "forecast_pesos": 1100.0, "actual_pesos": 1000.0,
             "products_scored": 2, "products_without_price": 0, "forecast_pieces_without_price": 0.0,
             "products_priced_from_an_earlier_month": 0}],
 "untested_months": [], "left_out_generated": [],
 "plan_month": {"month": "2099-03", "forecast_pieces": 130.0, "forecast_pesos": 1200.0, "products": 2, "products_without_price": 1,
                "forecast_pieces_without_price": 10.0,
                "by_product": [{"sku_id": "EXAMPLE-A", "product_name": "Example product A", "forecast_pieces": 120.0,
                                "price_per_piece": 10.0, "price_month": "2099-02", "forecast_pesos": 1200.0, "reason": null},
                               {"sku_id": "EXAMPLE-B", "product_name": "Example product B", "forecast_pieces": 10.0,
                                "price_per_piece": null, "price_month": null, "forecast_pesos": null, "reason": "no_selling_price"}]}}
```

### 3. GET /stock-days (permission lp.view): the Call to Action, keyed by product code

Parameter: `principal`. `items` holds only products that could run out (stock above 0, below safety stock) or are out of stock (0 on hand).
`days_left` = stock / (the plan month's forecast / days in it), rounded down: 0 means under a day. It is null with `days_left_reason`
`zero_forecast`, `no_forecast` or `out_of_stock`. For an out-of-stock product show `out_of_stock_since.label` and NO number of days.
`in_plan: false` = a Class A product the plan does not cover. `in_could_run_out_tile` marks the rows the Dashboard's "Could run out" tile
counts (it includes the out-of-stock ones below safety stock). Accepted orders not yet received are not added to the stock.

```json
{"available": true, "principal": "unilever", "planning_cycle_date": "2099-03-01", "days_in_month": 31,
 "stock_count": {"period": "2099-02", "label": "Feb 2099", "count_date": "2099-03-02"},
 "counts": {"could_run_out": 1, "out_of_stock": 1, "not_checked": 0}, "not_checked": [], "basis": {"...": "..."}, "reasons": {"...": "..."},
 "items": {
  "EXAMPLE-A": {"sku_id": "EXAMPLE-A", "product_name": "Example product A", "status": "could_run_out", "in_plan": true,
                "stock_pieces": 20.0, "not_in_count": false, "safety_stock": 40.0, "forecast_pieces": 124.0, "days_left": 5,
                "days_left_reason": null, "out_of_stock_since": null, "out_of_stock_since_reason": null, "in_could_run_out_tile": true},
  "EXAMPLE-B": {"sku_id": "EXAMPLE-B", "product_name": "Example product B", "status": "out_of_stock", "in_plan": true,
                "stock_pieces": 0.0, "not_in_count": true, "safety_stock": 40.0, "forecast_pieces": 124.0, "days_left": null,
                "days_left_reason": "out_of_stock",
                "out_of_stock_since": {"month": "2099-01", "count_date": "2099-02-02", "label": "out of stock since the January 2099 count"},
                "out_of_stock_since_reason": null, "in_could_run_out_tile": true}}}
```

### 4. Expected expiry percentage: NOT BUILT (no endpoint exists; do not draw a placeholder figure)

Blocked on data. The "Could the extra stock spoil?" card holds only category GROUPS (food / longer shelf life / unknown,
`backend/dashboard_pieces.py`), no shelf life in months, and no source says how old the stock on hand is (no lot or receipt date per
product). "Pieces expected to expire within a month" needs both. To build it: a shelf life in months per category, and an agreed rule for
the age of stock on hand, from SSM or as a team assumption the teaching assistant accepts.
