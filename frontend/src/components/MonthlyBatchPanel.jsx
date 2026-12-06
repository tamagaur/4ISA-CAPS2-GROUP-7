import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, CalendarDays, Check, CheckCircle2, ChevronRight, ClipboardCheck, ClipboardList, FileSpreadsheet, FileText, Info, Loader2, Lock, Play, Sparkles, Upload, X, XCircle,
} from 'lucide-react';
import SectionLede from './ui/SectionLede';
import EmptyState from './ui/EmptyState';
import MonthlyChecklist from './MonthlyChecklist';
import LoadedMonths from './LoadedMonths';
import MonthFiles from './MonthFiles';
import StageTiming from './StageTiming';
import { ApproveFileDialog, PendingDecisionsDialog, RollbackDialog, RunConfirmDialog } from './MonthlyBatchDialogs';
import { usePermissions } from '../permissions/context';
import { P } from '../permissions/keys';
import { invalidateCache } from '../api/cache';
import {
  closeBatch, generatePracticeMonth, getBatchChecklist, getBatchFeedback, getBatchJob, getBatchRuns, getBatchStatus, removeBatchFile, rollbackMonth, runBatch, signoffBatch, uploadBatchFile, validateBatch,
} from '../api/monthlyBatch';
import { canRunAnalytics, clockSkewMs, runClock, runReasons } from '../utils/monthFiles';
import { inputsAreLocked } from '../utils/batchPage';
import {
  batchStage, canRun, decisionsBlocked, durationText, elapsedText, fileRefusals, formatBytes, formatWhen, monthName, planChange, processingFacts, removedWith, reorderPath, runHint, runningStage, runTracker, STEP_STATE, WORKFLOW, workflowStages,
} from '../utils/monthlyBatchSteps';

// Told to the layout when a job that changed the data has ended, so the date range, the caches and the figures on every page are read again.
export const DATA_CHANGED_EVENT = 'dsd:data-changed';
import './MonthlyBatchPanel.css';
import { localeOrDash } from '../utils/formatNumber';

const POLL_MS = 2000;
// One moment, two months, named so the panel and the Reorder page agree: the batch is still closing this month while the Reorder page already
// shows the plan the Run made (backend/lp_cycle.current_cycle moves at Run; this panel's month moves at Close).
const planNote = (label, reorderPage, closed) => {
  if (label === reorderPage) return 'On the Reorder page now, not closed';
  return label < reorderPage ? `Last month's plan, ${closed ? 'closed' : 'not closed yet'}` : 'Not made yet';
};
const pieces = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'));
const pct = (n) => (n == null ? 'n/a' : `${(n * 100).toFixed(1)}%`);

// What POST /batch/files takes (backend/routers/monthly_batch.py), said where the
// file is being chosen.
const FILE_FORMATS = '.xlsx, .xls or .csv, up to 100 MB';

// Whether the file is here, in words. A file waiting is not yet in the database.
const fileState = (file, loaded, refused) => {
  if (refused) return { label: 'Not accepted', badge: 'badge-critical' };
  if (file) return { label: 'File ready', badge: 'badge-success' };
  if (loaded) return { label: 'Already loaded', badge: 'badge-success' };
  return { label: 'Not uploaded', badge: 'badge-neutral' };
};

// `rejected` is a file the upload turned away, `refusals` what the file check found
// in the one waiting. Both show here, in the slot, because this is where they get fixed.
const FileSlot = ({ label, optional, hint, file, loaded, disabled, onPick, rejected, refusals = [] }) => {
  const input = useRef(null);
  const refused = Boolean(rejected) || refusals.length > 0;
  const state = fileState(file, loaded, refused);
  const size = file ? formatBytes(file.bytes) : null;
  return (
    <div className={`mb-file${refused ? ' is-refused' : ''}`}>
      <div className="mb-file-main">
        <span className="mb-tile is-small" aria-hidden="true"><FileSpreadsheet size={18} /></span>
        <div className="mb-file-text">
          <span className="mb-file-title">
            <span className="mb-file-label">{label}{optional && <span className="mb-file-optional"> (optional)</span>}</span>
            <span className={`badge ${state.badge}`}>{state.label}</span>
          </span>
          {file
            ? (
              <span className="mb-file-name">
                {file.name}{size && <span className="mb-file-size"> · {size}</span>}
                {file.period && <span className="mb-file-size"> · for {monthName(file.period)}, read from inside the file</span>}
              </span>
            )
            : <span className="mb-file-hint">{hint}</span>}
          <span className="mb-file-formats">{FILE_FORMATS}</span>
        </div>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.xls,.csv"
          aria-label={optional ? `${label} (optional)` : label}
          style={{ display: 'none' }}
          onChange={(e) => { if (e.target.files?.[0]) onPick(e.target.files[0]); e.target.value = ''; }}
        />
        <button type="button" className="btn btn-secondary btn-sm mb-file-btn" disabled={disabled} onClick={() => input.current.click()}>
          {file ? <FileText size={15} aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}
          {file ? 'Replace' : 'Choose file'}
        </button>
      </div>
      {rejected && (
        <div className="mb-file-refusal" role="alert">
          <XCircle size={16} aria-hidden="true" />
          <span><strong>{rejected.name} was not accepted.</strong> {rejected.message}</span>
        </div>
      )}
      {refusals.map((refusal) => (
        <div className="mb-file-refusal" role="alert" key={`${refusal.file}-${refusal.reason}`}>
          <XCircle size={16} aria-hidden="true" />
          <span><strong>{refusal.reason}</strong> {refusal.action}</span>
        </div>
      ))}
    </div>
  );
};

// A section's heading: its icon, its title and one line, with its action at the right.
const StepHead = ({ icon: Icon, title, lede, children }) => (
  <div className="mb-step-head">
    <span className="mb-tile" aria-hidden="true"><Icon size={20} /></span>
    <div className="mb-step-title">
      <h4>{title}</h4>
      {lede && <p className="mb-small">{lede}</p>}
    </div>
    {children}
  </div>
);

const STAGE_WORDS = { done: 'done', current: 'current step', failed: 'failed', pending: 'not yet' };

// The five stages across the top. Where the month stands comes from the backend.
const WorkflowStages = ({ stages }) => (
  <ol className="mb-flow" aria-label="Monthly processing stages">
    {stages.map((stage, i) => (
      <React.Fragment key={stage.label}>
        {i > 0 && <ChevronRight className="mb-flow-sep" size={18} aria-hidden="true" />}
        <li className={`mb-flow-step is-${stage.state}`} aria-current={stage.state === 'current' ? 'step' : undefined}>
          <span className="mb-flow-dot" aria-hidden="true">
            {stage.state === 'done' && <Check size={16} strokeWidth={3} />}
            {stage.state === 'failed' && <X size={16} strokeWidth={3} />}
            {stage.busy && <Loader2 className="mb-spin" size={16} strokeWidth={3} />}
            {!stage.busy && (stage.state === 'current' || stage.state === 'pending') && i + 1}
          </span>
          <span className="mb-flow-text">
            <span className="mb-flow-label">{stage.label}</span>
            {stage.detail && <span className="mb-flow-detail">{stage.detail}</span>}
          </span>
          <span className="visually-hidden">: {STAGE_WORDS[stage.state]}</span>
        </li>
      </React.Fragment>
    ))}
  </ol>
);

const NODE_WORDS = { done: 'done', active: 'running', failed: 'stopped', pending: 'not yet' };

// What has run for this month, in the order it runs (runTracker). A stage is
// never shown done before the backend or the running job reports it. No percentage.
const RunTracker = ({ nodes }) => (
  <ol className="mb-tracker" aria-label="What has run for this month">
    {nodes.map((node) => (
      <li key={node.id} className={`mb-node is-${node.state}`}>
        <span className="mb-node-dot" aria-hidden="true">
          {node.state === 'done' && <Check size={14} strokeWidth={3} />}
          {node.state === 'failed' && <X size={14} strokeWidth={3} />}
          {node.state === 'active' && <Loader2 className="mb-spin" size={14} strokeWidth={3} />}
        </span>
        <span className="mb-node-text">
          <span className="mb-node-label">{node.name}</span>
          {node.note && <span className="mb-node-note">{node.note}</span>}
          <span className="visually-hidden">: {NODE_WORDS[node.state]}</span>
        </span>
      </li>
    ))}
  </ol>
);

const PlanRow = ({ label, plan, note, isNew = false }) => (
  <tr className={isNew ? 'is-new' : undefined}>
    <th scope="row">{label}</th>
    <td>{localeOrDash(plan.rows, '—', 'en-US')}</td>
    <td>{localeOrDash(plan.ordering, '—', 'en-US')}</td>
    <td>{pieces(plan.pieces)}</td>
    <td>{note}</td>
  </tr>
);

const Feedback = ({ report }) => {
  const { forecast: fc, decisions: d, receipts } = report;
  return (
    <div className="mb-feedback">
      <SectionLede className="is-standalone">How {report.cycle} went</SectionLede>
      <dl className="mb-facts">
        <div>
          <dt>Forecast vs sales</dt>
          {fc.status === 'blocked' ? <dd>{fc.reason}</dd> : (
            <dd>
              {pieces(fc.forecast)} forecast, {pieces(fc.actual)} sold across {fc.scored} products.
              {' '}Error {pct(fc.wape)}, bias {pct(fc.bias)}: {fc.over} over, {fc.under} under.
            </dd>
          )}
        </div>
        <div>
          <dt>Planner decisions</dt>
          <dd>
            {d.accepted} accepted, {d.dismissed} dismissed, {d.pending} not decided.
            {' '}{d.overrides} quantity changes ({d.override_change_pieces >= 0 ? '+' : ''}{pieces(d.override_change_pieces)} pieces).
          </dd>
        </div>
        {d.reasons.length > 0 && (
          <div>
            <dt>Reasons given</dt>
            <dd>{d.reasons.map(([reason, n]) => `${reason} (${n})`).join(', ')}</dd>
          </div>
        )}
        <div>
          <dt>Accepted orders</dt>
          <dd>
            {receipts.length === 0 ? 'None recorded for this month.' : receipts.map((r) => (
              `${r.n} ${r.state === 'expected' ? 'still on the way' : 'seen in the stock count'}`
              + `${r.not_visible ? ', but stock did not rise (possible short delivery)' : ''}`
            )).join('; ')}
          </dd>
        </div>
      </dl>
      <p className="mb-small">For people to read. None of this changes the next plan.</p>
    </div>
  );
};

// How the month's run ended, from the backend (batch_checklist.run_result).
// Complete means the job exited 0 and the plan exists: a started job is not a
// finished one. Stages are what the run reported, never a percentage.
const RunStages = ({ steps }) => (
  <ul className="mb-stages">
    {steps.map((s) => (
      <li key={s.stage} className={`is-${s.state}`}>
        <span>{s.label}</span>
        <span className="mb-small">{STEP_STATE[s.state] ?? s.state}</span>
      </li>
    ))}
  </ul>
);

// How long the job has been going. It ticks, so it stays out of the screen reader's
// live region: the stage names are what get announced.
const Elapsed = ({ since }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const text = elapsedText(since, now);
  return text ? <span aria-hidden="true"> {text} so far.</span> : null;
};

// The Run progress timer (2026-12-02): total elapsed and the running stage's elapsed, ticking every second from the start times the server
// recorded (corrected by the server's clock, so a reload or a second viewer shows the same time); "usually about" only from this deployment's
// own completed loads (GET /batch/runs `typical`), never a rehearsal or another machine's figure. The ticking numbers stay out of the screen
// reader's live region, as Elapsed above does.
const RunClock = ({ job, typical }) => {
  const [now, setNow] = useState(() => Date.now());
  const [skew, setSkew] = useState(0);
  // The gap between the server's clock and this browser's, taken each time a new job answer arrives.
  useEffect(() => { setSkew(clockSkewMs(job, Date.now())); }, [job]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const clock = runClock(job, typical, now, skew);
  if (!clock?.total) return null;
  return (
    <div className="mb-run-clock">
      <p className="mb-small" aria-hidden="true">
        Total elapsed <strong>{clock.total}</strong>
        {clock.stageLabel && clock.stage && <> · {clock.stageLabel}: <strong>{clock.stage}</strong>{clock.usualStage && ` (usually ${clock.usualStage})`}</>}
      </p>
      {clock.usualTotal && (
        <p className="mb-small">Usually {clock.usualTotal} (based on {clock.basedOn} past {clock.basedOn === 1 ? 'run' : 'runs'}).</p>
      )}
      {clock.slow && <p className="mb-small" role="status">Taking longer than usual, still running.</p>}
    </div>
  );
};

const OUTPUT_KIND = { plan: 'Run the month', validate: 'Validation', practice: 'Practice sales', close: 'Close the month', rollback: 'Roll back a month' };
const OUTPUT_STATUS = { running: 'Running', done: 'Finished', failed: 'Stopped' };

// How the last load or rollback ended, once the month has moved on and the result banner of the month no longer applies. Times are the job's own.
const LiveJobBanner = ({ job }) => {
  if (!job?.id || !['plan', 'rollback'].includes(job.kind) || job.status === 'running' || job.status === 'idle') return null;
  const took = durationText(job.started_at, job.finished_at);
  const label = monthName(job.month);
  if (job.status === 'failed') {
    return (
      <div className="mb-result is-failed" role="alert">
        <h5><XCircle size={16} aria-hidden="true" /> {job.kind === 'rollback' ? `Rolling back ${label} did not finish` : `${label} did not finish loading`}</h5>
        <p>{job.kind === 'rollback'
          ? 'It stopped in one of two places, and the saved log says which. If the restore itself was refused (a table did not match the saved state), nothing was changed. If the restore went through and a check after it failed (the plan or the pinned figures), the tables are already back as they were before this month. Either way the rollback points are kept, so it can be run again.'
          : 'Run it again to continue where it stopped, or roll the month back to return to how things were.'}
        {took ? ` It ran for ${took}.` : ''}</p>
      </div>
    );
  }
  return (
    <div className="mb-result is-completed" role="status">
      <h5><CheckCircle2 size={16} aria-hidden="true" /> {job.kind === 'rollback' ? `${label} rolled back` : `${label} loaded`}</h5>
      <p>{job.kind === 'rollback'
        ? `The system is back to how it was before ${label} was loaded. Every table was checked against the saved state.`
        : 'The sales are in, and the forecast, classification and order plan have been updated. Every page now reads the new month.'}
      {took ? ` Total time ${took}.` : ''}</p>
    </div>
  );
};

// A load that stopped without the server saying so (it restarted: its job list is in memory). Two ways to know: this page was
// following a job the server no longer has, or the month's sales are in the database, the server has no job, and no plan was
// written (the "ready" stage, which a live load passes through only while it runs). The exit is the admin's rollback, below.
const LostJobNotice = ({ lost, month, canRollback }) => {
  const what = lost ? (lost.kind === 'rollback' ? 'a rollback' : lost.kind === 'plan' ? 'a month load' : 'a step') : 'a month load';
  const label = monthName(lost?.month || month);
  return (
    <div className="mb-result is-failed" role="alert">
      <h5><AlertTriangle size={16} aria-hidden="true" /> {lost ? `The server stopped following ${what} for ${label}` : `${label} did not finish loading`}</h5>
      <p>
        {lost
          ? `The server restarted while ${what} was running, so this page cannot tell how it ended. Check the months listed under Loaded months below before doing anything else.`
          : `The sales for ${label} are in the database but its plan was not written. That usually means the server restarted during the load; nothing will finish it by itself.`}
        {' '}
        {canRollback
          ? 'An administrator can roll the month back from Loaded months, then upload the file again.'
          : 'Ask an administrator to roll the month back, then upload the file again.'}
      </p>
    </div>
  );
};

// The last job: how it ended and the stages it reached. The raw lines are not here on
// purpose: GET /batch/job stopped returning them because they can carry internals
// (docs/MONTHLY_BATCH_REVIEW.md), and the full output stays in the saved log.
const JobOutput = ({ job }) => {
  if (!job?.id) return null;
  const failed = job.status === 'failed';
  return (
    <details className="mb-output" open={job.status === 'running' || failed}>
      <summary>
        <span className="mb-output-title">Output of the last step</span>
        <span className="mb-small">
          {OUTPUT_KIND[job.kind] ?? job.kind}: {OUTPUT_STATUS[job.status] ?? job.status}{failed && job.exit_code != null ? ` (exit ${job.exit_code})` : ''}
          {job.status === 'running' ? <Elapsed since={job.started_at} /> : (durationText(job.started_at, job.finished_at) && ` in ${durationText(job.started_at, job.finished_at)}`)}
        </span>
      </summary>
      {job.steps?.length > 0 && <RunStages steps={job.steps} />}
      <p className="mb-small">Job {job.id}. The full technical log is saved under local/monthly_batch/logs.</p>
    </details>
  );
};

// After the close. The page stays on the closed month until it is reloaded, because
// the backend then opens the next one (run_month.current_month).
const ClosedBanner = ({ month, nextMonth, nextPlan, closedAt }) => (
  <div className="mb-result is-closed" role="status">
    <h5><Lock size={16} aria-hidden="true" /> {month} is closed</h5>
    <p>Its accepted orders are settled against the stock count and its plan is marked closed. Nothing was deleted, and an administrator can reopen it.</p>
    <dl className="mb-result-facts">
      {closedAt && <div><dt>Closed</dt><dd>{closedAt}</dd></div>}
      <div><dt>Next month</dt><dd>{nextMonth}</dd></div>
      <div><dt>Its plan</dt><dd>{localeOrDash(nextPlan.rows, '—', 'en-US')} products, {pieces(nextPlan.pieces)} pieces</dd></div>
    </dl>
    <p className="mb-small">Reload the page to move on to {nextMonth}.</p>
  </div>
);

const RunResult = ({ result, job }) => {
  if (!result) return null;
  if (result.state === 'processing') {
    const now = runningStage(job);
    return (
      <div className="mb-result is-processing" role="status">
        <h5><Loader2 className="mb-spin" size={16} aria-hidden="true" /> {result.kind === 'close' ? `Closing ${result.month}` : result.kind === 'practice' ? 'Generating practice sales' : `Processing ${result.month}`}</h5>
        <p>{now ? `Now on: ${now}.` : 'Starting.'}<Elapsed since={job?.started_at} /></p>
        <p className="mb-small">This takes a few minutes. A reload is safe: it comes back still running.</p>
      </div>
    );
  }
  if (result.state === 'completed') {
    const when = formatWhen(result.finished_at);
    return (
      <div className="mb-result is-completed" role="status">
        <h5><CheckCircle2 size={16} aria-hidden="true" /> Monthly Processing Complete</h5>
        <p>The selected month&apos;s data has been processed successfully. Review the new plan, then close the month.</p>
        <dl className="mb-result-facts">
          <div><dt>Processing month</dt><dd>{result.month}</dd></div>
          {when && <div><dt>Completed</dt><dd>{when}</dd></div>}
          {durationText(result.started_at, result.finished_at) && <div><dt>Total time</dt><dd>{durationText(result.started_at, result.finished_at)}</dd></div>}
          {result.run_id != null && <div><dt>Plan run</dt><dd>{result.run_id}</dd></div>}
        </dl>
      </div>
    );
  }
  return (
    <div className="mb-result is-failed" role="alert">
      <h5><XCircle size={16} aria-hidden="true" /> {result.kind === 'plan' ? 'Monthly Processing Failed' : `${result.failed_stage} failed`}</h5>
      <p>{result.kind === 'plan' ? "An issue occurred while processing the selected month's data." : result.message}</p>
      <dl className="mb-result-facts">
        {result.kind === 'plan' && <div><dt>Stopped at</dt><dd>{result.failed_stage}</dd></div>}
        {result.kind === 'plan' && <div><dt>What happened</dt><dd>{result.message}</dd></div>}
        <div><dt>What to do</dt><dd>{result.action}</dd></div>
      </dl>
    </div>
  );
};

// The Data Management page's monthly batch. DataUpload shows this only when the
// backend says it is enabled, which today means the local practice database.
// DataUpload starts the page's three reads together and hands their answers down (2026-12-06): `initialStatus`, `checklistFeed` and `runsFeed` may be
// the last visit's answers, drawn at once; `refreshing` is true until the server has answered the status and the checklist again, and every
// button that acts stays off meanwhile, so nobody acts on an old status.
const MonthlyBatchPanel = ({ initialStatus, checklistFeed = null, checklistError = null, runsFeed = null, refreshing = false }) => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const [status, setStatus] = useState(initialStatus);
  const [job, setJob] = useState(initialStatus.job);
  const [checklist, setChecklist] = useState(checklistFeed);
  const [feedback, setFeedback] = useState(null);
  const [calendarFactor, setCalendarFactor] = useState(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);     // 'decisions' | 'run' | 'approve' | 'rollback'
  const [rejected, setRejected] = useState({});   // { sales | count: { name, message } }
  const [rollbackTarget, setRollbackTarget] = useState(null);
  const [lostJob, setLostJob] = useState(null);     // a job this page saw running that the server no longer knows (it restarted), { kind, month }
  const [rejectedFiles, setRejectedFiles] = useState([]);   // live: files an upload turned away, each with its reason
  const [runs, setRuns] = useState(runsFeed?.runs || []);  // live: the newest runs with their stage timing (GET /batch/runs)
  const [typical, setTypical] = useState(runsFeed?.typical || null);   // live: what a load usually takes here (GET /batch/runs `typical`)
  const ownRead = useRef(false);                      // this panel has read the server itself (after a step): what the page started with is older than that
  const refreshingNow = useRef(refreshing);           // read by act(), which must not run on a status the server has not confirmed
  useEffect(() => { refreshingNow.current = refreshing; }, [refreshing]);
  const followed = useRef(null);                      // the running job being followed: { kind, month }
  const uploadStep = useRef(null);
  const live = status.mode === 'live';             // the database the pages read: months are loaded and rolled back, not closed
  const canRollback = live && hasPermission(P.DATA_ROLLBACK);
  const month = status.month;
  const running = job?.status === 'running';
  const stage = running ? 'running' : batchStage({ ...status, job });

  // Both answers are read fresh, so the page never acts on what it saw earlier. A live month moves on once it is loaded or rolled back, so the
  // server is asked for the month in play instead of the one this page last showed.
  const refresh = useCallback(async (forMonth) => {
    const ask = initialStatus.mode === 'live' ? undefined : forMonth;
    ownRead.current = true;
    const [next, list] = await Promise.all([getBatchStatus(ask), getBatchChecklist(ask)]);
    setStatus(next);
    setJob(next.job);
    setChecklist(list);
    return list;
  }, [initialStatus.mode]);

  // The earlier runs, for the timing comparison: DataUpload reads them when the page opens (runsFeed); this reads them again whenever a job ends.
  const readRuns = useCallback(async () => {
    if (initialStatus.mode !== 'live') return;
    try {
      const body = await getBatchRuns(10);
      setRuns(body.runs || []);
      setTypical(body.typical || null);
    } catch {
      setRuns([]);      // the comparison is a reading aid: a failure to read it never blocks the page
      setTypical(null);
    }
  }, [initialStatus.mode]);

  // The page's own reads arrive after this panel is drawn when it started from the last visit's answers: take them in, unless this panel has read newer.
  useEffect(() => {
    if (ownRead.current) return;
    setStatus(initialStatus);
    setJob(initialStatus.job);
  }, [initialStatus]);
  useEffect(() => { if (!ownRead.current) setChecklist(checklistFeed); }, [checklistFeed]);
  useEffect(() => { if (checklistError) setError(checklistError); }, [checklistError]);
  useEffect(() => {
    if (ownRead.current || !runsFeed) return;
    setRuns(runsFeed.runs || []);
    setTypical(runsFeed.typical || null);
  }, [runsFeed]);

  // One request at a time. `busy` disables the buttons on the next render, which
  // is too late for a second click on the same button; this answers at once.
  const inFlight = useRef(false);
  const act = async (fn) => {
    if (inFlight.current || refreshingNow.current) return;
    inFlight.current = true;
    setError('');
    setNotice('');
    setLostJob(null);
    setBusy(true);
    try {
      await fn();
      setJob(await getBatchJob());
    } catch (e) {
      setError(e.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  // While a step runs, follow it; when it ends, read the new state of the month.
  useEffect(() => {
    if (job?.status !== 'running') return undefined;
    followed.current = { kind: job.kind, id: job.id, month: job.month };
    const timer = setInterval(async () => {
      try {
        const next = await getBatchJob();
        setJob(next);
        // The server keeps its job in memory only. A restart (Render redeploys, sleeps and restarts) leaves it answering
        // "idle" or a different job: say so, instead of dropping the job without a word (scenario audit 2026-11-18).
        if (next.status === 'idle' || (next.id && followed.current?.id && next.id !== followed.current.id)) {
          setLostJob(followed.current);
        } else if (next.status !== 'running') {
          setLostJob(null);
        }
        if (next.status !== 'running') {
          clearInterval(timer);
          setFeedback(null);
          readRuns();
          const list = await refresh(month);
          if (next.kind === 'validate' && decisionsBlocked(list)) setDialog('decisions');
          if (live && ['plan', 'rollback'].includes(next.kind || followed.current?.kind)) {
            // The data changed under every page: forget what they fetched, and let the layout read the newest month again.
            invalidateCache();
            window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
          }
        }
      } catch (e) {
        setError(e.message);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [job?.status, month, refresh, live, readRuns]);

  useEffect(() => {
    if (live || (stage !== 'review' && stage !== 'closed')) return undefined;
    let current = true;
    getBatchFeedback(month).then((r) => { if (current) setFeedback(r); }).catch((e) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [stage, month, live]);

  // A refusal is said in the file's own slot. The file on record may have changed
  // either way, so the month is read again.
  const pick = (kind) => (file) => act(async () => {
    setRejected((current) => ({ ...current, [kind]: null }));
    try {
      await uploadBatchFile(month, kind, file);
    } catch (e) {
      setRejected((current) => ({ ...current, [kind]: { name: file.name, message: e.message } }));
    }
    await refresh(month);
  });

  // Live: every chosen file is sent on its own and checked on its own; one turned away does not stop the others.
  const pickMany = (files) => act(async () => {
    const turnedAway = [];
    for (const file of files) {
      try {
        await uploadBatchFile(month, 'sales', file);
      } catch (e) {
        turnedAway.push({ name: file.name, message: e.message });
      }
    }
    setRejectedFiles(turnedAway);
    await refresh(month);
  });

  const removeFile = (file) => act(async () => {
    setRejectedFiles([]);
    await removeBatchFile(month, file.id);
    await refresh(month);
  });

  const validate = () => act(async () => {
    const res = await validateBatch(month);
    if (!res.started) {
      const list = await refresh(month);
      if (decisionsBlocked(list)) setDialog('decisions');
    }
  });

  const rollback = () => {
    const target = rollbackTarget;
    setDialog(null);
    setRollbackTarget(null);
    act(async () => { await rollbackMonth(target); });
  };

  const run = (acceptWaiting = false) => {
    setDialog(null);
    act(async () => {
      try {
        await runBatch(month, calendarFactor, acceptWaiting);
      } catch (e) {
        // Something changed since the last look. The backend's answer stands.
        if (e.code === 'batch_checks_failed') {
          const list = await refresh(month);
          if (decisionsBlocked(list)) setDialog('decisions');
        }
        throw e;
      }
    });
  };

  const approve = async () => {
    await signoffBatch(month);
    await refresh(month);
    setDialog(null);
    setNotice('The file is approved. It can load as long as it does not change.');
  };

  const onCheckAction = (actionId) => {
    if (actionId === 'validate') validate();
    else if (actionId === 'review_recommendations') setDialog('decisions');
    else if (actionId === 'approve') setDialog('approve');
    else if (actionId === 'upload') uploadStep.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const expectedTotal = Math.round(status.next_plan.pieces);
  const change = planChange(status.plan.pieces, status.next_plan.pieces);
  const practiceAvailable = !live && month === status.practice_month && !status.checks.sales_loaded;
  const workflow = WORKFLOW[checklist?.workflow];
  const facts = processingFacts({ ...status, job }, checklist);
  const result = checklist?.result ?? status.result;
  const shownResult = running && job.kind !== 'validate' ? { state: 'processing', kind: job.kind, month: live ? job.month : month } : result;
  const generatedMonths = (status.loaded || []).map((entry) => entry.month);
  const waitingOrders = checklist?.decisions?.unresolved || 0;
  const hint = runHint(checklist, calendarFactor);
  const inputsLocked = inputsAreLocked({ running, busy, refreshing });
  const finished = !live && (stage === 'review' || stage === 'closed');
  const closeMissing = status.close_missing || [];
  const validating = running && job.kind === 'validate';
  const runningPlan = running && job.kind === 'plan';
  const stages = workflowStages(checklist?.workflow, job, facts);
  const planWritten = finished && checklist?.workflow !== 'failed';
  // A loaded month has no stock count of its own to load, so that node is left out of its progress.
  const nodes = runTracker(checklist, job).filter((node) => !(live && node.id === 'count_loaded'));
  const monthFiles = live ? (checklist?.month_files ?? status.month_files) : null;
  const reasons = live ? runReasons(checklist, calendarFactor, monthFiles) : [];
  const runAllowed = live ? canRunAnalytics(checklist, calendarFactor, monthFiles) : canRun(checklist, calendarFactor);
  // The job this server ran last, else (after a restart, when the server's memory is empty) the newest load kept in the run records.
  const jobTiming = live && ['plan', 'rollback'].includes(job?.kind) ? job.timing : null;
  const lastLoad = live ? runs.find((r) => r.kind === 'plan') : null;
  const shownTiming = jobTiming ?? lastLoad?.timing ?? null;
  const timingTitle = jobTiming
    ? (job?.status === 'running' ? 'Stage timing so far' : `Stage timing of the last ${job?.kind === 'rollback' ? 'rollback' : 'load'}`)
    : `Stage timing of the last load (${monthName(lastLoad?.month)}, ${formatWhen(lastLoad?.started_at) || 'time not recorded'})`;

  return (
    <section className="mb-panel" aria-label="Monthly Data Processing">
      {live ? (
        <>
          {status.blocked && (
            <p className="ui-note is-warning mb-note-raised" role="note">
              <AlertTriangle size={16} aria-hidden="true" />
              <span><strong>Loading is switched off on this server.</strong> {status.blocked}</span>
            </p>
          )}
          {monthFiles?.reminder && (
            <p className="ui-note is-warning mb-note-raised mb-reminder" role="status">
              <CalendarDays size={16} aria-hidden="true" />
              <span><strong>{monthFiles.reminder}</strong></span>
            </p>
          )}
          {generatedMonths.length > 0 && (
            <p className="ui-note is-info mb-note-raised" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                Sales for {generatedMonths.map(monthName).join(' and ')} {generatedMonths.length === 1 ? 'is' : 'are'} generated: SSM has not sent {generatedMonths.length === 1 ? 'that month’s' : 'those months’'} file.
                The plan and the forecasts after {generatedMonths.length === 1 ? 'it' : 'them'} rest on {generatedMonths.length === 1 ? 'it' : 'them'}, and forecast error is not shown for {generatedMonths.length === 1 ? 'it' : 'them'}.
              </span>
            </p>
          )}
        </>
      ) : (
        <p className="ui-note is-info mb-note-raised" role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Local practice database.</strong> This runs the real monthly steps on its own copy, not on the live system. The Dashboard and Reorder pages read this copy too and say so, so what a run does appears on them.
            {status.synthetic_rows > 0 && ` ${pieces(status.synthetic_rows)} sales rows this month are generated practice data, so nothing here is a real result.`}
          </span>
        </p>
      )}

      <div className="mb-body">
        <div className="mb-overview">
          <header className="mb-head">
            <span className="mb-tile" aria-hidden="true"><CalendarDays size={20} /></span>
            <div>
              <h3 className="mb-title">Monthly Data Processing</h3>
              <p className="mb-small">Upload and validate monthly records before updating inventory analytics.</p>
            </div>
            {workflow && <span className="visually-hidden" role="status">{workflow.label}</span>}
          </header>

          <div className="mb-month">
            <CalendarDays size={18} aria-hidden="true" />
            <span>
              <span className="mb-month-label">Processing month</span>
              <strong>{facts.month}</strong>
            </span>
          </div>
        </div>

        <WorkflowStages stages={live ? stages.slice(0, 3) : stages} />

        {refreshing && (
          <p className="mb-refreshing" role="status">
            <Loader2 className="mb-spin" size={14} aria-hidden="true" /> Refreshing… the buttons stay off until the server has said where the month stands.
          </p>
        )}
        {error && <p className="ui-note is-warning mb-note-raised" role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{error}</span></p>}
        {notice && <p className="ui-note is-success mb-note-raised" role="status"><CheckCircle2 size={16} aria-hidden="true" /><span>{notice}</span></p>}
        <RunResult result={shownResult} job={job} />
        {live && !running && <LiveJobBanner job={job} />}
        {live && !running && (lostJob || (stage === 'ready' && status.checks.sales_loaded && !job?.id)) && <LostJobNotice lost={lostJob} month={month} canRollback={canRollback} />}
        {stage === 'closed' && (
          <ClosedBanner month={month} nextMonth={status.next_month} nextPlan={status.next_plan} closedAt={job?.kind === 'close' ? formatWhen(job.finished_at) : null} />
        )}

        <ol className="mb-steps">
          <li className="mb-step mb-step-upload" ref={uploadStep}>
            <StepHead
              icon={Upload}
              title={live ? '1. Upload files' : '1. Upload monthly data'}
              lede={live
                ? 'Unilever sales per product for one month, in one file or several. The month is read from inside each file, never from its name. Del Monte has no per-product sales, so it has no file here.'
                : 'Unilever only: sales per product and stock count for the processing month. Del Monte has no per-product sales, so it has no file here.'}
            />
            {status.checks.sales_loaded ? (
              <p className="mb-done"><CheckCircle2 size={16} aria-hidden="true" /> {month} sales are in the database.</p>
            ) : live ? (
              <MonthFiles monthFiles={monthFiles} disabled={inputsLocked} onUpload={pickMany} onRemove={removeFile} rejected={rejectedFiles} />
            ) : (
              <div className="mb-files">
                <FileSlot label="Sales per product" hint={live ? `The sales file for ${monthName(month)}` : 'The Unilever sales-per-SKU file'} file={status.files.sales} disabled={inputsLocked} onPick={pick('sales')} rejected={rejected.sales} refusals={fileRefusals(checklist, 'Sales per product')} />
                {!live && <FileSlot label="Stock count" optional hint="The month's stock count" file={status.files.count} loaded={status.checks.count_loaded} disabled={inputsLocked} onPick={pick('count')} rejected={rejected.count} refusals={fileRefusals(checklist, 'Stock count')} />}
                {practiceAvailable && (
                  <div className="mb-practice">
                    <span className="mb-tile is-small is-info" aria-hidden="true"><Sparkles size={18} /></span>
                    <div className="mb-practice-text">
                      <span className="mb-file-label">No file? Generate practice sales</span>
                      <span className="mb-file-hint">Create practice sales data for {month} to try the full process.</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={inputsLocked}
                        onClick={() => act(() => generatePracticeMonth(month))}
                      >
                        <Sparkles size={15} aria-hidden="true" />
                        Generate practice sales
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </li>

          <li className="mb-step mb-step-validate">
            <StepHead
              icon={ClipboardCheck}
              title="2. Validate"
              lede={live ? 'Reads the file again, dates it from its contents and checks it against the system and the Reorder page’s decisions. It loads nothing.' : "Carries over the Reorder page's decisions and checks any waiting file. It loads nothing."}
            >
              <button
                type="button"
                className={`btn mb-step-action ${checklist?.workflow === 'ready_for_validation' ? 'btn-primary' : 'btn-secondary'}`}
                disabled={inputsLocked || finished}
                onClick={validate}
              >
                {validating ? <Loader2 className="mb-spin" size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                {validating ? 'Validating' : (live ? 'Check the Files Again' : (checklist?.validated ? 'Run Validation Again' : 'Run Validation'))}
              </button>
            </StepHead>
            <MonthlyChecklist checklist={checklist} onAction={onCheckAction} busy={inputsLocked} />
          </li>

          <li className="mb-step mb-step-run">
            <StepHead
              icon={Play}
              title={live ? '3. Run analytics' : '3. Run the month'}
              lede={live
                ? `Saves a way back, loads every uploaded file of the month, then updates ABC, the forecast and the order plan for ${status.next_month}.`
                : `Loads any files, then updates ABC, the forecast and the order plan for ${status.next_month}. It stops before anything is closed.`}
            />
            <div className="mb-run">
              <div className="mb-run-controls">
                {planWritten ? (
                  <p className="mb-done"><CheckCircle2 size={16} aria-hidden="true" /> The {status.next_month} plan is written.</p>
                ) : (
                  <>
                    <fieldset className="mb-choice" disabled={inputsLocked}>
                      <legend>Calendar factor</legend>
                      {/* Live loads run with the factor on only (the backend refuses off there: batch_calendar_factor_live). */}
                      {(live ? ['on'] : ['on', 'off']).map((value) => (
                        <label key={value} className={`mb-choice-option${calendarFactor === value ? ' is-selected' : ''}`}>
                          <input type="radio" name="calendar-factor" value={value} checked={calendarFactor === value} onChange={() => setCalendarFactor(value)} />
                          {value === 'on' ? 'On (as the live forecast)' : 'Off'}
                        </label>
                      ))}
                    </fieldset>
                    <button
                      type="button"
                      className="btn btn-primary mb-run-btn"
                      disabled={inputsLocked || !runAllowed}
                      onClick={() => setDialog('run')}
                    >
                      {runningPlan ? <Loader2 className="mb-spin" size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                      {runningPlan ? 'Running' : (live ? 'Run analytics' : 'Run the Month')}
                    </button>
                    {!live && hint && <p className="mb-run-gate"><Lock size={14} aria-hidden="true" /> {hint}</p>}
                    {live && reasons.length > 0 && (
                      <ul className="mb-run-gate mb-run-reasons" aria-label="Why Run analytics is not available">
                        {reasons.map((r) => <li key={r}><Lock size={14} aria-hidden="true" /> {r}</li>)}
                      </ul>
                    )}
                  </>
                )}
              </div>
              <div className="mb-run-progress">
                <h5 className="mb-subhead">Run progress</h5>
                {running && <RunClock job={job} typical={typical} />}
                {nodes.length > 0 && <RunTracker nodes={nodes} />}
              </div>
            </div>
            <JobOutput job={job} />
            {live && (
              <StageTiming
                timing={shownTiming}
                title={timingTitle}
                runs={runs}
                typical={typical}
              />
            )}
          </li>

          {live && (
            <li className="mb-step mb-step-loaded">
              <StepHead icon={ClipboardList} title="4. Loaded months" lede="Each month loaded, the plan it produced, and the way back." />
              <LoadedMonths
                loaded={status.loaded}
                released={status.loaded_without_rollback_point}
                max={status.max_rollback_points}
                canRollback={canRollback}
                busy={inputsLocked}
                onRollback={(m) => { setRollbackTarget(m); setDialog('rollback'); }}
              />
            </li>
          )}

          {!live && (
          <li className="mb-step mb-step-review">
            <StepHead icon={ClipboardList} title="4. Review the new plan" lede={finished ? 'The current plan beside the new one.' : 'The old and new plans appear here after the run.'} />
            {finished ? (
              <>
                <div className="mb-table-wrap">
                  <table className="mb-table">
                    <thead><tr><th scope="col">Plan</th><th scope="col">Products</th><th scope="col">Ordering</th><th scope="col">Pieces</th><th scope="col">Note</th></tr></thead>
                    <tbody>
                      <PlanRow label={month} plan={status.plan} note={planNote(month, status.reorder_page_month, status.cycle_state === 'closed')} />
                      <PlanRow label={status.next_month} plan={status.next_plan} note={[planNote(status.next_month, status.reorder_page_month, false), change && `${change} the ${month} plan`].filter(Boolean).join('. ')} isNew />
                    </tbody>
                  </table>
                </div>
                {status.count_lines.slice(0, 1).map((line) => <p className="mb-small" key={line}>{line}</p>)}
                {feedback && <Feedback report={feedback} />}
              </>
            ) : (
              <>
                <EmptyState icon={FileText} title="No new plan to review yet" className="mb-empty">
                  Run the month to generate the updated plan.
                </EmptyState>
                <p className="ui-note is-info" role="note">
                  <Info size={16} aria-hidden="true" />
                  <span>After a successful run, comparison results (old vs. new plan) will appear here.</span>
                </p>
              </>
            )}
          </li>
          )}

          {!live && (
          <li className="mb-step mb-step-close">
            <StepHead icon={Lock} title={`5. Close ${month}`} lede="Completes the month after you have reviewed the plan. It settles accepted orders against the stock count and marks this month's plan closed. Nothing is deleted." />
            {stage === 'closed' ? (
              <p className="mb-done"><CheckCircle2 size={16} aria-hidden="true" /> {month} is closed.</p>
            ) : (
              <>
                {stage === 'review' && closeMissing.length > 0 && (
                  <p className="mb-small">Closing will be refused until: {closeMissing.join('; ')}.</p>
                )}
                <label className="mb-confirm">
                  <input type="checkbox" checked={reviewed} disabled={stage !== 'review'} onChange={(e) => setReviewed(e.target.checked)} />
                  <span>
                    <span className="mb-confirm-text">I have read the plan above{stage === 'review' ? ` (${pieces(expectedTotal)} pieces)` : ''}.</span>
                    <span className="mb-small mb-confirm-help">Check the plan and the forecast before closing the month.</span>
                  </span>
                </label>
                <button
                  type="button"
                  className="btn mb-close-btn"
                  disabled={stage !== 'review' || !reviewed || !calendarFactorForClose(calendarFactor) || inputsAreLocked({ busy, refreshing })}
                  onClick={() => act(() => closeBatch(month, calendarFactorForClose(calendarFactor), expectedTotal))}
                >
                  <Lock size={15} aria-hidden="true" />
                  Close {month}
                </button>
              </>
            )}
          </li>
          )}
        </ol>
      </div>

      {dialog === 'decisions' && checklist && (
        <PendingDecisionsDialog
          month={month}
          nextMonth={status.next_month}
          decisions={checklist.decisions}
          canReview={hasPermission(P.LP_VIEW)}
          onReview={() => navigate(reorderPath(checklist.decisions))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'run' && checklist && (
        <RunConfirmDialog
          month={month}
          nextMonth={status.next_month}
          calendarFactor={calendarFactor}
          warnings={checklist.summary.warning}
          waiting={live ? waitingOrders : 0}
          canDecide={hasPermission(P.LP_DECIDE)}
          live={live}
          onConfirm={run}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'rollback' && rollbackTarget && (
        <RollbackDialog
          month={rollbackTarget}
          alsoRemoves={removedWith(status.loaded, rollbackTarget)}
          restoresTo={(status.loaded || []).find((entry) => entry.month === rollbackTarget)?.restores_to}
          onConfirm={rollback}
          onClose={() => { setDialog(null); setRollbackTarget(null); }}
        />
      )}
      {dialog === 'approve' && checklist && (
        <ApproveFileDialog fileCheck={checklist.file_check} onApprove={approve} onClose={() => setDialog(null)} />
      )}
    </section>
  );
};

// The close does not use the factor; run_month requires the argument on every call.
const calendarFactorForClose = (chosen) => chosen || 'on';

export default MonthlyBatchPanel;
