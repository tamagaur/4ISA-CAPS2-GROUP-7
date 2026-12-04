import test from 'node:test';
import assert from 'node:assert/strict';
import { canRunAnalytics, clockSkewMs, fileCheckText, runClock, runComparison, runReasons, secondsText, storageNote, timingRows } from './monthFiles.js';

const ready = { can_run: true, validated: true, status: 'ready' };
const files = (over = {}) => ({ run_blocked: [], durable: true, ...over });

test('seconds read as seconds under a minute and as minutes after, and a missing value is not a zero', () => {
  assert.equal(secondsText(4.25), '4.3 s');
  assert.equal(secondsText(42.6), '43 s');
  assert.equal(secondsText(125), '2 min 05 s');
  assert.equal(secondsText(null), null);
  assert.equal(secondsText(undefined), null);
});

test('Run analytics is off while a file is missing or the month is open, and says why, the month first', () => {
  const blocked = files({ run_blocked: [{ code: 'files_missing', message: 'Still missing for March 2026: Sales per product. Upload it first.' },
    { code: 'month_open', message: 'March 2026 has not closed yet. Run analytics is available from 1 April 2026 (Asia/Manila time).' }] });
  assert.equal(canRunAnalytics(ready, 'on', blocked), false);
  assert.deepEqual(runReasons({ ...ready, can_run: false }, 'on', blocked), blocked.run_blocked.map((b) => b.message));
  assert.deepEqual(runReasons({ ...ready, can_run: false, validated: false }, 'on', blocked), blocked.run_blocked.map((b) => b.message));
});

test('with the files in and the month closed it can run once the calendar factor is chosen', () => {
  assert.equal(canRunAnalytics(ready, 'on', files()), true);
  assert.equal(canRunAnalytics(ready, null, files()), false);
  assert.deepEqual(runReasons(ready, null, files()), ['Choose the calendar factor.']);
  assert.deepEqual(runReasons(ready, 'on', files()), []);
  assert.deepEqual(runReasons({ ...ready, validated: false }, 'on', files()), ['Check the files again first.']);
});

test('a file check reads as its product count, its reason, or that it passed before files were listed', () => {
  assert.deepEqual(fileCheckText({ ok: true, rows: 355, period: '2026-03' }), { ok: true, text: '355 products for March 2026' });
  assert.deepEqual(fileCheckText({ ok: false, message: 'product 1 is in both a.csv and b.csv' }), { ok: false, text: 'product 1 is in both a.csv and b.csv' });
  assert.deepEqual(fileCheckText({ ok: true, legacy: true }), { ok: true, text: 'Passed when it was uploaded' });
  assert.equal(fileCheckText(null).ok, false);
});

test('files kept on the server disk are said to be lost on a restart; in the database nothing is said', () => {
  assert.match(storageNote(files({ durable: false })), /until it restarts or is redeployed/);
  assert.equal(storageNote(files()), null);
});

test('the stage table keeps its rows, marks repeats, and lists the totals that exist', () => {
  const timing = {
    rows: [{ key: 'forecast', parent: null, level: 0, label: 'Forecast', seconds: 74, count: 1, state: 'done', started_at: 'a', finished_at: 'b' },
      { key: 'summary_tables', parent: 'forecast', level: 1, label: 'Summary tables refreshed', seconds: 10, count: 2, state: 'done' }],
    totals: { finished: true, total_seconds: 140, database_writes_seconds: 27, summary_tables_seconds: 30, not_in_a_stage_seconds: null },
  };
  const { rows, totals } = timingRows(timing);
  assert.deepEqual(rows.map((r) => [r.key, r.label, r.duration]), [['/forecast', 'Forecast', '1 min 14 s'], ['forecast/summary_tables', 'Summary tables refreshed (2 times)', '10 s']]);
  assert.deepEqual(totals.map((t) => t.label), ['Total', 'Database writes, all', 'Summary tables, all']);
  assert.deepEqual(timingRows(null), { rows: [], totals: [] });
});

test('the comparison lists loads only, one column per stage they reached, with XGBoost and the writes', () => {
  const run = (id, forecast) => ({ run_id: id, kind: 'plan', month: '2026-03', status: 'done', total_seconds: 150, started_at: id,
    timing: { rows: [{ key: 'forecast', level: 0, seconds: forecast }, { key: 'xgboost', level: 1, seconds: 30 }, { key: 'abc', level: 0, seconds: 6 }],
      totals: { database_writes_seconds: 20 } } });
  const stopped = { run_id: 'rs', kind: 'plan', status: 'failed', total_seconds: 15, timing: { rows: [{ key: 'abc', level: 0, seconds: 2 }], totals: {} } };
  const { columns, table } = runComparison([run('r2', 80), { run_id: 'rb', kind: 'rollback', timing: { rows: [] } }, stopped, run('r1', 74)]);
  assert.deepEqual(columns.map((c) => c.key), ['abc', 'forecast', 'xgboost', 'writes']);
  assert.deepEqual(table.map((t) => [t.id, t.cells.forecast, t.cells.xgboost, t.total]),
    [['r2', '1 min 20 s', '30 s', '2 min 30 s'], ['rs', null, null, '15 s'], ['r1', '1 min 14 s', '30 s', '2 min 30 s']]);
});

// 2026-12-04: every load runs other_models after the forecast since d051bee (backend/batch_timing.TOP_LEVEL). Its time must have a
// column, in run order, and a top-level stage the page does not know yet still gets one, under the server's label.
test('the other-models stage has its own column after the forecast, and an unknown stage is not dropped', () => {
  const run = { run_id: 'r1', kind: 'plan', status: 'done', total_seconds: 200, timing: { totals: {}, rows: [
    { key: 'forecast', level: 0, seconds: 90 }, { key: 'other_models', level: 0, label: 'Other models (SKU Forecast switch)', seconds: 40 },
    { key: 'lp', level: 0, seconds: 20 }, { key: 'new_stage', level: 0, label: 'A stage added later', seconds: 5 }] } };
  const { columns, table } = runComparison([run]);
  assert.deepEqual(columns.map((c) => c.key), ['forecast', 'other_models', 'lp', 'new_stage', 'xgboost', 'writes']);
  assert.deepEqual(columns.map((c) => c.label).slice(0, 4), ['Forecast', 'Other models', 'LP', 'A stage added later']);
  assert.equal(table[0].cells.other_models, '40 s');
  assert.equal(table[0].cells.new_stage, '5.0 s');
});

// A load recorded on live on 2026-12-03 has xgboost and review_flags among its top-level rows. XGBoost keeps its one column
// (two gave React a duplicate key and the same seconds twice); review_flags gets its own under the server's label.
test('a top-level xgboost row does not make a second XGBoost column', () => {
  const run = { run_id: 'r1', kind: 'plan', status: 'done', total_seconds: 200, timing: { totals: {}, rows: [
    { key: 'forecast', level: 0, seconds: 90 }, { key: 'review_flags', level: 0, label: 'Review flags', seconds: 3 },
    { key: 'xgboost', level: 0, label: 'XGBoost', seconds: 30 }] } };
  const { columns, table } = runComparison([run]);
  assert.deepEqual(columns.map((c) => c.key), ['forecast', 'review_flags', 'xgboost', 'writes']);
  assert.equal(table[0].cells.xgboost, '30 s');
});

test('a resume is carried as one, so Earlier loads can say so (2026-12-03)', () => {
  const resume = { run_id: 'rr', kind: 'plan', status: 'done', total_seconds: 106.6, resumed: true,
    timing: { rows: [{ key: 'summary_tables', level: 0, seconds: 105 }], totals: {} } };
  const { table } = runComparison([resume, { run_id: 'r1', kind: 'plan', status: 'done', total_seconds: 193, timing: { rows: [] } }]);
  assert.deepEqual(table.map((t) => [t.id, t.resumed]), [['rr', true], ['r1', false]]);
});

// -- the Run progress timer (2026-12-02) ----------------------------------------------------------------------------------------------------
const T0 = Date.parse('2026-12-02T10:00:00Z');
const runningJob = (overrides = {}) => ({
  status: 'running', started_at: '2026-12-02T10:00:00.000Z', server_now: '2026-12-02T10:00:00.000Z',
  timing: { rows: [
    { key: 'abc', level: 0, label: 'Classification (ABC)', state: 'done', started_at: '2026-12-02T10:00:10.000Z' },
    { key: 'forecast', level: 0, label: 'Forecast', state: 'running', started_at: '2026-12-02T10:00:20.000Z' },
    { key: 'xgboost', level: 1, label: 'XGBoost', state: 'running', started_at: '2026-12-02T10:00:25.000Z' },
  ] },
  ...overrides,
});

test('timer, no past run: total and stage elapsed only, no "usually"', () => {
  const c = runClock(runningJob(), { runs: 0, total_seconds: null, stages: {} }, T0 + 65_000);
  assert.deepEqual([c.total, c.stageLabel, c.stage], ['1 min 05 s', 'Forecast', '45 s']);
  assert.equal(c.usualTotal, null); assert.equal(c.usualStage, null); assert.equal(c.basedOn, 0); assert.equal(c.slow, false);
  assert.equal(runClock(runningJob(), undefined, T0 + 65_000).usualTotal, null, 'no runs answer at all: elapsed only');
});

test('timer, one past run: usually about its time, per stage too', () => {
  const c = runClock(runningJob(), { runs: 1, total_seconds: 139, stages: { forecast: 61 } }, T0 + 30_000);
  assert.deepEqual([c.usualTotal, c.usualStage, c.basedOn, c.slow], ['about 2 min', '1 min 01 s', 1, false]);
});

test('timer, several past runs: the median the server sent, and the clock ticks each second', () => {
  const typical = { runs: 4, total_seconds: 143.5, stages: { forecast: 62.5 } };
  const a = runClock(runningJob(), typical, T0 + 40_000);
  const b = runClock(runningJob(), typical, T0 + 41_000);
  assert.deepEqual([a.total, b.total], ['40 s', '41 s']);
  assert.deepEqual([a.usualTotal, a.usualStage, a.basedOn], ['about 2 min', '1 min 03 s', 4]);
});

test('timer, a forced slow stage: past twice the usual total it says longer than usual, still running', () => {
  const typical = { runs: 3, total_seconds: 140, stages: { forecast: 60 } };
  assert.equal(runClock(runningJob(), typical, T0 + 280_000).slow, false, 'exactly twice is not yet past it');
  const slow = runClock(runningJob(), typical, T0 + 600_000);
  assert.equal(slow.slow, true);
  assert.equal(slow.stage, '9 min 40 s');
});

test('timer, a reload or a second viewer: the same time from the server start, whatever the browser clock says', () => {
  const job = runningJob({ server_now: '2026-12-02T10:01:00.000Z' });
  const browserBehind = T0;                 // this browser's clock reads 10:00:00 when the server says 10:01:00
  const skew = clockSkewMs(job, browserBehind);
  assert.equal(skew, 60_000);
  assert.equal(runClock(job, null, browserBehind, skew).total, '1 min 00 s');
  assert.equal(runClock(job, null, T0 + 60_000, clockSkewMs(job, T0 + 60_000)).total, '1 min 00 s');
  assert.equal(runClock({ status: 'done' }, null, T0), null, 'no clock once the job has ended');
});
