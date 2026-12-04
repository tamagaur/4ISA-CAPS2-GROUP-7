import React, { useState } from 'react';
import { AlertTriangle, FileCheck2, Play, RotateCcw } from 'lucide-react';
import Modal from './Modal';
import { monthName } from '../utils/monthlyBatchSteps';
import { localeOrDash } from '../utils/formatNumber';

const Shell = ({ title, icon: Icon, onClose, closable = true, children, actions }) => (
  <Modal
    isOpen
    onClose={onClose}
    label={title}
    overlayClassName="mb-dialog-overlay"
    containerClassName="mb-dialog"
    closeOnOverlayClick={closable}
    closeOnEscape={closable}
  >
    <div className="mb-dialog-head">
      <span className="mb-dialog-icon"><Icon size={18} aria-hidden="true" /></span>
      <h3>{title}</h3>
    </div>
    <div className="mb-dialog-body">{children}</div>
    <div className="mb-dialog-actions">{actions}</div>
  </Modal>
);

const Fact = ({ term, children }) => (
  <div>
    <dt>{term}</dt>
    <dd>{children}</dd>
  </div>
);

// There is deliberately no way past this dialog: closing it starts nothing, and
// POST /batch/run and scripts.run_month refuse on their own.
export const PendingDecisionsDialog = ({ month, nextMonth, decisions, canReview, onReview, onClose }) => (
  <Shell
    title="Pending Reorder Decisions"
    icon={AlertTriangle}
    onClose={onClose}
    actions={(
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
        {canReview && <button type="button" className="btn btn-primary" onClick={onReview}>Review Recommendations</button>}
      </>
    )}
  >
    <p>There are still reorder recommendations awaiting a decision. Please review and resolve them before running the next month&apos;s data.</p>
    <dl className="mb-dialog-facts">
      <Fact term="Awaiting a decision">{localeOrDash(decisions.unresolved, '—', 'en-US')}{decisions.unresolved != null ? ` ${decisions.unresolved === 1 ? 'recommendation' : 'recommendations'}` : ''}</Fact>
      <Fact term="Staff requests awaiting an admin">{localeOrDash(decisions.staff_requests, '—', 'en-US')}{decisions.staff_requests != null ? ` ${decisions.staff_requests === 1 ? 'request' : 'requests'}` : ''}</Fact>
      <Fact term="Processing month">{month}</Fact>
    </dl>
    <p className="mb-small">
      Once the {nextMonth} plan is written, these rows can no longer be decided. Accepted orders count as stock on the way in that plan, so an open decision would change what it orders.
    </p>
    <p className="mb-small">Decisions made on the Reorder Recommendations page are carried over when you run validation again.</p>
    {!canReview && <p className="mb-small">You don&apos;t have access to the Reorder Recommendations page. Ask an admin to settle these.</p>}
  </Shell>
);

export const RunConfirmDialog = ({ month, nextMonth, calendarFactor, warnings, waiting = 0, canDecide = true, live = false, onConfirm, onClose }) => {
  const [accept, setAccept] = useState(false);
  return (
    <Shell
      title="Run Monthly Data Processing?"
      icon={Play}
      onClose={onClose}
      actions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={waiting > 0 && (!canDecide || !accept)} onClick={() => onConfirm(accept)}>Confirm and Run</button>
        </>
      )}
    >
      <p>All required validations have passed. The system is ready to process the latest month&apos;s data.</p>
      <dl className="mb-dialog-facts">
        <Fact term="Processing month">{month}</Fact>
        <Fact term="Writes the plan for">{nextMonth}</Fact>
        <Fact term="Calendar factor">{calendarFactor === 'on' ? 'On (as the live forecast)' : 'Off'}</Fact>
      </dl>
      {warnings > 0 && <p className="mb-small">The checklist has {warnings} warning{warnings === 1 ? '' : 's'} you may want to read first.</p>}
      {waiting > 0 && !canDecide && (
        <p className="mb-small">{localeOrDash(waiting, '—', 'en-US')} orders of the {month} plan still wait for a decision. Accepting orders is an admin&apos;s decision, so ask an admin to run this month.</p>
      )}
      {waiting > 0 && canDecide && (
        <label className="mb-confirm">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>
            <span className="mb-confirm-text">Accept the {localeOrDash(waiting, '—', 'en-US')} orders that still wait for a decision, at the recommended quantity.</span>
            <span className="mb-small mb-confirm-help">
              The next plan cannot be made while an order of the {month} plan waits. Accepted orders count as stock on the way in. Rolling this month back puts every one back.
            </span>
          </span>
        </label>
      )}
      <p className="mb-small">
        {live
          ? `The month is loaded, then the plan for ${nextMonth} is made. Nothing is closed, and the month can be rolled back afterwards.`
          : 'It stops before anything is closed, so you can review the new plan.'}
      </p>
    </Shell>
  );
};

// A rollback undoes everything after its rollback point, so it is said in full and needs a deliberate click.
// What goes back and what stays follows scripts/demo_revert.py EXCLUDED_TABLES (accounts, sign-ins, one-time links,
// two-step set-ups, permission overrides and direct-apply grants stay since d051bee; so do app.audit_log,
// public.month_upload and public.batch_run). Everything else is put back, including what the Reorder Recommendations
// and SKU Management pages save and the notifications. Said in two plain lists with the reason (adviser consultation of 2026-11-29:
// say of what, and why), in place of one sentence that still said accounts and passwords go back.
export const RollbackDialog = ({ month, alsoRemoves, restoresTo, onConfirm, onClose }) => (
  <Shell
    title={`Roll back ${monthName(month)}?`}
    icon={RotateCcw}
    onClose={onClose}
    actions={(
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>Yes, roll back</button>
      </>
    )}
  >
    <p>
      This puts the system back to how it was before {monthName(month)} was loaded.
      {alsoRemoves.length > 0 && ` ${alsoRemoves.map(monthName).join(' and ')} ${alsoRemoves.length === 1 ? 'was' : 'were'} loaded after it, so ${alsoRemoves.length === 1 ? 'it goes' : 'they go'} too.`}
    </p>
    {restoresTo?.rows != null && (
      <dl className="mb-dialog-facts">
        <Fact term="The order plan goes back to">
          {monthName(restoresTo.cycle)}: {localeOrDash(restoresTo.rows, '—', 'en-US')} products, {restoresTo.pieces == null ? '—' : Math.round(restoresTo.pieces).toLocaleString('en-US')} pieces
        </Fact>
      </dl>
    )}
    <div className="mb-rollback-scope is-undone">
      <h4>Goes back to before {monthName(month)}</h4>
      <ul>
        <li>{monthName(month)}&apos;s sales, and the forecasts, ABC classes, order plan and dashboard figures made from them</li>
        <li>Everything saved on Reorder Recommendations since then: decisions, quantity changes, staff requests and stock counts reported</li>
        <li>Products added or edited on SKU Management since then</li>
        <li>Notifications since then</li>
      </ul>
    </div>
    <div className="mb-rollback-scope is-kept">
      <h4>Stays as it is</h4>
      <ul>
        <li>User accounts, passwords, profiles and sign-ins</li>
        <li>Invitations, password reset links and two-step sign-in</li>
        <li>What each person is allowed to do</li>
        <li>The Audit Log, which records this rollback too</li>
        <li>The uploaded files and the record of each run</li>
      </ul>
    </div>
    <p className="mb-small">
      Accounts, passwords, two-step sign-in, permissions and invitations stay as they are. They are not part of a month&apos;s data, and the Audit Log, the files and the run records are the history of what was done.
      After putting things back, the system checks every part against the copy saved before {monthName(month)} was loaded. If any part differs, the rollback is cancelled and nothing changes.
    </p>
  </Shell>
);

// Approving records this person against these exact files. The loader checks the
// approval against the file when it loads, so a changed file needs a new one.
export const ApproveFileDialog = ({ fileCheck, onApprove, onClose }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const approve = async () => {
    setSaving(true);
    setError('');
    try {
      await onApprove();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  return (
    <Shell
      title="Approve This File?"
      icon={FileCheck2}
      onClose={onClose}
      closable={!saving}
      actions={(
        <>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={approve}>{saving ? 'Approving' : 'Approve File'}</button>
        </>
      )}
    >
      <p>Approving records your name against these exact files. If a file changes, it needs a new check and a new approval.</p>
      <dl className="mb-dialog-facts">
        <Fact term={fileCheck?.files?.length === 1 ? 'File' : 'Files'}>{(fileCheck?.files || []).join(', ') || 'None'}</Fact>
        {(fileCheck?.slices || []).map((s) => (
          <Fact key={s.table} term={s.table}>
            {s.rows_after == null ? s.status : `${Number(s.rows_before || 0).toLocaleString('en-US')} rows held now, ${Number(s.rows_after).toLocaleString('en-US')} after loading`}
          </Fact>
        ))}
      </dl>
      {error && <p className="ui-note is-warning" role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{error}</span></p>}
    </Shell>
  );
};
