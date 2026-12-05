import React, { useEffect, useMemo, useState } from 'react';
import { getPareto } from '../api/analytics';
import { labelForPrincipal } from '../principals';
import { formatMonth } from '../utils/formatDate';
import { formatCompactPesos } from '../utils/formatters';
import { LoadingStatus, SkeletonChart } from './Skeleton';
import ViewBySelect, { VIEW_BY } from './ui/ViewBySelect';
import { AbcCard } from './AbcCards';
import { CardLede } from './ui/cardParts';
import './AbcBreakdowns.css';
import { localeOrDash } from '../utils/formatNumber';
import { UNCATEGORISED_NAME, UNCATEGORISED_TIP, splitUncategorised } from '../utils/categoryNames';

// The card under the ABC stock check, for the analytical-mapping question
// the product table can't answer on its own:
//   ParetoCard    D1 — which brands and product categories drive the
//                 majority of sales (GET /pareto, same measure and 80/95%
//                 cutoffs as the product-level ABC; the cutoffs are
//                 explained in the page's "About these numbers").
//
// As the mockup draws it since 2026-11-30 ("What drives sales: brands", the ABC board added after the 29 Nov
// consultation): a View by drop-down (pieces or pesos), a line on the picked brand, one bordered row per brand
// (name | bar | share) with the top 6 and "Others", and beside them the picked brand's products. Clicking a brand
// picks it and filters the product table below to it (the table filter is the page's, since 6 Nov).

// Emphasis, not a colour per class: the Class A bars keep the plum, the rest
// recede into grey and "Others" into a lighter grey (palette validator,
// 2026-09-26: the lighter grey still clears 2:1 on white).
// A darker plum than Class A's #76295E (2026-11-06), so the top brands never
// read as the stock check's red "Could run out".
// The chart's top N brands / categories; the rest are one "Others" bar.
const TOP_N = 6;
const titleCase = (name) => (name || '').toLowerCase().replace(/(^|[\s/&-])\S/g, (c) => c.toUpperCase());

// The Pareto's period as the Technical Adviser reads periods: one month
// ("Feb 2026") or a range ("Mar 2025 – Feb 2026"), from GET /pareto's own
// window, never the months the toggle asked for (a window is cut at the
// principal's latest data month).
const paretoPeriod = (section, months) =>
  months === 1 || !section?.window_start || section.window_start === section.period
    ? formatMonth(section?.period)
    : `${formatMonth(section.window_start)} – ${formatMonth(section.period)}`;

// The window toggle, per principal (2026-11-06): Unilever opens on 12 months
// and lists it first; Del Monte (and All) keep one month first.
const windowOptionsFor = (principal) => (principal === 'unilever'
  ? [[12, '12 months'], [1, 'Month']]
  : [[1, 'Month'], [12, '12 months']]);
const defaultMonthsFor = (principal) => (principal === 'unilever' ? 12 : 1);

// onSelectBrand(name, { scroll }): the page filters its product table to that brand (scroll: false keeps the page
// where it is, the row's own click; the panel's link scrolls down to the table). Categories and "Others" are not
// clickable. headingInfo: the card's "i" text (the page's own grouping note).
// products / productsPeriod: the page's rows of its ABC run ({ name, sku, brand, revenueShare, piecesShare }, shares
// 0-1) and that run's month, for the panel listing a brand's products. Their shares are over that run's 12 months, so
// they are set beside the bars only when the card shows the same 12 months.
export const ParetoCard = ({ principal, period, onSelectBrand = null, headingInfo = null, products = null, productsPeriod = null }) => {
  const [grain, setGrain] = useState(principal === 'delmonte' ? 'category' : 'brand');
  const [months, setMonths] = useState(() => defaultMonthsFor(principal));
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [sectionIndex, setSectionIndex] = useState(0);
  // View by (the adviser's 0:47:58 and 1:02:28): pieces by default where there are pieces (Unilever), else pesos.
  const [unit, setUnit] = useState(principal === 'delmonte' ? VIEW_BY.PESOS : VIEW_BY.PIECES);
  const [picked, setPicked] = useState(null);

  // Del Monte has no brand at all: land on its categories. A new principal also takes its own default window.
  useEffect(() => {
    if (principal === 'delmonte') setGrain('category');
    setMonths(defaultMonthsFor(principal));
    setUnit(principal === 'delmonte' ? VIEW_BY.PESOS : VIEW_BY.PIECES);
    setPicked(null);
  }, [principal]);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, status: 'loading', error: null }));
    getPareto({ grain, principal, period, months })
      .then((data) => { if (!cancelled) setState({ status: 'loaded', data, error: null }); })
      .catch((err) => { if (!cancelled) setState({ status: 'error', data: null, error: err.message }); });
    return () => { cancelled = true; };
  }, [grain, principal, period, months]);

  const sections = state.data?.principals || [];
  // One clamped index for the panel and its tab (audit FE-9, 2026-12-05): after the sections shrink, the tab row
  // marked none selected while the clamped panel showed the last section.
  const activeSection = Math.min(sectionIndex, Math.max(sections.length - 1, 0));
  const section = sections[activeSection];
  const allRows = useMemo(
    () => (section?.rows || []).map((r) => ({
      ...r, sharePct: r.revenue_share * 100,
      piecesPct: r.pieces_share != null ? r.pieces_share * 100 : null,
    })),
    [section]
  );
  // Categories only are ranked and headlined; sales with no category are said apart, under the bars (2026-12-05).
  // Shares stay shares of all sales.
  const { named: rows, other: uncategorised } = useMemo(
    () => (grain === 'category' ? splitUncategorised(allRows, 'name') : { named: allRows, other: [] }),
    [allRows, grain]
  );
  // Pieces exist for Unilever only (GET /pareto's pieces_share); Del Monte sends pesos.
  const piecesAvailable = rows.some((r) => r.piecesPct != null);
  const inPieces = unit === VIEW_BY.PIECES && piecesAvailable;
  const valueOf = (r) => (inPieces ? r.piecesPct : r.sharePct);
  const word = inPieces ? 'pieces' : 'pesos';
  // The rows in the order of the measure shown; the top TOP_N, then one "Others" row with the rest summed.
  const chartRows = useMemo(() => {
    const ordered = inPieces ? [...rows].sort((a, b) => (b.piecesPct ?? -1) - (a.piecesPct ?? -1)) : rows;
    if (ordered.length <= TOP_N + 1) return ordered;
    const rest = ordered.slice(TOP_N);
    return [
      ...ordered.slice(0, TOP_N),
      {
        name: `Others (${rest.length.toLocaleString()} ${grain === 'brand' ? 'brands' : 'categories'})`,
        isOthers: true,
        othersCount: rest.length,
        revenue: rest.reduce((sum, r) => sum + (r.revenue || 0), 0),
        products: rest.reduce((sum, r) => sum + (r.products || 0), 0),
        sharePct: rest.reduce((sum, r) => sum + r.sharePct, 0),
        piecesPct: rest.reduce((sum, r) => sum + (r.piecesPct || 0), 0),
      },
    ];
  }, [rows, inPieces, grain]);
  const tallest = Math.max(1, ...chartRows.map((r) => valueOf(r) || 0));
  const periodText = section?.period ? paretoPeriod(section, months) : null;
  const grainPlural = grain === 'brand' ? 'brands' : 'categories';
  const productUnit = (n) => (section?.principal === 'delmonte'
    ? (n === 1 ? 'category' : 'categories')
    : (n === 1 ? 'product' : 'products'));
  const clickable = (r) => grain === 'brand' && !r.isOthers && typeof onSelectBrand === 'function';
  const rowTitle = (r) => `${r.isOthers ? `${localeOrDash(r.othersCount)} more ${grainPlural}, each smaller` : titleCase(r.name)}: `
    + `${r.sharePct.toFixed(1)}% of sales (${formatCompactPesos(r.revenue)})`
    + `${r.piecesPct != null ? ` and ${r.piecesPct.toFixed(1)}% of the pieces` : ''} in ${periodText} · `
    + `${(r.products || 0).toLocaleString()} ${productUnit(r.products)}`;

  // The panel: the picked brand's products, from the page's ABC run.
  const panelOn = grain === 'brand' && Array.isArray(products) && section?.principal === 'unilever';
  const firstRow = chartRows.find((r) => !r.isOthers) ?? null;
  const pickedRow = (panelOn && chartRows.find((r) => !r.isOthers && r.name === picked)) || firstRow;
  const pickedName = pickedRow?.name ?? null;
  const sameWindow = months === 12 && productsPeriod != null && section?.period === productsPeriod;
  const shareKey = inPieces ? 'piecesShare' : 'revenueShare';
  const brandProducts = useMemo(() => {
    if (!panelOn || !pickedName || !Array.isArray(products)) return [];
    const want = pickedName.trim().toLowerCase();
    return products
      .filter((p) => (p.brand || '').trim().toLowerCase() === want && p[shareKey] != null)
      .sort((a, b) => b[shareKey] - a[shareKey]);
  }, [panelOn, products, pickedName, shareKey]);
  const brandTotal = brandProducts.reduce((t, p) => t + p[shareKey], 0);
  const panelTop = brandProducts.slice(0, 5);
  const panelRest = brandProducts.slice(5);
  const restSum = panelRest.reduce((t, p) => t + p[shareKey], 0);
  const ofBrand = (v) => (brandTotal > 0 ? Math.round((v / brandTotal) * 100) : null);
  const panelMax = Math.max(...panelTop.map((p) => ofBrand(p[shareKey]) || 0), ofBrand(restSum) || 0, 1);
  const pick = (r) => {
    setPicked(r.name);
    onSelectBrand?.(r.name, { scroll: false });
  };
  const topProduct = sameWindow && panelTop[0] ? panelTop[0] : null;

  const controls = (
    <>
      <ViewBySelect
        value={inPieces ? VIEW_BY.PIECES : VIEW_BY.PESOS}
        onChange={setUnit}
        piecesUnavailable={!piecesAvailable && rows.length > 0 ? 'Del Monte sends pesos only' : null}
      />
      <div className="abcb-toggle" role="group" aria-label="Group by">
        {['brand', 'category'].map((g) => (
          <button key={g} type="button" className={grain === g ? 'active' : ''} onClick={() => setGrain(g)} aria-pressed={grain === g}>
            {g === 'brand' ? 'Brands' : 'Categories'}
          </button>
        ))}
      </div>
      <div className="abcb-toggle" role="group" aria-label="Window">
        {windowOptionsFor(principal).map(([m, label]) => (
          <button key={m} type="button" className={months === m ? 'active' : ''} onClick={() => setMonths(m)} aria-pressed={months === m}>
            {label}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <AbcCard
      title={`What drives sales: ${grainPlural}`}
      info={headingInfo}
      infoLabel="How brands and categories are grouped"
      className="abcb-brands"
      controls={controls}
    >
      {sections.length > 1 && (
        <div className="abcb-tabs" role="tablist" aria-label="Principal">
          {sections.map((sec, i) => (
            <button key={sec.principal} type="button" role="tab" aria-selected={i === activeSection} className={i === activeSection ? 'active' : ''} onClick={() => setSectionIndex(i)}>
              {labelForPrincipal(sec.principal)}
            </button>
          ))}
        </div>
      )}
      {state.status === 'loading' && !state.data && (
        <>
          <LoadingStatus>Loading the {grainPlural}…</LoadingStatus>
          <SkeletonChart variant="bars" height={200} />
        </>
      )}
      {state.status === 'error' && <p className="abcb-note" role="alert">Could not load the {grainPlural}: {state.error}</p>}
      {section?.blocked_reason && <p className="abcb-note">{section.blocked_reason}</p>}

      {rows.length > 0 && pickedRow && valueOf(pickedRow) != null && (
        <CardLede num={titleCase(pickedName)}>
          sells {valueOf(pickedRow).toFixed(1)}% of all {word}
          {topProduct && brandTotal > 0 && (
            <> · its top product, <strong>{topProduct.name || topProduct.sku}</strong>, makes <strong>{ofBrand(topProduct[shareKey])}%</strong> of the brand&apos;s {word}</>
          )}
        </CardLede>
      )}
      {rows.length > 0 && (
        <div className={`abcb-split${panelOn ? '' : ' is-single'}`}>
          <div className="abcb-split-main">
            <span className="abcb-axis">Share of all {inPieces ? 'pieces sold' : 'sales in pesos'}, {periodText}</span>
            <div className="abcb-brand-rows" role="list">
              {chartRows.map((r) => {
                const value = valueOf(r);
                const on = panelOn && r.name === pickedName;
                const body = (
                  <>
                    <span className="abcb-brand-name" title={titleCase(r.name)}>{r.isOthers ? r.name : titleCase(r.name)}</span>
                    <span className="abcb-brand-track">
                      <span className={`abcb-brand-bar chart-grow-x${r.isOthers ? ' is-others' : ''}`} style={{ width: `${((value || 0) / tallest) * 100}%` }} />
                    </span>
                    <b className="abcb-brand-share">{value == null ? '—' : `${value.toFixed(1)}%`}</b>
                  </>
                );
                return (
                  <div key={r.name} role="listitem">
                    {clickable(r) ? (
                      <button
                        type="button"
                        className={`abcb-brand-row${on ? ' is-on' : ''}`}
                        onClick={() => pick(r)}
                        aria-pressed={panelOn ? on : undefined}
                        title={rowTitle(r)}
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={`abcb-brand-row is-static${r.isOthers ? ' is-others' : ''}`} title={rowTitle(r)}>{body}</div>
                    )}
                  </div>
                );
              })}
            </div>
            {uncategorised.map((r) => (
              <p key={r.name} className="abcb-note abcb-uncat" title={UNCATEGORISED_TIP}>
                {section?.principal === 'unilever'
                  ? `${UNCATEGORISED_NAME} (${(r.products || 0).toLocaleString()} ${r.products === 1 ? 'product' : 'products'} sold)`
                  : UNCATEGORISED_NAME}
                {`: ${(valueOf(r) ?? 0).toFixed(1)}% of all ${word}, not ranked.`}
              </p>
            ))}
            {grain === 'brand' && typeof onSelectBrand === 'function' && (
              <span className="abcb-hint">Click a brand to see its products and filter the product table to it.</span>
            )}
          </div>
          {panelOn && pickedName && (
            <div className="abcb-panel" aria-live="polite">
              <span className="abcb-panel-title">{titleCase(pickedName)} · products, share of {word}</span>
              {!sameWindow ? (
                <p className="abcb-note">
                  Product shares are over the ABC ranking&apos;s 12 months to {formatMonth(productsPeriod)}. Pick
                  &ldquo;12 months&rdquo; above to set them beside the bars.
                </p>
              ) : brandProducts.length === 0 ? (
                <p className="abcb-note">No product of this brand was ranked in that run.</p>
              ) : (
                <div className="abcb-panel-table">
                  <span className="abcb-panel-th">Product</span>
                  <span className="abcb-panel-th is-num">Of brand</span>
                  <span className="abcb-panel-th is-num">Of all</span>
                  {panelTop.map((p) => (
                    <React.Fragment key={p.sku}>
                      <span className="abcb-panel-name">
                        <span title={p.name}>{p.name || p.sku}</span>
                        <i style={{ width: `${((ofBrand(p[shareKey]) || 0) / panelMax) * 100}%` }} />
                      </span>
                      <b className="is-num">{ofBrand(p[shareKey]) != null ? `${ofBrand(p[shareKey])}%` : '—'}</b>
                      <span className="is-num">{(p[shareKey] * 100).toFixed(1)}%</span>
                    </React.Fragment>
                  ))}
                  {panelRest.length > 0 && (
                    <>
                      <span className="abcb-panel-name is-muted">
                        <span>Others ({panelRest.length.toLocaleString()} {panelRest.length === 1 ? 'product' : 'products'})</span>
                        <i style={{ width: `${((ofBrand(restSum) || 0) / panelMax) * 100}%` }} />
                      </span>
                      <b className="is-num">{ofBrand(restSum) != null ? `${ofBrand(restSum)}%` : '—'}</b>
                      <span className="is-num">{(restSum * 100).toFixed(1)}%</span>
                    </>
                  )}
                </div>
              )}
              <span className="abcb-note">The table below the chart shows the same products, filtered to the brand.</span>
              {typeof onSelectBrand === 'function' && (
                <button type="button" className="link-button abcb-panel-link" onClick={() => onSelectBrand(pickedName)}>
                  Go to the {titleCase(pickedName)} products in the table ↓
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </AbcCard>
  );
};
