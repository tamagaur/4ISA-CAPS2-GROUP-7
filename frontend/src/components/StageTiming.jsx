import React from 'react';
import { Timer } from 'lucide-react';
import { formatWhen, monthName } from '../utils/monthlyBatchSteps';
import { runComparison, secondsText, timingRows } from '../utils/monthFiles';

const STATE_WORDS = { done: 'done', running: 'running', stopped: 'stopped' };
const timeOnly = (iso) => {
  const d = new Date(iso ?? '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

// How long each stage of a run took (backend/batch_timing.py via GET /batch/job), and the earlier loads beside it (GET /batch/runs), 2026-11-30.
// `typical` (2026-12-02): this deployment's usual time per stage (GET /batch/runs), shown only when a completed load exists.
const StageTiming = ({ timing, title, runs = [], typical = null }) => {
  const { rows, totals } = timingRows(timing);
  const usual = typical?.runs > 0 ? typical : null;
  const { columns, table } = runComparison(runs);
  if (rows.length === 0 && table.length === 0) return null;
  return (
    <div className="mb-timing">
      {rows.length > 0 && (
        <>
          <h5 className="mb-subhead"><Timer size={15} aria-hidden="true" /> {title}</h5>
          <div className="mb-table-wrap">
            <table className="mb-table mb-timing-table">
              <thead><tr><th scope="col">Stage</th><th scope="col">Started</th><th scope="col">Ended</th><th scope="col">Duration</th>{usual && <th scope="col">Usually</th>}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className={r.level ? 'is-sub' : undefined}>
                    <th scope="row" style={{ paddingLeft: r.level ? '1.75rem' : undefined }}>
                      {r.label}{r.state !== 'done' && <span className="mb-small"> ({STATE_WORDS[r.state] ?? r.state})</span>}
                    </th>
                    <td>{timeOnly(r.started)}</td>
                    <td>{timeOnly(r.finished)}</td>
                    <td>{r.duration ?? ''}</td>
                    {usual && <td>{r.level === 0 ? secondsText(usual.stages?.[r.stage]) ?? '' : ''}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {totals.map((t) => <tr key={t.label}><th scope="row" colSpan={3}>{t.label}</th><td>{t.value}</td>{usual && <td>{t.total ? secondsText(usual.total_seconds) : ''}</td>}</tr>)}
              </tfoot>
            </table>
          </div>
          <p className="mb-small">{usual ? `Usually: the median of the ${usual.runs} completed ${usual.runs === 1 ? 'load' : 'loads'} recorded on this deployment; a resume of a stopped load is not counted. ` : ''}Indented rows happen inside the step above them. XGBoost is the time spent inside its training and prediction, which are spread through the forecast.</p>
        </>
      )}
      {table.length > 0 && (
        <>
          <h5 className="mb-subhead">Earlier loads, for comparison</h5>
          <div className="mb-table-wrap">
            <table className="mb-table mb-timing-table">
              <thead>
                <tr>
                  <th scope="col">Started</th><th scope="col">Month</th><th scope="col">Result</th><th scope="col">Total</th>
                  {columns.map((c) => <th scope="col" key={c.key}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{formatWhen(r.startedAt) || r.id}</th>
                    <td>{monthName(r.month)}</td>
                    <td>{r.resumed ? 'Resumed: ' : ''}{r.status === 'done' ? (r.resumed ? 'finished' : 'Finished') : (r.resumed ? 'stopped' : 'Stopped')}</td>
                    <td>{r.total ?? ''}</td>
                    {columns.map((c) => <td key={c.key}>{r.cells[c.key] ?? ''}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default StageTiming;
