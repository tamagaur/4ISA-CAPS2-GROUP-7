import React, { useEffect, useState } from 'react';
import { Database, Loader2 } from 'lucide-react';
import PageHeader from './ui/PageHeader';
import { LoadingStatus, SkeletonLine } from './Skeleton';
import EmptyState from './ui/EmptyState';
import MonthlyBatchPanel from './MonthlyBatchPanel';
import { peekBatchPage, startBatchPage } from '../api/monthlyBatch';
import { endSentence } from '../utils/batchErrors';
import { isRefreshing } from '../utils/batchPage';
import './DataUpload.css';

// Data Management is Monthly Data Processing (backend/routers/monthly_batch.py): the one way a month's sales get into the system. Until the server
// answers, the page shows the shape of its steps and says what it is waiting for (2026-11-30: GET /batch/status took about 15 s on live, and the
// page was blank meanwhile); if it has no database to process, the page says so.
//
// 2026-12-06: the three reads this page needs (status, checklist, earlier runs) start at the same moment, none after another, and the last visit's
// answers, if this tab kept them (api/monthlyBatch.js, BATCH_KEEP_MS), are drawn on the first frame while the new ones are read. Until the status
// and the checklist have come back, the panel says "Refreshing…" and keeps every button that acts off (MonthlyBatchPanel `refreshing`).
const DataUpload = () => {
  const [kept] = useState(() => peekBatchPage());
  const [batch, setBatch] = useState(kept ? kept.status : undefined);
  const [checklist, setChecklist] = useState({ value: kept?.checklist ?? null, error: null });
  const [runs, setRuns] = useState(kept?.runs ?? null);
  const [pending, setPending] = useState({ status: true, checklist: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const started = startBatchPage();
    started.status.then((status) => {
      if (!current) return;
      setBatch(status);                                   // an error here replaces the kept page: an old status is never left to act on
      setPending((p) => ({ ...p, status: false }));
    });
    started.checklist.then(({ value, error }) => {
      if (!current) return;
      setChecklist({ value: value ?? null, error: error ? error.message : null });
      setPending((p) => ({ ...p, checklist: false }));
    });
    started.runs.then(({ value }) => { if (current && value) setRuns(value); });
    return () => { current = false; };
  }, [attempt]);

  const tryAgain = () => {
    setBatch(undefined);
    setChecklist({ value: null, error: null });
    setPending({ status: true, checklist: true });
    setAttempt((a) => a + 1);
  };

  return (
    <div className="du-page">
      <div className="du-content">
        {/* The mockup's header (2026-11-30): no icon tile, as on the other pages. */}
        <PageHeader
          className="du-header"
          title="Data"
          accent="Management"
          subtitle="Load a month of sales, check it, and update the forecast and the order plan."
        />
        {batch === undefined && (
          <div className="du-loading" aria-busy="true">
            <LoadingStatus>Loading monthly processing…</LoadingStatus>
            <p className="du-loading-note">
              <Loader2 size={15} className="mb-spin" aria-hidden="true" />
              Reading this month&apos;s status from the server: its files, its plan and the orders waiting for a decision.
              The page fills in by itself.
            </p>
            <div className="du-skeleton" aria-hidden="true">
              <SkeletonLine width="11rem" height="1.9rem" />
              <div className="du-skeleton-card is-flow">
                {[0, 1, 2].map((k) => <SkeletonLine key={k} width="9rem" height="1.4rem" />)}
              </div>
              {[0, 1, 2].map((k) => (
                <div className="du-skeleton-card" key={k}>
                  <SkeletonLine width="12rem" height="1.1rem" />
                  <SkeletonLine width="65%" height="0.75rem" />
                  <SkeletonLine width="100%" height="3.75rem" />
                </div>
              ))}
            </div>
          </div>
        )}
        {batch && !batch.error && (
          <MonthlyBatchPanel initialStatus={batch} checklistFeed={checklist.value} checklistError={checklist.error} runsFeed={runs}
            refreshing={isRefreshing(pending)} />
        )}
        {batch?.error && (
          <EmptyState icon={Database} title="Could not read monthly processing" tone="error" role="alert"
            actions={<button type="button" className="btn btn-secondary" onClick={tryAgain}>Try again</button>}>
            {endSentence(batch.error)}{/Nothing was loaded or changed\.$/.test(batch.error.trim()) ? '' : ' Nothing was loaded or changed.'}
          </EmptyState>
        )}
        {batch === null && (
          <EmptyState icon={Database} title="Monthly processing is not available">
            This server is not connected to a database it can process a month on. Ask an admin.
          </EmptyState>
        )}
      </div>
    </div>
  );
};

export default DataUpload;
