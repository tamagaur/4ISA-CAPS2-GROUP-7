#!/usr/bin/env bash
# scripts/check.sh - the project's one check command.
#
#   scripts/check.sh --fast [--live]   (target < 90 s; run constantly)
#   scripts/check.sh --full [--live]
#
# WHICH DATABASE (2026-11-30). By default every check reads the LOCAL COPY ssm_check on the throwaway server (127.0.0.1:55432), restored from
# the newest backup by `python -m scripts.check_copy make`, and never live: every Python process runs inside scripts/egress_fence, which refuses
# and records any connection beyond this machine, and the last step fails if one was tried. `--live` reads live instead (the .env's
# SUPABASE_DB_URL), as every run did before 2026-11-30. The tests that run are the same either way; only the database they read differs.
#
#       backend lint, frontend lint, the pinned-figure verification, the six pinned evaluation metrics against live
#       (scripts.evaluation_metrics --verify), the Chapter 4 code figures
#       (docs/CHAPTER4_CODE_FIGURES.json: route count and sign-in split, @cached GET routes, opt-in list size), the figure-provenance
#       ledger (scripts.figure_provenance --verify), the cross-endpoint invariants
#   scripts/check.sh --full   everything above + the whole pytest suite + its pinned totals + the manuscript's statements against
#       live (scripts.manuscript_figures --verify) + the frontend unit tests + the frontend production build
#   scripts/check.sh --optin  ONLY the 18 opt-in database tests (marked in scripts/known_opt_in_skips.txt), on a disposable database
#       on 127.0.0.1:55432 seeded from a local backup; pass or fail for each; then tears it down. Never touches live, not even
#       to check it is reachable (scripts/optin_run.py, scripts/optin_guard.py). The other modes do not run it.
#
# Skipped is not passed, with ONE exception: the 21 opt-in tests named in scripts/known_opt_in_skips.txt (whole suite only;
# listed as NOT RUN, never as passed; any other skip, or a listed one skipping for a new reason, fails). If a check cannot run (a live database variable is unset, a test skips itself, node
# modules are missing) this script FAILS and says why. It never reports green over a skipped check.
#
# Read-only: the database is only ever read, inside a transaction that is SET TRANSACTION READ ONLY and rolled back.
# Lint scope: backend lint is ruff's correctness rules (syntax errors, undefined names); the 200+ style findings
# that predate this script are not gated, or the gate would be permanently red. Frontend lint is oxlint errors only
# (warnings exist and are not gated). The frontend is Vite + React Router, plain .jsx.
set -u

MODE="${1:-}"
case "$MODE" in --fast|--full|--optin) ;; *) echo "usage: scripts/check.sh --fast | --full | --optin   [--live]"; exit 2 ;; esac
LIVE=0
case "${2:-}" in --live) LIVE=1 ;; "") ;; *) echo "usage: scripts/check.sh --fast | --full | --optin   [--live]"; exit 2 ;; esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 2
if [ -x "$ROOT/.venv/Scripts/python.exe" ]; then PY="$ROOT/.venv/Scripts/python.exe"
elif [ -x "$ROOT/.venv/bin/python" ]; then PY="$ROOT/.venv/bin/python"
else PY="$(command -v python3 || command -v python)"; fi
export PYTHONIOENCODING=utf-8 PYTHONDONTWRITEBYTECODE=1
if [ "$MODE" = "--optin" ]; then "$PY" -m scripts.optin_run; exit $?; fi    # before anything below can read live

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
if [ "$LIVE" -eq 0 ]; then
  # The local copy, under every database variable, with the fence on in every Python process (scripts/egress_fence). No local copy: FAIL, never live.
  CHECK_URL="$("$PY" -m scripts.check_copy url)" || { echo "FAIL: no local copy to check against. Run: python -m scripts.local_pg start; python -m scripts.check_copy make   (or pass --live)"; exit 1; }
  eval "$("$PY" -m scripts.egress_fence exports "$CHECK_URL")" || { echo "FAIL: could not switch the egress fence on"; exit 1; }
  echo "    local copy: $("$PY" -m scripts.check_copy describe)"
fi
NAMES=(); RESULTS=(); TIMES=()
START_ALL=$SECONDS

# step "name" command...   (runs the command, records PASS/FAIL, keeps going so every failure is reported)
step() {
  local name="$1"; shift
  echo; echo "=== $name"
  local t0=$SECONDS
  "$@"; local rc=$?
  NAMES+=("$name"); TIMES+=($((SECONDS - t0)))
  if [ $rc -eq 0 ]; then RESULTS+=("PASS"); else RESULTS+=("FAIL"); echo "--- $name: FAILED (exit $rc)"; fi
}

# pytest wrapper: any skip is a failure, even when pytest itself exits 0
pytest_strict() {
  local label="$1"; shift
  local xml="$TMP/$label.xml"
  "$PY" -m pytest -q -p no:cacheprovider -rs --junitxml="$xml" "$@"; local rc=$?
  [ -f "$xml" ] || { echo "FAIL: pytest wrote no result file"; return 1; }
  # only the whole suite may skip, and only the 21 named in scripts/known_opt_in_skips.txt; every other run allows none
  local allow=""; [ "$label" = "full" ] && allow="--allow-listed"
  "$PY" scripts/check_helpers.py junit "$xml" $allow || rc=1
  # the invariants: every file must have run a test (one that collects nothing would otherwise pass --fast unnoticed)
  [ "$label" = "invariants" ] && { "$PY" scripts/check_helpers.py every-file "$xml" tests/invariants || rc=1; }
  return $rc
}

lint_backend()  { "$PY" -m ruff check backend analytics scripts tests --select E9,F63,F7,F82; }
lint_frontend() {
  [ -d frontend/node_modules ] || { echo "FAIL: frontend/node_modules is missing (run: cd frontend && npm ci)"; return 1; }
  (cd frontend && npx --no-install oxlint --quiet)
}
pinned() {
  "$PY" -m scripts.snapshot_published_figures --verify | tee "$TMP/pinned.txt"; local rc=${PIPESTATUS[0]}
  grep -q "not read" "$TMP/pinned.txt" && { echo "FAIL: the live actuals version could not be read, so the check was only partly run"; rc=1; }
  return $rc
}
# The six evaluation metrics (MAE, RMSE, MAPE, WAPE, MASE, R²) x 3 populations x 2 windows, pinned in docs/EVALUATION_METRICS.json
# (2026-11-17): recomputed from live and compared; a divergence, a definition changed without a re-pin, a hand-edited
# docs/EVALUATION_METRICS.md, a disagreement with the published headline WAPE, or live not read FAILS.
evaluation()    { "$PY" -m scripts.evaluation_metrics --verify; }
chapter_static() { "$PY" -m scripts.chapter_figures --verify; }
# Where every number in the repository comes from (2026-11-17): every tracked file has a class in docs/FIGURE_PROVENANCE.json, and
# every figure in a current file or a code comment is dated, read against live or its source by a named test, a definition, or
# marked UNTRACEABLE in place. A new undated figure, a stale ledger entry or an unlabelled dated record FAILS. No database.
provenance()     { "$PY" -m scripts.figure_provenance --verify; }
chapter_totals() { "$PY" -m scripts.chapter_figures --verify-junit "$TMP/invariants.xml" "$TMP/full.xml"; }
# Every statement of the manuscript that scripts/manuscript_figures.py checks, read against live (read-only, nothing written in
# the repository). The disagreements on record (docs/MANUSCRIPT_HELD_CHECKS.json) are listed as NOT passed; a new one, a moved
# one or a settled one fails.
manuscript()    { "$PY" -m scripts.manuscript_figures --verify; }
# --fast deselects the over-a-minute live invariants (marker slow_live: every GET route against live); --full runs them all.
invariants()    { if [ "$MODE" = "--full" ]; then pytest_strict invariants tests/invariants; else pytest_strict invariants tests/invariants -m "not slow_live"; fi; }
full_suite()    { pytest_strict full tests --ignore=tests/invariants; }
# The frontend's own tests (node --test over src/**/*.test.js; the error card's render test among them). Not run by any step
# until 2026-11-17, so a card that threw on a withheld answer passed every check.
# Every *.test.js under src is passed BY NAME (not through the glob in package.json: node exits 0 with "tests 0" when a glob
# matches nothing), each file must hold a test( call, and the run must report at least one test per file (2026-11-17).
frontend_tests(){
  [ -d frontend/node_modules ] || { echo "FAIL: frontend/node_modules is missing (run: cd frontend && npm ci)"; return 1; }
  local files out n rc nfiles
  files=$(cd frontend && find src -name '*.test.js' -not -path '*/node_modules/*' | sort)
  nfiles=$(echo "$files" | grep -c . )
  [ "$nfiles" -gt 0 ] || { echo "FAIL: no frontend test files found under frontend/src"; return 1; }
  for f in $files; do grep -qE '(^|[^.A-Za-z_])(test|it)\(' "frontend/$f" || { echo "FAIL: $f holds no test"; return 1; }; done
  out=$(cd frontend && node --test $files 2>&1); rc=$?
  echo "$out" | tail -12
  n=$(echo "$out" | grep -E '^(#|ℹ) tests [0-9]+' | tail -1 | awk '{print $3}')
  case "$n" in ''|*[!0-9]*) echo "FAIL: the frontend test run reported no test count"; return 1;; esac
  [ "$n" -ge "$nfiles" ] || { echo "FAIL: $n tests ran from $nfiles test files"; return 1; }
  echo "frontend: $n tests from $nfiles files"
  return $rc
}
frontend_build(){
  [ -d frontend/node_modules ] || { echo "FAIL: frontend/node_modules is missing (run: cd frontend && npm ci)"; return 1; }
  (cd frontend && npm run build)
}

ENV_ARGS=(); [ "$MODE" = "--full" ] && ENV_ARGS=(--full)
step "database configured and reachable (the local copy unless --live), required variables set" "$PY" scripts/check_helpers.py env "${ENV_ARGS[@]}"
TARGET="$("$PY" scripts/check_helpers.py target 2>/dev/null || echo "unknown target")"
echo "    database read by every live check: $TARGET"
step "backend lint (ruff, correctness rules)" lint_backend
step "frontend lint (oxlint, errors)" lint_frontend
step "pinned figures reproduce" pinned
step "six evaluation metrics equal the pinned set (the database read)" evaluation
step "Chapter 4 code figures (routes, sign-in split, cached GETs, opt-in list)" chapter_static
step "figure provenance (every figure dated, checked, a definition or marked UNTRACEABLE)" provenance
step "cross-endpoint invariants (tests/invariants)" invariants
if [ "$MODE" = "--full" ]; then
  step "whole pytest suite (skips fail)" full_suite
  step "Chapter 4 pytest totals (collected, skipped, failed)" chapter_totals
  step "manuscript statements against the database read (disagreements on record are listed, never passed)" manuscript
  step "frontend unit tests (node --test)" frontend_tests
  step "frontend production build" frontend_build
fi

# Last: no process of this run connected beyond this machine (a default run only; --live reads live on purpose).
[ "$LIVE" -eq 0 ] && step "no connection beyond this machine (scripts/egress_fence)" "$PY" -m scripts.egress_fence report

ELAPSED=$((SECONDS - START_ALL))
echo; echo "================ check.sh $MODE"
FAILS=0
for i in "${!NAMES[@]}"; do
  printf '  %-4s %4ss  %s\n' "${RESULTS[$i]}" "${TIMES[$i]}" "${NAMES[$i]}"
  [ "${RESULTS[$i]}" = "PASS" ] || FAILS=$((FAILS + 1))
done
echo "  total ${ELAPSED}s"
if [ "$MODE" = "--fast" ] && [ "$ELAPSED" -gt 90 ]; then echo "  NOTE: over the 90 s target for --fast"; fi
echo "  database: $TARGET"
if [ "$FAILS" -gt 0 ]; then echo "RED: $FAILS check(s) failed (database: $TARGET)"; exit 1; fi
echo "GREEN against $TARGET: all checks ran and passed (no unlisted skips; in --full, the 21 opt-in tests in scripts/known_opt_in_skips.txt are NOT RUN wherever their inputs are absent; 18 of them run with --optin)"
