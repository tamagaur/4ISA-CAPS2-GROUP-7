// The live Data Management page's two buttons and its stage timing (backend/routers/monthly_batch.py, 2026-11-30). Pure: what the page shows is
// worked out here from what the server sent, and nothing is decided here that the server does not decide again (POST /batch/run asks every check).
import { canRun, monthName, runHint } from './monthlyBatchSteps.js';

// Seconds in words, e.g. 12.3 s, 2 min 05 s. Null for a missing value: never a zero that was not measured.
export function secondsText(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return null;
  const s = Number(seconds);
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)} min ${String(whole % 60).padStart(2, '0')} s`;
}

// Why Run analytics cannot start, in the order the page lists them: the month's own reasons (a missing file, an open month) first, then the
// checklist's. An empty list means it can.
export function runReasons(checklist, calendarFactor, monthFiles) {
  const reasons = (monthFiles?.run_blocked || []).map((b) => b.message);
  const hint = runHint(checklist, calendarFactor);
  // The month's own reasons come first and are enough: "resolve the checklist" or "check again" would only repeat them.
  const covered = reasons.length > 0 && (hint === 'Resolve the checklist first.' || hint === 'Run validation first.');
  if (hint && !covered) reasons.push(hint === 'Run validation first.' ? 'Check the files again first.' : hint);
  return reasons;
}

export function canRunAnalytics(checklist, calendarFactor, monthFiles) {
  return canRun(checklist, calendarFactor) && !(monthFiles?.run_blocked?.length);
}

// One uploaded file's check, in words.
export function fileCheckText(check) {
  if (!check) return { ok: false, text: 'Not checked yet' };
  if (!check.ok) return { ok: false, text: check.message || 'Did not pass the checks' };
  if (check.legacy) return { ok: true, text: 'Passed when it was uploaded' };
  const products = Number.isFinite(check.rows) ? `${check.rows.toLocaleString('en-US')} products` : 'Passed';
  return { ok: true, text: check.period ? `${products} for ${monthName(check.period)}` : products };
}

// What the storage line says: the database keeps files until they are replaced or removed; the server's disk loses them on a restart.
export function storageNote(monthFiles) {
  if (!monthFiles || monthFiles.durable !== false) return null;
  return 'Uploaded files are kept on this server only until it restarts or is redeployed (the server cannot store uploads yet). Upload and run on the same day.';
}

// The stage table's rows for display, with the totals that follow them.
export function timingRows(timing) {
  if (!timing?.rows) return { rows: [], totals: [] };
  const rows = timing.rows.map((r) => ({
    key: `${r.parent || ''}/${r.key}`,
    stage: r.key,
    label: r.count > 1 ? `${r.label} (${r.count} times)` : r.label,
    level: r.level,
    started: r.started_at,
    finished: r.finished_at,
    duration: secondsText(r.seconds),
    state: r.state,
  }));
  const t = timing.totals || {};
  const totals = [
    { label: t.finished ? 'Total' : 'Total so far', value: secondsText(t.total_seconds), total: true },
    { label: 'Database writes, all', value: secondsText(t.database_writes_seconds) },
    { label: 'Summary tables, all', value: secondsText(t.summary_tables_seconds) },
    { label: 'Not in any stage (start-up, reads between stages)', value: secondsText(t.not_in_a_stage_seconds) },
  ].filter((x) => x.value);
  return { rows, totals };
}

// The columns of the comparison table: one per top-level stage any listed load reached, in the order they run, then the two totals.
// The order follows backend/batch_timing.TOP_LEVEL. other_models (SKU Forecast's other models, written by every load since d051bee)
// was missing, so its time was in the total but in no column. A top-level stage not listed here still gets a column, after the
// listed ones, under the label the server sent, so a stage added on the server is never left out of the table.
const ORDER = ['check_before_run', 'validation', 'rollback_point', 'accept_orders', 'sales_rows', 'load', 'abc', 'forecast', 'other_models', 'lp',
  'summary_tables', 'review'];
const SHORT = {
  check_before_run: 'Checks', validation: 'Validation', rollback_point: 'Rollback point', accept_orders: 'Orders accepted', sales_rows: 'Sales rows',
  load: 'Loading the files', abc: 'Classification', forecast: 'Forecast', other_models: 'Other models', lp: 'LP', summary_tables: 'Summary tables',
  review: 'Review',
};

export function runComparison(runs) {
  const loads = (runs || []).filter((r) => r.kind === 'plan');
  const seen = new Map();
  loads.forEach((r) => (r.timing?.rows || []).forEach((row) => {
    if (row.level === 0 && !seen.has(row.key)) seen.set(row.key, row.label || row.key);
  }));
  // xgboost has its own column below; a run recorded it at the top level once (live, 2026-12-03), and it must not get two.
  const keys = [...ORDER.filter((k) => seen.has(k)), ...[...seen.keys()].filter((k) => !ORDER.includes(k) && k !== 'xgboost')];
  const columns = [...keys.map((k) => ({ key: k, label: SHORT[k] || seen.get(k) })), { key: 'xgboost', label: 'XGBoost' }, { key: 'writes', label: 'Database writes' }];
  const table = loads.map((r) => {
    const rows = r.timing?.rows || [];
    // A stage the run never reached (a load that stopped) is blank, never 0 s.
    const top = (k) => {
      const found = rows.filter((row) => row.key === k && row.level === 0);
      return found.length ? found.reduce((a, row) => a + row.seconds, 0) : null;
    };
    const cells = Object.fromEntries(keys.map((k) => [k, secondsText(top(k))]));
    const xgb = rows.find((row) => row.key === 'xgboost');
    cells.xgboost = xgb ? secondsText(xgb.seconds) : null;
    cells.writes = secondsText(r.timing?.totals?.database_writes_seconds);
    // resumed (GET /batch/runs, 2026-12-03): it finished a load that had stopped, so it is not a full load's time.
    return { id: r.run_id, month: r.month, status: r.status, resumed: Boolean(r.resumed), startedAt: r.started_at, total: secondsText(r.total_seconds), cells };
  });
  return { columns, table };
}

// The Run progress timer (2026-12-02). Everything comes from the server: the job's start, the running stage's start (its stage table), the
// server's clock when it answered (`server_now`, so a browser whose clock is off still shows what every other viewer sees), and what a load
// usually takes on this deployment (GET /batch/runs `typical`, the median of its completed loads; none means elapsed time only).
// Returns null when no job is running.
export const SLOW_FACTOR = 2;   // past twice the usual total: "taking longer than usual" (still running, not an error)

export function clockSkewMs(job, receivedAtMs) {
  const server = Date.parse(job?.server_now ?? '');
  return Number.isNaN(server) || !Number.isFinite(receivedAtMs) ? 0 : server - receivedAtMs;
}

export function usuallyText(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return null;
  const s = Number(seconds);
  return s >= 90 ? `about ${Math.round(s / 60)} min` : `about ${secondsText(s)}`;
}

export function runClock(job, typical, nowMs, skewMs = 0) {
  if (job?.status !== 'running') return null;
  const now = nowMs + (skewMs || 0);
  const since = (iso) => {
    const t = Date.parse(iso ?? '');
    return Number.isNaN(t) ? null : Math.max(0, (now - t) / 1000);
  };
  const total = since(job.started_at);
  const stageRow = (job.timing?.rows || []).filter((r) => r.level === 0 && r.state === 'running').at(-1) || null;
  const stageSeconds = stageRow ? since(stageRow.started_at) : null;
  const past = typical?.runs > 0 ? typical : null;
  const usualTotal = past?.total_seconds ?? null;
  const usualStage = past && stageRow ? past.stages?.[stageRow.key] ?? null : null;
  return {
    total: secondsText(total == null ? null : Math.floor(total)),
    stageLabel: stageRow?.label ?? null,
    stage: secondsText(stageSeconds == null ? null : Math.floor(stageSeconds)),
    usualTotal: usuallyText(usualTotal),
    usualStage: usualStage == null ? null : secondsText(usualStage),
    basedOn: past ? past.runs : 0,
    slow: usualTotal != null && total != null && total > SLOW_FACTOR * usualTotal,
  };
}
