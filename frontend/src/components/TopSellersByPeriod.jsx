import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarX, Info } from 'lucide-react';
import { getABCClassification } from '../api/abc';
import DateFilter from './DateFilter';
import ProductName from './ProductName';
import EmptyState from './ui/EmptyState';
import LoadError, { describeLoadError } from './ui/LoadError';
import { LoadingStatus, SkeletonTable } from './Skeleton';
import { tierBasisText } from './TierBasisLabel';
import { latestRunFor, shownAbcPeriod } from '../utils/abcMonth';
import { parsePeriod } from '../dataCoverage';
import { periodToParam } from '../periodFilter';
import { isPlaceholderPeriod } from '../dataMode';
import { formatMonth } from '../utils/formatDate';
import { labelForPrincipal } from '../principals';
import './TopSellersByPeriod.css';

// Top sellers at a month's end, on SKU Management (Technical Adviser, F7c).
// It is the ABC page's own ranking, not a second one: GET /abc for the month
// picked, which answers with each principal's latest run at or before it
// (backend/routers/abc.py), in its default view (only what that run ranked,
// highest share first). This card lists that run's Class A and recomputes
// nothing. The heading names the month the answer is for, which can be
// earlier than the month picked. The picker offers months up to the
// principal's latest run, as the ABC page's does.

// Rows shown per principal; the rest are on the ABC page.
const SHOWN = 10;

const TopSellersByPeriod = ({ principal, brandByKey }) => {
  // The month picked here ('YYYY-MM'), or null for the latest ranking.
  const [picked, setPicked] = useState(null);
  // This principal's latest run, from the answer with no month: the picker's ceiling.
  const [latest, setLatest] = useState(null);
  // `loadedFor` is the pick `data` answers (null = the latest).
  const [state, setState] = useState({ status: 'loading', data: null, error: null, loadedFor: undefined });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, status: 'loading', error: null }));
    getABCClassification({ classification_period: picked ?? undefined, principal })
      .then((res) => {
        if (cancelled) return;
        if (picked == null) {
          const label = principal && principal !== 'all' ? labelForPrincipal(principal) : null;
          setLatest(latestRunFor(res.tier_a_periods, label) ?? res.classification_period ?? null);
        }
        setState({ status: 'loaded', data: res, error: null, loadedFor: picked });
      })
      .catch((err) => {
        if (!cancelled) setState({ status: 'error', data: null, error: describeLoadError(err), loadedFor: undefined });
      });
    return () => { cancelled = true; };
  }, [picked, principal, attempt]);

  const { status, data } = state;
  const isCurrent = status === 'loaded' && state.loadedFor === picked;
  const resolved = isCurrent ? data.classification_period ?? null : null;
  // The picker shows the run on screen once its answer is in, else the month picked.
  const shown = parsePeriod(shownAbcPeriod(picked, resolved, isCurrent));
  // Each principal's run in this answer ({ Unilever: '2026-02' }).
  const periods = isCurrent ? data.tier_a_periods || {} : {};
  const heading = (isCurrent && tierBasisText(periods, resolved, true)) || 'Top sellers by month';
  const earlier = isCurrent && picked != null && resolved != null && Object.values(periods).some((p) => p !== picked);
  const sample = isCurrent && Object.values(periods).some((p) => isPlaceholderPeriod(p, data.data_mode?.placeholder));

  const topSellers = isCurrent ? (data.items || []).filter((item) => item.tier === 'A') : [];
  const groups = [...new Set(topSellers.map((item) => item.principal))]
    .map((p) => ({ principal: p, rows: topSellers.filter((item) => item.principal === p) }));
  const hasDelMonte = groups.some((g) => g.principal === 'delmonte');
  const shownText = groups
    .map((g) => `${groups.length > 1 ? `${labelForPrincipal(g.principal)}: ` : ''}${Math.min(SHOWN, g.rows.length)} of ${g.rows.length.toLocaleString()}`)
    .join(' · ');

  return (
    <section className="ui-card is-flush tsp-card" aria-labelledby="tsp-title">
      <div className="ui-card-intro">
        <div className="ui-card-head is-centered tsp-head">
          <span className="icon-tile" aria-hidden="true"><Award size={20} /></span>
          <div className="ui-card-head-text">
            <h3 id="tsp-title" className="section-lede ui-card-label">{heading}</h3>
            <p className="tsp-sub">The ABC page&apos;s top sellers (Class A) for the month you pick.</p>
          </div>
          {shown && (
            <div className="tsp-controls">
              <DateFilter
                singleMonth
                realOnly
                ceiling={parsePeriod(latest)}
                localValue={{ startMonth: shown.month, startYear: shown.year, endMonth: shown.month, endYear: shown.year }}
                onLocalChange={(v) => setPicked(periodToParam(v.endMonth, v.endYear))}
              />
              {picked != null && picked !== latest && (
                <button type="button" className="link-button tsp-latest" onClick={() => setPicked(null)}>
                  Latest month
                </button>
              )}
            </div>
          )}
        </div>
        {earlier && (
          <p className="ui-note is-info">
            <Info size={14} aria-hidden="true" />
            <span>No ranking for {formatMonth(picked)}, so this shows the latest one before it.</span>
          </p>
        )}
        {sample && (
          <p className="ui-note is-warning">
            <Info size={14} aria-hidden="true" />
            <span>Sample data — not SSM&apos;s.</span>
          </p>
        )}
        {hasDelMonte && (
          <p className="ui-note is-info">
            <Info size={14} aria-hidden="true" />
            <span>Del Monte is ranked by product category, not by item code, so its top sellers are categories.</span>
          </p>
        )}
      </div>

      {status === 'loading' && (
        <>
          <LoadingStatus>Loading top sellers…</LoadingStatus>
          <div className="data-table-card ui-card-table">
            <SkeletonTable rows={5} columns={3} />
          </div>
        </>
      )}
      {status === 'error' && (
        <div className="ui-card-foot">
          <LoadError what="the top sellers" message={state.error} onRetry={() => setAttempt((n) => n + 1)} />
        </div>
      )}
      {isCurrent && topSellers.length === 0 && (
        <div className="ui-card-foot">
          <EmptyState compact icon={CalendarX} title={resolved == null
            ? (picked ? `No ABC ranking at or before ${formatMonth(picked)}` : 'No ABC ranking yet')
            : 'No top sellers in this ranking'}
          >
            {resolved == null && picked ? 'Pick a later month.' : null}
          </EmptyState>
        </div>
      )}

      {groups.map((g) => {
        const isDelMonte = g.principal === 'delmonte';
        return (
          <div key={g.principal}>
            {groups.length > 1 && <p className="tsp-group-title">{labelForPrincipal(g.principal)}</p>}
            <div className="data-table-card ui-card-table">
              <table className="data-table tsp-table">
                <caption className="visually-hidden">
                  {`${labelForPrincipal(g.principal)}: ${heading}`}
                </caption>
                <thead>
                  <tr>
                    <th className="table-num col-fit">#</th>
                    <th className="col-text">{isDelMonte ? 'Category' : 'Product'}</th>
                    {!isDelMonte && <th className="col-fit">Brand</th>}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.slice(0, SHOWN).map((item, i) => {
                    const brand = isDelMonte ? null : brandByKey?.get(item.product_key) ?? null;
                    return (
                      <tr key={item.product_key ?? `${item.principal}:${item.sku_id}`}>
                        <td className="cell-rownum table-num">{i + 1}</td>
                        <td className="cell-product">
                          {/* A Del Monte row is a category: its sku_id is the
                              category path, so the name stands alone. */}
                          <ProductName
                            name={item.product_name || (isDelMonte ? item.sku_id : '')}
                            code={isDelMonte ? null : item.sku_id}
                          />
                        </td>
                        {!isDelMonte && <td className={brand ? 'cell-muted' : 'cell-empty'}>{brand || '—'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {groups.length > 0 && (
        <div className="ui-card-foot tsp-foot">
          <span>Showing {shownText} top sellers.</span>
          <Link to="/abc?class=A" className="link-button">See all on ABC Classification</Link>
        </div>
      )}
    </section>
  );
};

export default TopSellersByPeriod;
