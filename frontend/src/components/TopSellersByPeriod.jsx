import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarX, Info } from 'lucide-react';
import { getABCClassification } from '../api/abc';
import DateFilter from './DateFilter';
import ProductName from './ProductName';
import EmptyState from './ui/EmptyState';
import { ClassBadge } from './ui/StatusBadge';
import ViewBySelect, { VIEW_BY } from './ui/ViewBySelect';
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

// View by (2026-11-30, the adviser's 1:00:49, "top sellers by quantity"; SKUManagement-v2): Quantity ranks the run's
// products by the pieces they sold over its 12 months (GET /abc pieces_sold, Unilever only); Pesos is the Class A list
// as before. Either way the class shown is the pesos class (D6) and both columns are served figures.
const piecesText = (v) => (v == null ? '—' : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${Math.round(v / 1000)}k` : Math.round(v).toLocaleString());
const shareText = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(1)}%`);

const TopSellersByPeriod = ({ principal }) => {
  // The month picked here ('YYYY-MM'), or null for the latest ranking.
  const [picked, setPicked] = useState(null);
  // This principal's latest run, from the answer with no month: the picker's ceiling.
  const [latest, setLatest] = useState(null);
  // `loadedFor` is the pick `data` answers (null = the latest).
  const [state, setState] = useState({ status: 'loading', data: null, error: null, loadedFor: undefined });
  const [attempt, setAttempt] = useState(0);
  const [unit, setUnit] = useState(VIEW_BY.PIECES);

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
  const items = isCurrent ? data.items || [] : [];
  // Quantity: every product the run ranked, by its pieces; a principal without pieces (Del Monte) keeps its Class A list.
  const byPieces = (p) => items
    .filter((item) => item.principal === p && item.pieces_sold != null)
    .sort((a, b) => b.pieces_sold - a.pieces_sold);
  const groups = [...new Set(topSellers.map((item) => item.principal))]
    .map((p) => {
      const pieces = unit === VIEW_BY.PIECES ? byPieces(p) : [];
      return pieces.length > 0
        ? { principal: p, rows: pieces, byQuantity: true }
        : { principal: p, rows: topSellers.filter((item) => item.principal === p), byQuantity: false };
    });
  const anyPieces = items.some((item) => item.pieces_sold != null);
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
            <p className="tsp-sub">
              {unit === VIEW_BY.PIECES && anyPieces
                ? 'The products that sold the most pieces over the ranking’s 12 months, with their class by pesos.'
                : 'The ABC page’s top sellers (Class A) for the month you pick.'}
            </p>
          </div>
          {shown && (
            <div className="tsp-controls">
              <ViewBySelect value={unit} onChange={setUnit} piecesUnavailable={isCurrent && !anyPieces ? 'pesos only' : null} />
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
            {/* The mockup's ranked list (2026-11-28): rank, name and the
                share of sales GET /abc serves for it (revenue_share). */}
            <div className={`tsp-list-head${isDelMonte ? ' is-pesos-only' : ''}`} aria-hidden="true">
              <span>{isDelMonte ? 'Category' : 'Product'}</span>
              {!isDelMonte && <span className="tsp-col-num">Pieces</span>}
              <span className="tsp-col-num">Pesos</span>
            </div>
            <ol className={`tsp-list${isDelMonte ? '' : ' has-pieces'}`} aria-label={`${labelForPrincipal(g.principal)}: ${g.byQuantity ? 'top sellers by pieces sold' : heading}`}>
              {g.rows.slice(0, SHOWN).map((item, i) => (
                <li key={item.product_key ?? `${item.principal}:${item.sku_id}`} className="tsp-item">
                  <b className="tsp-rank">{i + 1}</b>
                  {/* A Del Monte row is a category: its sku_id is the
                      category path, so the name stands alone. */}
                  <ProductName
                    name={item.product_name || (isDelMonte ? item.sku_id : '')}
                    code={isDelMonte ? null : item.sku_id}
                    className="tsp-name"
                  />
                  {!isDelMonte && (
                    <span className="tsp-share tsp-pieces" title={item.pieces_share != null ? `${shareText(item.pieces_share)} of the pieces sold in this ranking's 12 months` : undefined}>
                      <b>{piecesText(item.pieces_sold)}</b>
                      {g.byQuantity && item.tier && <ClassBadge tier={item.tier} title={`Class ${item.tier} by pesos`} />}
                    </span>
                  )}
                  <span className="tsp-share" title="Its share of the principal's sales in pesos in this ranking">
                    {shareText(item.revenue_share)}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        );
      })}

      {groups.length > 0 && (
        <div className="ui-card-foot tsp-foot">
          <span>Showing {shownText} {groups.some((g) => g.byQuantity) ? 'products, by pieces sold' : 'top sellers'}.</span>
          <Link to="/abc?class=A" className="link-button">See all on ABC Classification</Link>
        </div>
      )}
    </section>
  );
};

export default TopSellersByPeriod;
