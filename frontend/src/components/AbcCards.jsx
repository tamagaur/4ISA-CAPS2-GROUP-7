// The ABC Classification page's cards as the mockup draws them (2026-11-30, the two ABC boards: "5 · ABC
// Classification" and "· added after 29 Nov"). The title sits inside each card with its small "i"; the figures are
// GET /abc's (shares, statuses, pesos_sold), worked out here only as the counts and sums each card states.
import React, { useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import InfoTip from './InfoTip';
import { CardLede, HowMeasured } from './ui/cardParts';
import { formatCompactPesos } from '../utils/formatters';
import './AbcCards.css';
import { localeOrDash } from '../utils/formatNumber';

const pct = (n, of) => (of > 0 ? Math.round((n / of) * 100) : 0);

// A card title with the mockup's small circled "i" after it (the explanation opens from it).
export const CardTitle = ({ children, info = null, infoLabel = 'About this card', id }) => (
  <h3 className="abc-card-title" id={id}>
    {children}
    {info && (
      <InfoTip
        label={infoLabel}
        trigger={<><i className="dash-info-i" aria-hidden="true">i</i><span className="visually-hidden">{infoLabel}</span></>}
        triggerClassName="dash-info-btn"
      >
        {info}
      </InfoTip>
    )}
  </h3>
);

// The mockup's card: title (and "i") on the left, the card's own controls on the right.
export const AbcCard = ({ title, info = null, infoLabel, controls = null, className = '', children, cardRef, ...rest }) => (
  <article className={`ui-card abc-card ${className}`.trim()} ref={cardRef} {...rest}>
    <div className="abc-card-head">
      <CardTitle info={info} infoLabel={infoLabel}>{title}</CardTitle>
      {controls && <div className="abc-card-controls">{controls}</div>}
    </div>
    {children}
  </article>
);

// ── Do the top sellers have enough stock? (board 1: one stacked bar per class) ──────────────────────────────
// As the first ABC board draws it (2026-11-30, Kelvin: "make the stock card the same as the mockup"): the lede in its words,
// one 30px bar per class under its name, the legend in the rules' words, the count and plan under "How this is measured".
// bars: the page's stock-check groups for Class A ({ key, label, tone, count, statuses, hover }); others: the middle
// and low sellers ({ cat, total }), which have no safety stock or target stock in the plan, so their bars say "not
// checked" rather than split anything. Class A keeps a fourth, grey part, "Can't check yet" (no target stock, or not in
// the count): leaving it out would make the three coloured parts look like all of Class A.
// Without lp.view the groups are what the count alone says (out of stock / has stock / not counted).
const COVER_WORDS = { CRITICAL: 'Below safety stock', LOW: 'Below target', 'IN STOCK': 'At or above target', CANT_CHECK: 'Can’t check yet' };

export const AbcStockCard = ({
  bars = [], others = [], lpHidden = false, onSegment, onClass, info = null, planText = '', countText = '',
  delMonteNote = null,
}) => {
  const total = bars.reduce((t, b) => t + b.count, 0);
  const byKey = Object.fromEntries(bars.map((b) => [b.key, b]));
  const out = byKey.CRITICAL?.count ?? 0;
  const low = byKey.LOW?.count ?? 0;
  const SWATCH = { critical: 'is-critical', warning: 'is-warning', success: 'is-success', neutral: 'is-neutral' };
  const word = (b) => (lpHidden ? b.label : COVER_WORDS[b.key] || b.label);
  return (
    <AbcCard title="Do the top sellers have enough stock?" info={info} infoLabel="About the stock check" className="abc-stock-card">
      {total > 0 && (
        lpHidden ? (
          <CardLede num={`${pct(out, total)}%`}>of Class A has <strong>nothing on hand</strong> in the latest count</CardLede>
        ) : (
          <CardLede num={`${pct(out, total)}%`}>
            of Class A is below safety stock · <strong>{pct(low, total)}%</strong> more below target
          </CardLede>
        )
      )}
      <div className="abc-cover-rows">
        {total > 0 && (
          <div className="abc-cover-row">
            <span className="abc-cover-label">Class A<small>{localeOrDash(total)} products</small></span>
            <div className="abc-cover-bar" role="group" aria-label="Class A by stock status">
              {bars.filter((b) => b.count > 0).map((b) => (
                <button
                  key={b.key}
                  type="button"
                  className={`abc-cover-seg ${SWATCH[b.tone] || 'is-neutral'}`}
                  style={{ flex: `${b.count} 1 0` }}
                  onClick={() => onSegment?.(b)}
                  title={`${word(b)} (${b.label}): ${localeOrDash(b.count)} of ${localeOrDash(total)} Class A products${b.hover ? ` · ${b.hover}` : ''}. Click to show them in the table below.`}
                  aria-label={`${word(b)}: ${localeOrDash(b.count)} products, ${pct(b.count, total)}%. Show them in the table below.`}
                >
                  {pct(b.count, total) >= 7 ? `${pct(b.count, total)}%` : ''}
                </button>
              ))}
            </div>
          </div>
        )}
        {others.map((o) => (
          <div key={o.cat} className="abc-cover-row">
            <span className="abc-cover-label">Class {o.cat}<small>{localeOrDash(o.total)} products</small></span>
            <button
              type="button"
              className="abc-cover-bar is-unchecked"
              onClick={() => onClass?.(o.cat)}
              title={`${localeOrDash(o.total)} products. Only top sellers get a safety stock and target stock in the plan. Click to show them in the table below.`}
              aria-label={`Class ${o.cat}: ${localeOrDash(o.total)} products, not checked. Show them in the table below.`}
            >
              Not checked: only top sellers get a target stock
            </button>
          </div>
        ))}
        {delMonteNote}
      </div>
      {/* The bar's parts as rows (2026-12-05, Audrey: the card was half empty beside the curve): each status with its
          products, its share of Class A and its share of sales, and under "Can't check yet" the reasons with their
          counts. It is also the bar's legend. A status name with products opens them in the table below. */}
      {total > 0 && (
        <table className="abc-cover-table">
          <thead>
            <tr>
              <th scope="col">Class A stock status</th>
              <th scope="col">Products</th>
              <th scope="col">Of Class A</th>
              <th scope="col">Of sales</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <React.Fragment key={b.key}>
                <tr>
                  <th scope="row">
                    <i className={`abc-cover-sw ${SWATCH[b.tone] || 'is-neutral'}`} aria-hidden="true" />
                    {b.count > 0 ? (
                      <button
                        type="button"
                        className="abc-cover-pick"
                        onClick={() => onSegment?.(b)}
                        title={`${b.hover ? `${b.hover} ` : ''}Click to show them in the table below.`}
                      >
                        {word(b)}
                      </button>
                    ) : word(b)}
                  </th>
                  <td>{localeOrDash(b.count)}</td>
                  <td>{pct(b.count, total)}%</td>
                  <td>{b.shareText ?? '—'}</td>
                </tr>
                {(b.reasons || []).map((r) => (
                  <tr key={r.phrase} className="is-reason">
                    <th scope="row">{r.phrase}</th>
                    <td>{localeOrDash(r.count)}</td>
                    <td colSpan={2} />
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
      <HowMeasured>
        <p>
          Each product&apos;s latest stock count{countText ? ` (${countText.replace(/^Stock counted /, 'counted ')})` : ''} against its
          safety stock and target stock{planText ? ` from the ${planText}` : ''}, as a share of the class&apos;s products. Click a part of
          a bar, or a status name, to see those products in the table below.
        </p>
        <p>
          Of sales: those products&apos; share of sales in this ranking. A product not ranked in it this time adds nothing.
        </p>
        <p>
          Can&apos;t check yet: Class A products with no target stock in the plan, or missing from the latest count (the order plan
          reads a missing product as 0 on hand). Middle and low sellers get no safety stock or target stock, so they are not
          checked.
        </p>
      </HowMeasured>
    </AbcCard>
  );
};

// ── Top 10 products by sales (board 1) ─────────────────────────────────────────────────────────────────────
// rows: this run's ranked rows of one principal ({ id, product, sku, revPct (0-100), pesosSold }).
export const AbcTopTenCard = ({ rows = [], noun = 'products', windowText = '', pesosBasis = null, info = null }) => {
  const [asc, setAsc] = useState(false);
  const [hover, setHover] = useState(null);
  const ranked = [...rows].filter((r) => typeof r.revPct === 'number').sort((a, b) => b.revPct - a.revPct);
  if (ranked.length === 0) return null;
  const top = ranked.slice(0, 10);
  const rest = ranked.slice(10);
  const withPesos = top.every((r) => r.pesosSold != null);
  const sum = (list, key) => list.reduce((t, r) => t + (r[key] || 0), 0);
  const topShare = sum(top, 'revPct');
  const restShare = sum(rest, 'revPct');
  const topPesos = withPesos ? sum(top, 'pesosSold') : null;
  const allPesos = withPesos ? sum(ranked, 'pesosSold') : null;
  const restPesos = withPesos ? sum(rest, 'pesosSold') : null;
  const darker = new Set(top.slice(0, 3).map((r) => r.id));
  const max = top[0].revPct || 1;
  const shown = asc ? [...top].reverse() : top;
  const SortIcon = asc ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <AbcCard
      title={`Top 10 ${noun} by sales`}
      info={info}
      infoLabel="About the top 10"
      className="abc-top10"
      controls={(
        <button type="button" className="abc-pill" onClick={() => setAsc((v) => !v)} aria-label={`Sort: ${asc ? 'smallest' : 'largest'} first`}>
          <SortIcon size={14} aria-hidden="true" />{asc ? 'Smallest first' : 'Largest first'}
        </button>
      )}
    >
      <CardLede num={`${Math.round(topShare)}%`}>
        of sales come from these {top.length} {noun}
        {withPesos && <> · <strong>{formatCompactPesos(topPesos)}</strong> of {formatCompactPesos(allPesos)}</>}
      </CardLede>
      <div className="abc-top10-rows" role="list" onMouseLeave={() => setHover(null)}>
        {shown.map((r) => (
          <div
            key={r.id}
            role="listitem"
            className={`abc-top10-row${hover === r.id ? ' is-hover' : ''}`}
            onMouseEnter={() => setHover(r.id)}
            title={`${r.product || r.sku}: ${r.revPct.toFixed(1)}% of sales${withPesos ? ` (${formatCompactPesos(r.pesosSold)})` : ''}`}
          >
            <span className="abc-top10-name">{r.product || r.sku}</span>
            <span className="abc-top10-track">
              <span className={`abc-top10-bar chart-grow-x${darker.has(r.id) ? ' is-dark' : ''}`} style={{ width: `${(r.revPct / max) * 100}%` }} />
            </span>
            <span className="abc-top10-value">
              <b>{withPesos ? formatCompactPesos(r.pesosSold) : `${r.revPct.toFixed(1)}%`}</b>
              {withPesos && <em>{r.revPct.toFixed(1)}%</em>}
            </span>
          </div>
        ))}
        {rest.length > 0 && (
          <div className="abc-top10-row is-others">
            <span className="abc-top10-name">Others ({rest.length.toLocaleString()} {noun})</span>
            <span className="abc-top10-note">too large to draw at this scale: {(restShare / max).toFixed(1)} times the top bar</span>
            <span className="abc-top10-value">
              <b>{withPesos ? formatCompactPesos(restPesos) : `${restShare.toFixed(1)}%`}</b>
              {withPesos && <em>{Math.round(restShare)}%</em>}
            </span>
          </div>
        )}
      </div>
      <HowMeasured>
        <p>
          Pesos sold over {windowText || 'the months ranked'}{pesosBasis ? `, at ${pesosBasis}` : ''}; the shares are the ranking&apos;s own.
          The three largest are drawn darker. Others is listed, not drawn, so the top 10 stay readable.
        </p>
      </HowMeasured>
    </AbcCard>
  );
};
