import test from 'node:test';
import assert from 'node:assert/strict';
import { canRunAnalytics, fileCheckText, runComparison, runReasons, secondsText, storageNote, timingRows } from './monthFiles.js';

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
