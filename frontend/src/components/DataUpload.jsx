import React, { useEffect, useState } from 'react';
import { Database, Loader2 } from 'lucide-react';
import PageHeader from './ui/PageHeader';
import { LoadingStatus, SkeletonLine } from './Skeleton';
import EmptyState from './ui/EmptyState';
import MonthlyBatchPanel from './MonthlyBatchPanel';
import { getBatchAvailable } from '../api/monthlyBatch';
import { endSentence } from '../utils/batchErrors';
import './DataUpload.css';

// Data Management is Monthly Data Processing (backend/routers/monthly_batch.py): the one way a month's sales get into the system. Until the server
// answers, the page shows the shape of its steps and says what it is waiting for (2026-11-30: GET /batch/status took about 15 s on live, and the
// page was blank meanwhile); if it has no database to process, the page says so.
const DataUpload = () => {
  const [batch, setBatch] = useState(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    getBatchAvailable().then((status) => { if (current) setBatch(status); });
    return () => { current = false; };
  }, [attempt]);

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
        {batch && !batch.error && <MonthlyBatchPanel initialStatus={batch} />}
        {batch?.error && (
          <EmptyState icon={Database} title="Could not read monthly processing" tone="error" role="alert"
            actions={<button type="button" className="btn btn-secondary" onClick={() => { setBatch(undefined); setAttempt((a) => a + 1); }}>Try again</button>}>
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
