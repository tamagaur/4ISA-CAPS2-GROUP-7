// The dashboard's KPI area leads with the action and stock-risk cards:
// reorder recommendations, below safety stock, and stock cover. The annual sales /
// allocation and inventory-value cards follow as context.
//
// Presentation only. Every figure is one GET /dashboard already serves and
// Dashboard.jsx already reads; the arithmetic on them (a pace, a split, a
// ratio) is utils/kpiMath.js. Secondary detail lives in pop-ups (2026-10-18,
// "less crowded at 100%"): a worked-out number is itself the trigger
// (HoverValue: dotted underline, hover or tap) for its formula with the live
// values; a base figure opens its detail (NumLink: underlined on hover); each
// card's own explanation opens from its title. A figure the backend does not
// send yet is "—" with the reason, never a made-up number: comparisons without
// matching months, the reasons Class A products can't be checked, and the value
// of pending orders (no cost data from SSM).
import React from 'react';
import { COULD_RUN_OUT } from '../labels';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Check, Clock, Package, ShoppingCart, TrendingUp } from 'lucide-react';
import './ui/cardParts.css';
import InfoTip from './InfoTip';
import BasisTag from './BasisTag';
import { formatCompactPesos } from '../utils/formatters';
import { formatMonth } from '../utils/formatDate';
import {
  allocationPace, classAChecks, coverScale, coverSplit, coverVerdict, excessAbovePolicy, formatCompactCount, formatPercent,
  policyRatio, shareOf,
} from '../utils/kpiMath';
import './HeroKpis.css';

const monthName = (period) => (period ? formatMonth(period).split(' ')[0] : null);
const signed = (pct) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`;
const fmtWeeks = (w) => `${Number(w).toFixed(1).replace(/\.0$/, '')} wks`;
const fp = formatCompactPesos;
const n = (v) => Number(v).toLocaleString();

// The month a year before the latest one ("vs Feb 2025") is not sent by GET
// /dashboard yet; the line stays hidden until it is (Thea, 2026-10-18).
const SHOW_LATEST_YEAR_AGO = false;

// The pending orders' value needs SSM's cost data; "est. —" stays hidden
// until it exists (Thea, 2026-10-18).
const SHOW_ORDER_VALUE = false;

// A rounded pill: icon + text, coloured by tone.
const Pill = ({ text, tone = 'neutral', icon: Icon = null }) => {
  if (!text) return null;
  return (
    <span className={`hero-pill is-${tone}`}>
      {Icon && <Icon size={12} aria-hidden="true" />}
      <span>{text}</span>
    </span>
  );
};

// A worked-out figure that opens its own explanation (InfoTip's `trigger`):
// on hover with a mouse, on tap on a touch screen, on Enter/Space from the
// keyboard. `what` says what the figure is, `sums` give the sum with the
// values on screen, `notes` anything else that used to sit on the card.
// `block` makes the trigger a whole row (a bar); `subtle` drops the dotted
// underline for a small inline count (the pop-up still opens), keeping the
// underline for the main numbers.
const HoverValue = ({ label, what = null, sums = [], notes = [], block = false, plain = false, subtle = false, children }) => (
  <InfoTip
    label={label}
    className={block ? 'hero-hover-wrap is-block' : 'hero-hover-wrap'}
    trigger={children}
    triggerClassName={`hero-hover${block ? ' is-block' : ''}${plain ? ' is-plain' : ''}${subtle ? ' is-subtle' : ''}`}
  >
    {what && <span className="hero-tip-line">{what}</span>}
    {sums.filter(Boolean).map((s) => <span key={s} className="hero-tip-line hero-tip-sum">{s}</span>)}
    {notes.filter(Boolean).map((s) => <span key={s} className="hero-tip-line">{s}</span>)}
  </InfoTip>
);

// A base figure that opens its detail: a route (`to`), or an action on this
// page (`onClick`: scroll to a chart, open a list). Without either it is
// plain text (no access, or nothing to open).
const NumLink = ({ to = null, onClick = null, title, children }) => {
  if (to) return <Link to={to} className="hero-num-link" title={title}>{children}</Link>;
  if (onClick) return <button type="button" className="hero-num-link" onClick={onClick} title={title}>{children}</button>;
  return <>{children}</>;
};

// A small header over each part of a card.
const SectionHead = ({ children }) => <p className="hero-section-head">{children}</p>;

// A card's "?" text: short paragraphs, the definition first. Elements, not
// a component, so InfoTip can measure the text and open a long one in its
// dialog (2026-10-19).
const tipLines = (lines) => lines.filter(Boolean).map((line) => <span key={line} className="hero-tip-line">{line}</span>);

// The card header keeps only the title and supporting controls; the metric's
// value and status carry the visual emphasis. `action` cards get a tinted
// surface, and the footer sits at the card's bottom.
// The icon chip in each card's corner (2026-11-25 redesign), picked from the
// card's own title so every summary card gets one without a new prop.
const cardIcon = (title) => {
  const t = String(title || '').toLowerCase();
  if (t.includes('below safety')) return { Icon: AlertTriangle, tone: 'danger' };
  if (t.includes('reorder')) return { Icon: ShoppingCart, tone: 'plan' };
  if (t.includes('stock cover')) return { Icon: Clock, tone: null };
  if (t.includes('inventory')) return { Icon: Package, tone: null };
  if (t.includes('sales')) return { Icon: TrendingUp, tone: null };
  return null;
};

export const KpiCard = ({
  tone, title, tooltip = null, basis = null, action = false, className = '', children, footer = null,
}) => {
  const lines = [...(tooltip || []), basis?.detail ? `Period: ${basis.detail}` : null].filter(Boolean);
  const icon = cardIcon(title);
  return (
    <section className={`hero-card is-${tone}${action ? ' is-action' : ''} ${className}`} aria-label={title}>
      <header className="hero-card-head">
        <span className="hero-card-name">
          <h3 className="hero-card-title">
            {lines.length > 0 ? (
              <InfoTip label={`About ${title}`} trigger={title} triggerClassName="dash-tip-title" className="dash-tip-wrap">
                {tipLines(lines)}
              </InfoTip>
            ) : title}
          </h3>
        </span>
        <span className="hero-card-side">
          {basis && <BasisTag label={basis.label} follows={basis.follows} />}
          {icon && (
            <span className={`hero-card-icon${icon.tone ? ` is-${icon.tone}` : ''}`} aria-hidden="true">
              <icon.Icon size={15} strokeWidth={2.2} />
            </span>
          )}
        </span>
      </header>
      <div className="hero-card-body">{children}</div>
      {footer && <div className="hero-card-foot">{footer}</div>}
    </section>
  );
};

const CalendarYearAllocationCard = ({
  yearView, basis = null, tooltip = null, allocSynthetic = null, pct: chosenPct = null, onPctChange = null,
  onOpenYearly = null,
}) => {
  const levels = yearView.levels || [];
  const pct = chosenPct ?? yearView.defaultPct ?? levels[0]?.pct ?? null;
  const level = levels.find((item) => item.pct === pct) || levels[0] || null;
  const fullYearTarget = level?.annual ?? null;
  const monthlyTarget = level?.monthly ?? null;
  const tooltipLines = Array.isArray(tooltip) ? tooltip : tooltip ? [tooltip] : [];
  const comparisonText = yearView.yoy
    ? `${signed(yearView.yoy.pct)} vs ${yearView.yoy.label}`
    : null;
  const levelButtons = levels.length > 0 ? (
    <div className="hero-alloc-levels" role="group" aria-label="Allocation level">
      {levels.map((item) => (
        <button
          key={item.pct}
          type="button"
          className={`hero-level${item.pct === pct ? ' is-active' : ''}`}
          aria-pressed={item.pct === pct}
          onClick={() => onPctChange?.(item.pct)}
        >
          {item.pct}%
        </button>
      ))}
    </div>
  ) : null;

  return (
    <KpiCard
      tone="blue"
      title={`Calendar year ${yearView.year} sales and allocation`}
      tooltip={[
        ...tooltipLines,
        `Calendar year ${yearView.year} sales are compared with the prior year. This year's allocation uses `
          + `${yearView.basisYear} sales × the selected SSM level. This visual does not change order quantities.`,
      ]}
      basis={basis}
      className="hero-card-wide"
    >
      <div className="hero-annual-lead">
        <div className="hero-annual-figure">
          <p className="hero-label">Calendar year {yearView.year} sales</p>
          <p className="hero-value hero-value-xl">{yearView.sales == null ? '—' : fp(yearView.sales)}</p>
          {yearView.months > 0 && (
            <p className="hero-kpi-asof">{yearView.months} of 12 months on record</p>
          )}
        </div>
        <div className="hero-annual-figure">
          <p className="hero-label">
            Calendar year {yearView.allocationYear} allocation · based on {yearView.basisYear} sales
          </p>
          {level ? (
            <>
              <p className="hero-value hero-value-xl">
                <HoverValue
                  label="How this year's allocation is worked out"
                  what={fullYearTarget != null
                    ? `Calendar year ${yearView.basisYear} sales × the ${level.pct}% SSM target.`
                    : `Average monthly sales in calendar year ${yearView.basisYear} × the ${level.pct}% SSM target.`}
                  sums={[fullYearTarget != null
                    ? `${fp(yearView.basisSales)} × ${level.pct}% = ${fp(fullYearTarget)}`
                    : `${fp(yearView.basisSales)} ÷ ${yearView.basisMonths} months × ${level.pct}% = ${fp(monthlyTarget)} a month`]}
                >
                  {fullYearTarget != null
                    ? fp(fullYearTarget)
                    : <>{fp(monthlyTarget)}<span className="hero-value-per">/month</span></>}
                </HoverValue>
              </p>
              {fullYearTarget == null && (
                <p className="hero-kpi-asof">
                  Based on {yearView.basisMonths} of 12 months; no annual total is projected.
                </p>
              )}
            </>
          ) : (
            <p className="hero-note">{yearView.blockedReason || 'The allocation target is unavailable for this year.'}</p>
          )}
          {yearView.basisSales != null && (
            <p className="hero-kpi-asof">
              Previous calendar year {yearView.basisYear} sales: <strong>{fp(yearView.basisSales)}</strong>
              {' '}({yearView.basisMonths} of 12 months on record)
            </p>
          )}
          {levelButtons && (
            <div className="hero-alloc-levels-box">
              <p className="hero-label">Target level</p>
              {levelButtons}
            </div>
          )}
        </div>
        <div className="hero-pills">
          {comparisonText ? (
            <Pill
              text={comparisonText}
              tone={yearView.yoy.pct >= 0 ? 'positive' : 'negative'}
              icon={yearView.yoy.pct >= 0 ? ArrowUpRight : ArrowDownRight}
            />
          ) : (
            <span className="hero-note">{yearView.comparisonNote || `No like-for-like comparison with ${yearView.year - 1} is available.`}</span>
          )}
        </div>
      </div>
      {allocSynthetic && <p className="hero-note hero-synthetic">{allocSynthetic}</p>}
      <details className="dash-more">
        <summary>Details</summary>
        <p className="hero-kpi-asof">
          Sales are compared with the previous calendar year. The allocation shown is for {yearView.allocationYear} and is based on
          {' '}{yearView.basisYear} sales. The current order plan is unchanged.
          {onOpenYearly && (
            <> See <button type="button" className="hero-num-link" onClick={onOpenYearly}>sales per calendar year</button>.</>
          )}
        </p>
      </details>
    </KpiCard>
  );
};

// The selected calendar year's sales and its allocation, based on the
// previous calendar year's sales. The legacy allocation display below remains
// for callers that do not supply `yearView`.
export const AnnualSalesCard = ({
  allocation, yoy = null, latest = null, range = null, basis = null, tooltip = null,
  allocSynthetic = null, ytdSynthetic = null, yearView = null, onOpenYearly = null,
  pct: chosenPct = null, onPctChange = null,
}) => {
  if (yearView) {
    return (
      <CalendarYearAllocationCard
        yearView={yearView}
        basis={basis}
        tooltip={tooltip}
        allocSynthetic={allocSynthetic}
        pct={chosenPct}
        onPctChange={onPctChange}
        onOpenYearly={onOpenYearly}
      />
    );
  }

  const a = allocation || {};
  const levels = [...(a.levels || [])].sort((x, y) => x.pct - y.pct);
  const setChosenPct = (value) => onPctChange?.(value);
  const pct = chosenPct ?? a.default_pct ?? levels[0]?.pct ?? null;
  const level = levels.find((l) => l.pct === pct) || levels[0] || null;

  const year = a.allocation_year;
  const hasYtd = a.ytd_sales != null && a.ytd_months > 0;
  const lastName = monthName(a.latest_month);
  const span = a.ytd_months === 1 ? lastName : `Jan–${lastName}`;
  // The months the figure covers, and how many of them have sales on record
  // (Del Monte's 2025 has 6 of its 12): never "Jan–Dec" for a part year.
  const lastIndex = a.latest_month ? Number(a.latest_month.slice(5, 7)) : 0;
  const monthsLeft = 12 - lastIndex;
  const onRecord = a.ytd_months < lastIndex ? ` · ${a.ytd_months}/${lastIndex} months` : '';
  const priorLabel = year && lastName ? `${span} ${year - 1}` : null;

  const target = level?.annual ?? null;
  const pace = hasYtd ? allocationPace({
    ytdSales: a.ytd_sales,
    ytdMonths: a.ytd_months,
    priorYtdSales: a.prior_ytd_sales,
    priorYtdMonths: a.prior_ytd_months,
    pct: level?.pct,
    target,
    monthsLeft,
  }) : null;
  const expected = pace?.expected ?? null;
  const behind = pace?.gap != null && pace.gap < 0;
  const yoyText = yoy?.pct != null ? `${signed(yoy.pct)} vs ${yoy.label}` : null;
  const yoySum = yoyText
    ? `${yoyText}: (${fp(a.ytd_sales)} − ${fp(a.prior_ytd_sales)}) ÷ ${fp(a.prior_ytd_sales)}` : null;
  const shareText = pace?.share != null ? formatPercent(Math.min(pace.share, 1)) : null;

  // The bar runs from ₱0 to the chosen annual target: what is sold, the
  // shortfall to "should be by now", and a tick there.
  const soldAt = target && hasYtd ? Math.min(a.ytd_sales / target, 1) : null;
  const expectedAt = target && expected != null ? Math.min(expected / target, 1) : null;

  // The same month a year earlier (GET /dashboard does not send it yet).
  const latestYearAgo = a.latest_month
    ? formatMonth(`${Number(a.latest_month.slice(0, 4)) - 1}-${a.latest_month.slice(5, 7)}`) : null;

  // The allocation level buttons, under the figure and the year's sales (or the reason when
  // there is no figure).
  const levelButtons = levels.length > 0 ? (
    <div className="hero-alloc-levels" role="group" aria-label="Allocation level">
      {levels.map((l) => (
        <button
          key={l.pct}
          type="button"
          className={`hero-level${l.pct === pct ? ' is-active' : ''}`}
          aria-pressed={l.pct === pct}
          onClick={() => setChosenPct(l.pct)}
        >
          {l.pct}%
        </button>
      ))}
    </div>
  ) : null;
  const levelsBox = levelButtons ? (
    <div className="hero-alloc-levels-box">
      <p className="hero-label">Allocation level</p>
      {levelButtons}
    </div>
  ) : null;

  const tips = [
    tooltip,
    'SSM\'s allocation levels (client meeting, Sep 2026): the principal sets the year\'s allocation from the previous year\'s '
      + 'sales × 103% (minimum), 105% or 108% (maximum). Pick the one to compare against with the level buttons. '
      + 'The allocation is not the sales forecast: the forecast estimates what customers will buy.',
  ];

  return (
    <KpiCard tone="blue" title={year ? `${year} sales vs allocation` : 'Sales vs allocation'} tooltip={tips} basis={basis} className="hero-card-wide">
      {/* What the card is for, on its face (2026-11-05): sales to date, the
          allocation, and how far behind or ahead. The rest is under Details. */}
      <div className="hero-annual-lead">
        <div className="hero-annual-figure">
          {hasYtd ? (
            <>
              <p className="hero-label">Sales to date · {span}{onRecord}</p>
              <p className="hero-value hero-value-xl">{fp(a.ytd_sales)}</p>
            </>
          ) : (
            // No sales yet in the year being planned (Del Monte: latest sales
            // Dec 2025, planning 2026): the selected range's sales instead.
            <>
              <p className="hero-label">{range?.label || 'Sales'}</p>
              <p className="hero-value hero-value-xl">{range?.value ?? '—'}</p>
            </>
          )}
        </div>
        <div className="hero-annual-figure">
          <p className="hero-label">Allocation · estimated</p>
          {level ? (
            <p className="hero-value hero-value-xl">
              <HoverValue
                label="How the allocation is worked out"
                what={target
                  ? `${a.basis_year} sales × the allocation level you picked.`
                  : `An average month of ${a.basis_year} sales × the allocation level you picked. ${a.basis_year} has `
                    + `${a.basis_months} of 12 months on record, so there is no yearly figure.`}
                sums={[target
                  ? `${fp(a.basis_sales)} × ${level.pct}% = ${fp(target)}`
                  : `${fp(a.basis_sales)} ÷ ${a.basis_months} months × ${level.pct}% = ${fp(level.monthly)} a month`]}
              >
                {target ? fp(target) : <>{fp(level.monthly)}<span className="hero-value-per">/month</span></>}
              </HoverValue>
            </p>
          ) : (
            <p className="hero-note">{a.blocked_reason || 'The allocation is not available for this range.'}</p>
          )}
          {/* Fewer than 12 months behind the figure is a gap in the data, so it stays on the face. */}
          {level && a.basis_months < 12 && (
            <p className="hero-kpi-asof">{a.basis_year} sales: <strong>{fp(a.basis_sales)}</strong> ({a.basis_months} of 12 months on record)</p>
          )}
        </div>
        {hasYtd && (
          <div className="hero-pills">
            {pace?.gap != null ? (
              <HoverValue
                label="How the gap is worked out"
                plain
                what="Should be by now − sales so far."
                sums={[
                  `${fp(expected)} − ${fp(a.ytd_sales)} = ${behind ? '' : '−'}${fp(Math.abs(pace.gap))}`,
                  yoySum,
                ]}
              >
                <Pill
                  text={`${behind ? 'Behind' : 'Ahead'} by ${fp(Math.abs(pace.gap))}`}
                  tone={behind ? 'negative' : 'positive'}
                  icon={behind ? AlertTriangle : Check}
                />
              </HoverValue>
            ) : yoyText && (
              <HoverValue label="How the change is worked out" plain what={`Sales so far against ${priorLabel}.`} sums={[yoySum]}>
                <Pill text={yoyText} tone={yoy.pct >= 0 ? 'positive' : 'negative'} icon={yoy.pct >= 0 ? ArrowUpRight : ArrowDownRight} />
              </HoverValue>
            )}
          </div>
        )}
      </div>

      {/* Warnings stay on the face: generated months, and why a figure is missing. */}
      {allocSynthetic && <p className="hero-note hero-synthetic">{allocSynthetic}</p>}
      {hasYtd && ytdSynthetic && <p className="hero-note hero-synthetic">{ytdSynthetic}</p>}
      {!hasYtd && range?.synthetic && <p className="hero-note hero-synthetic">{range.synthetic}</p>}
      {!hasYtd && year && <p className="hero-note">No {year} sales are on record yet.</p>}
      {hasYtd && yoy?.note && <p className="hero-note">{yoy.note}</p>}
      {latest?.blockedReason && latest.blockedReason !== a.blocked_reason && (
        <p className="hero-note">{latest.blockedReason}</p>
      )}

      {hasYtd && soldAt != null && (
        <div className="hero-progress">
          <HoverValue
            label="What the bar shows"
            block
            plain
            notes={[
              `Sold (blue): ${fp(a.ytd_sales)}`,
              behind ? `Short (red): ${fp(Math.abs(pace.gap))}, up to "should be by now"` : null,
              expectedAt != null ? `Should be by now (dashed tick): ${fp(expected)}` : null,
              `End of the bar: the ${level.pct}% allocation, ${fp(target)}`,
            ]}
          >
            <span className="hero-progress-track">
              <span className="hero-progress-fill chart-grow-x" style={{ width: `${soldAt * 100}%` }} />
              {behind && expectedAt != null && (
                <span
                  className="hero-progress-short chart-grow-x"
                  style={{ left: `${soldAt * 100}%`, width: `${(expectedAt - soldAt) * 100}%` }}
                />
              )}
              {expectedAt != null && <span className="hero-progress-pace" style={{ left: `${expectedAt * 100}%` }} />}
            </span>
          </HoverValue>
        </div>
      )}

      <details className="dash-more">
        <summary>Details</summary>
        <div className="hero-annual-more">
          {level && a.basis_months === 12 && (
            <p className="hero-kpi-asof">
              {a.basis_year} sales:{' '}
              <NumLink onClick={onOpenYearly} title="See sales per year"><strong>{fp(a.basis_sales)}</strong></NumLink>
            </p>
          )}
          {hasYtd && shareText && (
            <p className="hero-figure-aside">
              <HoverValue
                label="How the share is worked out"
                what={`${year} sales so far ÷ the ${level.pct}% allocation.`}
                sums={[`${fp(a.ytd_sales)} ÷ ${fp(target)} = ${shareText}`]}
              >
                {shareText}
              </HoverValue>
              {' '}of the allocation
              {expected != null && (
                <>
                  {' · '}should be{' '}
                  <HoverValue
                    label="How “should be by now” is worked out"
                    what={`Last year's sales for the same months × the allocation level, so it follows last year's pattern `
                      + `(a slow start in ${year - 1} lowers it too) rather than an even share of the year.`}
                    sums={[`${priorLabel} sales ${fp(a.prior_ytd_sales)} × ${level.pct}% = ${fp(expected)}`]}
                  >
                    {fp(expected)}
                  </HoverValue>
                  {' '}by now
                </>
              )}
            </p>
          )}
          {hasYtd && (pace?.reached ? (
            <p className="hero-sentence">Allocation reached</p>
          ) : pace?.perMonthNeeded != null && (
            <div className="hero-monthly-summary">
              <div>
                <span>Needed / month</span>
                <strong>
                  <HoverValue
                    label="Monthly sales needed to reach the allocation"
                    what={`Allocation left ÷ ${monthsLeft} ${monthsLeft === 1 ? 'month' : 'months'} remaining.`}
                    sums={[`(${fp(target)} − ${fp(a.ytd_sales)}) ÷ ${monthsLeft} = ${fp(pace.perMonthNeeded)}`]}
                  >
                    {fp(pace.perMonthNeeded)}
                  </HoverValue>
                </strong>
              </div>
              {a.basis_sales > 0 && a.basis_months === 12 && (
                <div>
                  <span>{a.basis_year} avg / month</span>
                  <strong>
                    <HoverValue
                      label="Previous year's average monthly sales"
                      what={`${a.basis_year} sales ÷ 12 months.`}
                      sums={[`${fp(a.basis_sales)} ÷ 12 = ${fp(a.basis_sales / 12)}`]}
                    >
                      {fp(a.basis_sales / 12)}
                    </HoverValue>
                  </strong>
                </div>
              )}
            </div>
          ))}
          {/* The latest month belongs to one month, not the year. */}
          {latest?.value && latest.value !== '—' && (
            <div className="hero-latest-line">
              <p>
                <span>Latest month</span>
                {latest.month && <span>{latest.month}</span>}
                <HoverValue
                  label="About the latest month"
                  plain
                  what="Sales for the latest month with data. This updates when a new month's sales are uploaded."
                >
                  <strong>{latest.value}</strong>
                </HoverValue>
                {SHOW_LATEST_YEAR_AGO && latestYearAgo && <span className="hero-latest-compare"> · vs {latestYearAgo}: —</span>}
              </p>
              {latest.synthetic && <p className="hero-note hero-synthetic">{latest.synthetic}</p>}
            </div>
          )}
          {levelsBox}
        </div>
      </details>
    </KpiCard>
  );
};

// ── Inventory value ───────────────────────────────────────────────────────
// `lastCount` / `yearAgo`: { value: '+6.7%' | null, tone, direction, sub,
// reason, now, then } from Dashboard.jsx (now/then are the two pesos figures
// compared). `idle`: { label, value, share, stock, note, reason }, value null
// (then `reason`) where idle stock can't be measured (Del Monte). `flag`:
// { label, detail } for a count the team judged unusual. `onOpenChart`
// scrolls to the Sales vs Inventory Value chart; `onOpenIdle` opens the
// no-sale list.
// `na` adds a small muted "n/a" beside a "—" (the "vs last count" box).
const CompareCell = ({ label, cell, na = false }) => {
  const Arrow = cell?.direction === 'up' ? ArrowUpRight : cell?.direction === 'down' ? ArrowDownRight : null;
  return (
    <div className="hero-compare-cell">
      <p className="hero-compare-label">{label}</p>
      {cell?.value ? (
        <p className={`hero-compare-value is-${cell.tone || 'neutral'}`}>
          <HoverValue
            label={`How “${label}” is worked out`}
            what={`(This count − the ${cell.sub || 'earlier count'}) ÷ the ${cell.sub || 'earlier count'}, both at last purchase price.`}
            sums={[cell.now != null && cell.then != null ? `(${fp(cell.now)} − ${fp(cell.then)}) ÷ ${fp(cell.then)} = ${cell.value}` : null]}
            notes={[cell.note]}
          >
            {Arrow && <Arrow size={14} aria-hidden="true" />}
            {cell.value}
          </HoverValue>
        </p>
      ) : (
        <p className="hero-compare-value is-missing">
          <HoverValue label={`Why “${label}” is not shown`} what={cell?.reason || 'Not available'}>—</HoverValue>
          {na && <span className="hero-compare-na">n/a</span>}
        </p>
      )}
    </div>
  );
};

export const InventoryCard = ({
  value, subtitle = null, subtitleTitle, asOf = null, flag = null, lastCount = null, yearAgo = null,
  idle = null, tooltip = null, onOpenChart = null, onOpenIdle = null,
}) => {
  const hasStock = value !== '—';
  // The no-sale list, the same one the "Not sold in 6 months" figure opens.
  const idleList = hasStock && idle?.value != null && onOpenIdle && idle.products > 0;
  return (
    <KpiCard
      tone="coral"
      title="Inventory value"
      className="hero-card-inventory"
      tooltip={tooltip}
      footer={asOf || idleList ? (
        <>
          {asOf && <span className="hero-foot-note">{asOf}</span>}
          {idleList && (
            <button type="button" className="hero-link" onClick={onOpenIdle}>
              See the {n(idle.products)} {idle.products === 1 ? 'product' : 'products'} <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          )}
        </>
      ) : null}
    >
      <div className="hero-value-tagged">
        <p className="hero-value">
          {hasStock ? <NumLink onClick={onOpenChart} title="See the inventory value chart">{value}</NumLink> : value}
        </p>
        {flag && (
          <HoverValue label={flag.label} plain what={flag.detail}>
            <Pill text={flag.label} tone="warning" icon={AlertTriangle} />
          </HoverValue>
        )}
      </div>
      {subtitle && <p className="hero-kpi-sub" title={subtitleTitle}>{subtitle}</p>}

      {hasStock && (
        <div className="hero-block">
          <div className="hero-compare">
            <CompareCell label="vs last count" cell={lastCount} na />
            <CompareCell label="vs last year" cell={yearAgo} />
          </div>
        </div>
      )}

      {hasStock && idle && (
        <div className="hero-block">
          <p className="hero-idle-head">
            <span>{idle.label}</span>
            <strong>
              {idle.value != null ? (
                <>
                  <NumLink onClick={onOpenIdle} title="See the products with no sale">{fp(idle.value)}</NumLink>
                  {idle.share != null && (
                    <>
                      {' · '}
                      <HoverValue
                        label={`How the "${idle.label}" share is worked out`}
                        what="Stock with no sale in the period ÷ the whole stock value, both at last purchase price, on the same count."
                        sums={[`${fp(idle.value)} ÷ ${fp(idle.stock)} = ${formatPercent(idle.share)}`]}
                      >
                        {formatPercent(idle.share)}
                      </HoverValue>
                    </>
                  )}
                </>
              ) : (
                <HoverValue label={`Why "${idle.label}" is not shown`} what={idle.reason || 'Not available'}>—</HoverValue>
              )}
            </strong>
          </p>
          {idle.share != null && (
            <HoverValue
              label="What the bar shows"
              block
              plain
              notes={[
                `The whole bar is the stock value, ${fp(idle.stock)}: stock that sold on the left (blue).`,
                `${idle.label} on the right (red): ${fp(idle.value)}, ${formatPercent(idle.share)}.`,
              ]}
            >
              <span className="hero-idle-track">
                <span className="hero-idle-unsold chart-grow-x" style={{ width: `${Math.max(idle.share * 100, 1)}%` }} />
              </span>
            </HoverValue>
          )}
          {idle.value != null && idle.note && <p className="hero-note">{idle.note}</p>}
        </div>
      )}
    </KpiCard>
  );
};

// ── Stock cover ───────────────────────────────────────────────────────────
// `cover` is { weeks, provisional, stockValue, basis, counted } or null (then
// `reason`): `basis` is weeks_of_cover.basis ('pieces' for Unilever, 'pesos'
// for Del Monte), `counted` the count the figure is measured at, on the
// card's face (2026-10-22). The
// bar runs from 0 to utils/kpiMath.coverScale's end: the weeks the policy
// needs, then the extra past it (or the shortfall, unfilled). `runningLow` is
// the below-safety-stock count, so the card can say when the totals hide a
// shortage (`onOpenLow` opens that list); `toConfirm` the open questions
// about the data, as served, behind the "Provisional" badge in the footer.
export const StockCoverCard = ({
  cover = null, reason = null, policyWeeks = null, salesWindow = null, runningLow = null, toConfirm = [],
  tooltip = null, onOpenLow = null,
  // Opens the products behind "Above the rule" (GET /dashboard/stock-detail).
  onOpenAbove = null,
  // The pesos beyond the rule product by product (GET /dashboard's
  // kpis.above_policy, 2026-10-19): { pesos, products, no_sale_products,
  // policy_weeks }, or null when the backend has no figure.
  abovePolicy = null,
}) => {
  const ratio = cover ? policyRatio(cover.weeks, policyWeeks) : null;
  const scale = cover ? coverScale(cover.weeks, policyWeeks) : null;
  const split = cover ? coverSplit(cover.weeks, policyWeeks) : null;
  const verdict = coverVerdict(ratio);
  const at = (w) => `${(shareOf(w, scale) ?? 0) * 100}%`;
  const confirm = (toConfirm || []).filter(Boolean);
  // The "≈ ₱X per week" divisor came off (2026-10-22): GET /dashboard does
  // not send the weekly sales, and stock pesos ÷ weeks worked it back wrong
  // for Unilever, whose weeks are in PIECES (≈ ₱6.6M against about ₱7.50M
  // real weekly sales). The figure's unit is said instead.
  const inPieces = cover?.basis === 'pieces';
  const unitLine = !cover ? null
    : inPieces ? 'Pieces' : cover.basis === 'pesos' ? 'Pesos' : null;
  // Money in stock past the policy's weeks. The backend's figure when it
  // sends one: product by product, each product's stock beyond the rule's
  // weeks of its own sales, added up — the sum its stock-detail list is
  // made of, so a reader can ask "which products?". Else the cover's own
  // figures rearranged (kpiMath.excessAbovePolicy), an aggregate that nets
  // products under the rule against those over it, so "≈" and lower.
  // Pesos-basis cover only: on pieces weeks the shortcut would mix units.
  const excess = cover && !inPieces ? excessAbovePolicy(cover.stockValue, cover.weeks, policyWeeks) : null;
  const perProduct = cover && abovePolicy?.pesos != null ? abovePolicy : null;

  const coverContext = cover && runningLow > 0 ? (
    <>
      Overall stock cover is {ratio == null ? 'an aggregate measure' : ratio >= 1 ? 'within target' : 'below target'}, but{' '}
      <NumLink onClick={onOpenLow} title="See the products below safety stock">
        <strong className="is-danger">{n(runningLow)} individual {runningLow === 1 ? 'item remains' : 'items remain'} below safety stock</strong>
      </NumLink>.
    </>
  ) : null;

  return (
    <KpiCard
      tone="teal"
      title="Stock cover"
      tooltip={tooltip}
      footer={cover && confirm.length > 0 ? (
        <span className="hero-foot-badge">
          <HoverValue label="Why the figure is provisional" plain notes={confirm}>
            <span className="hero-kpi-tag">Provisional</span>
          </HoverValue>
          <span className="hero-foot-note">· {confirm.length} {confirm.length === 1 ? 'thing' : 'things'} to confirm</span>
        </span>
      ) : null}
    >
      <div className="hero-value-tagged">
        <p className="hero-value">
          {cover ? (
            <HoverValue
              label="How the weeks are worked out"
              what={inPieces
                ? 'Pieces in stock ÷ average pieces sold per week. Both are in pieces, so no price enters it.'
                : 'Stock value (at last purchase price) ÷ average weekly sales (at selling price).'}
              sums={[
                split && split.extra > 0 ? `Needed: min(${cover.weeks.toFixed(1)}, ${policyWeeks}) = ${fmtWeeks(split.needed)}; Extra: ${cover.weeks.toFixed(1)} − ${policyWeeks} = ${fmtWeeks(split.extra)}` : null,
                split && split.short > 0 ? `Have ${fmtWeeks(split.needed)}; Short: ${policyWeeks} − ${cover.weeks.toFixed(1)} = ${fmtWeeks(split.short)}` : null,
              ]}
              notes={[
                salesWindow ? `At the average selling speed, ${salesWindow}.` : null,
                split ? `On the bar: teal = ${split.extra > 0 ? 'needed' : 'have'} (${fmtWeeks(split.needed)})`
                  + `${split.extra > 0 ? `, amber = extra (${fmtWeeks(split.extra)})` : ''}`
                  + `${split.short > 0 ? `, grey = short (${fmtWeeks(split.short)})` : ''}; the tick is the ${policyWeeks}-week target.` : null,
              ]}
            >
              {fmtWeeks(cover.weeks)}
            </HoverValue>
          ) : '—'}
        </p>
        {verdict && (
          <HoverValue
            label="How the comparison is worked out"
            plain
            what={`Weeks of stock ÷ SSM's ${policyWeeks}-week policy (the target).`}
            sums={[`${cover.weeks.toFixed(2)} ÷ ${policyWeeks} = ${ratio.toFixed(2)}×`]}
          >
            <Pill text={verdict.text} tone={verdict.tone} />
          </HoverValue>
        )}
      </div>
      {!cover && reason && <p className="hero-kpi-sub">{reason}</p>}
      {/* The unit and the count day on the card's face (2026-10-22, Technical
          Adviser, 2 Oct 2026: every number with its period and unit). */}
      {cover && (unitLine || cover.counted) && (
        <p className="hero-kpi-sub">{[unitLine, cover.counted].filter(Boolean).join(' · ')}</p>
      )}

      {split && scale && (
        <div className="hero-meter">
          <div
            className="hero-meter-track"
            role="img"
            aria-label={`${cover.weeks.toFixed(1)} weeks of stock cover against a ${policyWeeks}-week target, `
              + `on a scale of 0 to ${scale} weeks`}
          >
            <span className="hero-meter-needed chart-grow-x" style={{ width: at(split.needed) }} />
            {split.extra > 0 && (
              <span className="hero-meter-extra chart-grow-x" style={{ left: at(split.needed), width: at(split.extra) }} />
            )}
            <span className="hero-meter-mark" style={{ left: at(policyWeeks) }} />
          </div>
          <div className="hero-meter-axis" aria-hidden="true">
            <span>0 wks</span>
            <span className="hero-meter-policy" style={{ left: `max(${at(policyWeeks)}, 54px)` }}>Target {policyWeeks}</span>
            <span>{scale} wks</span>
          </div>
        </div>
      )}
      {cover && !split && policyWeeks != null && <p className="hero-note">Target: {policyWeeks} weeks</p>}

      {perProduct ? (
        <div className="hero-excess-row">
          <HoverValue
            label="How the money tied up is worked out"
            plain
            what={`Product by product, in pesos: each product's stock value beyond ${perProduct.policy_weeks ?? policyWeeks} weeks of its own `
              + `average weekly sales${salesWindow ? ` (${salesWindow})` : ''}, added up over the ${n(perProduct.products)} products `
              + 'holding more than that.'}
            notes={[
              perProduct.no_sale_products > 0
                ? `${n(perProduct.no_sale_products)} products had no sale in those months, so all of their stock counts as beyond the rule.`
                : null,
              excess != null
                ? `The whole-stock shortcut (${fp(cover.stockValue)} × (${cover.weeks.toFixed(2)} − ${policyWeeks}) ÷ ${cover.weeks.toFixed(2)}) `
                  + `gives ≈ ${fp(excess)}: it nets products under the rule against those over it, so it reads lower.`
                : null,
              'Stock is at last purchase price and sales at selling price, so the figure is approximate.',
              cover.provisional || confirm.length > 0 ? `Provisional: ${confirm.join(' ')}` : null,
            ]}
          >
            <span className="hero-excess">
                    Above {policyWeeks}-week target <strong>{fp(perProduct.pesos)}</strong> · {n(perProduct.products)} products
            </span>
          </HoverValue>
          {/* The list behind the figure, one click away (2026-10-22). */}
          {onOpenAbove && perProduct.products > 0 && (
            <button type="button" className="hero-link" onClick={onOpenAbove}>
              See the {n(perProduct.products)} {perProduct.products === 1 ? 'product' : 'products'} <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : excess != null && (
        <div className="hero-excess-row">
          <HoverValue
            label="How the money tied up is worked out"
            plain
            what={`Stock value beyond ${policyWeeks} weeks of sales: stock × (weeks − ${policyWeeks}) ÷ weeks, the same as `
              + `stock − ${policyWeeks} weeks × average weekly sales (worked back as stock ÷ weeks).`}
            sums={[`${fp(cover.stockValue)} × (${cover.weeks.toFixed(2)} − ${policyWeeks}) ÷ ${cover.weeks.toFixed(2)} ≈ ${fp(excess)}`]}
            notes={[
              'An estimate: stock is at last purchase price and sales at selling price, so the cover behind it is approximate.',
              cover.provisional || confirm.length > 0 ? `Provisional: ${confirm.join(' ')}` : null,
            ]}
          >
            <span className="hero-excess">
              Above {policyWeeks}-week target <strong>≈ {fp(excess)}</strong>
            </span>
          </HoverValue>
        </div>
      )}

      {coverContext && <p className="hero-callout">{coverContext}</p>}
    </KpiCard>
  );
};

// ── Below safety stock ────────────────────────────────────────────────────
// `below` of the `checked` Class A products, of `total` in the plan; null
// `below` (or nothing checked) is the blocked card, with `reason`. Why the
// rest can't be checked, by reason (`uncheckable`: safety_stock_exposure's
// no_safety_stock / no_stock_count / missing_both, 2026-10-19), is in the
// "Can't check" pop-up; "—" when the backend sends no counts. `abcTo` links
// the Class A total to the ABC page (null without access).
const UNCHECKED_REASONS = [
  ['no_safety_stock', 'No safety stock in the plan'],
  ['no_stock_count', 'No stock count'],
  ['missing_both', 'Missing both'],
];

export const BelowSafetyCard = ({
  below = null, checked = 0, total = null, severity = null, asOf = null, reason = null, tooltip = null,
  onOpen = null, abcTo = null, reorderTo = null, uncheckable = null,
  // 'Tier A as of Feb 2026': the plan's Class A list, named apart from the
  // ABC ring's range ranking (2026-10-22). `methodNote`: the safety-stock
  // method awaiting the adviser's sign-off, said on the card's face.
  tierLabel = null, methodNote = null,
  // `inPlan` false (All principals, 2026-10-24): `total` is both principals'
  // Tier A, not all of it in the plan, so the head names the lists
  // (`tierLabel`) without "In the order plan"; `scopeNote` says what the plan
  // leaves out. `totalLabel`: what one counted row is.
  inPlan = true, totalLabel = 'top sellers', scopeNote = null,
}) => {
  const share = below == null ? null : shareOf(below, checked);
  if (share == null) {
    return (
      <KpiCard tone="amber" title="Below safety stock" action>
        <SectionHead>{COULD_RUN_OUT}</SectionHead>
        <p className="hero-value">—</p>
        {reason && <p className="hero-kpi-sub">{reason}</p>}
      </KpiCard>
    );
  }
  const parts = classAChecks({ all: total, checked, below });
  const at = (k) => `${(shareOf(k, total) ?? 0) * 100}%`;
  return (
    <KpiCard
      tone="amber"
      title="Below safety stock"
      action
      tooltip={tooltip}
      footer={(
        <>
          {asOf && <span className="hero-foot-note">{asOf}</span>}
          <span className="hero-foot-links">
            {onOpen && below > 0 && (
              <button type="button" className="hero-link" onClick={onOpen}>
                See {below === 1 ? 'the product' : `the ${n(below)} products`} <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            )}
            {abcTo && <Link to={abcTo} className="hero-link">Top sellers list <ArrowUpRight size={14} aria-hidden="true" /></Link>}
          </span>
        </>
      )}
    >
      <p className="hero-value">
        <HoverValue
          label="How the count is worked out"
          what="Class A products whose stock is below their safety stock, out of those that can be checked (they have both a safety stock in the plan and a stock count)."
          sums={[`${n(below)} below safety stock, of ${n(checked)} checked = ${formatPercent(share)}`]}
        >
          <span className={severity ? `is-${severity}` : undefined}>{n(below)}</span>
        </HoverValue>
        <span className="hero-unit">of {n(checked)} checked</span>
      </p>

      {parts && (
        <div className="hero-block">
          <p className="hero-idle-head">
            <span>{tierLabel || 'Top sellers'}</span>
            <strong><NumLink to={abcTo} title="See the ABC classification">{n(total)}</NumLink></strong>
          </p>
          <div
            className="hero-checks-track"
            role="img"
            aria-label={`${parts.below} could run out, ${parts.ok} OK, ${parts.unchecked} can't be checked, of ${total} ${totalLabel}${tierLabel ? ` (${tierLabel})` : ''}`}
          >
            {parts.below > 0 && <span className="hero-checks-seg chart-grow-x is-low" style={{ width: at(parts.below) }} />}
            {parts.ok > 0 && <span className="hero-checks-seg chart-grow-x is-ok" style={{ width: at(parts.ok) }} />}
          </div>
          <ul className="hero-legend">
            <li><span className="hero-swatch is-low" aria-hidden="true" />{COULD_RUN_OUT} {n(parts.below)}</li>
            <li>
              <span className="hero-swatch is-ok" aria-hidden="true" />
              <HoverValue label="How OK is worked out" subtle what="Checked − could run out." sums={[`${n(checked)} − ${n(parts.below)} = ${n(parts.ok)}`]}>
                OK {n(parts.ok)}
              </HoverValue>
            </li>
            {parts.unchecked > 0 && (
              <li>
                <span className="hero-swatch is-unchecked" aria-hidden="true" />
                <HoverValue
                  label="Why these can't be checked"
                  subtle
                  what={`All ${totalLabel}${inPlan ? ' in the plan' : ''} − checked.`}
                  sums={[`${n(total)} − ${n(checked)} = ${n(parts.unchecked)}`]}
                  notes={uncheckable
                    ? UNCHECKED_REASONS.map(([key, text]) => `${text}: ${n(uncheckable[key] ?? 0)}`)
                    : [
                      ...UNCHECKED_REASONS.map(([, text]) => `${text}: — (not available yet)`),
                      'The dashboard does not send the counts by reason yet.',
                    ]}
                >
                  Not checked {n(parts.unchecked)}
                </HoverValue>
              </li>
            )}
          </ul>
          {scopeNote && (
            <p className="hero-note">
              <InfoTip
                label="Plan coverage"
                trigger={<>Del Monte categories are not in the SKU plan</>}
                triggerClassName="hero-note-trigger"
              >
                {scopeNote}
              </InfoTip>
            </p>
          )}
        </div>
      )}
      {below > 0 && (
        <p className="hero-note">
          This indicates inventory risk, not the order quantity.
          {reorderTo && <> <Link to={reorderTo} className="hero-link">See the current plan</Link></>}
        </p>
      )}
      {methodNote && (
        <p className="hero-note">
          <InfoTip
            label="Safety-stock method"
            trigger={<>Method pending review</>}
            triggerClassName="hero-note-trigger"
          >
            {methodNote}
          </InfoTip>
        </p>
      )}
    </KpiCard>
  );
};

// ── Reorder recommendations ────────────────────────────────────────────────
// `count` null is the card without LP access (`reason`). `parts` is the Reorder
// page's three counts (GET /dashboard's reorder_preview.action_counts), or null
// when there is nothing to split; `orderQty` the pieces those rows ask for (in
// the count's pop-up). The orders' value needs SSM's cost data, so it is "—"
// (`valueReason`, in its pop-up).
const ACTION_ROWS = {
  actNow: { name: 'Below Target Stock', note: 'Below target', className: 'is-critical' },
  reviewLater: { name: 'Other Planned Orders', note: 'Not flagged below target', className: 'is-later' },
  noOrder: { name: 'Zero Suggested Quantity', note: 'Quantity is 0', className: 'is-none' },
  decided: { name: 'Decided', note: 'Accepted or dismissed', className: 'is-none' },
};

export const PendingReordersCard = ({
  count = null, reason = null, asOf = null, parts = null, actNow = null, orderQty = null, tooltip = null, to = '/reorder',
  valueReason = 'Waiting for SSM cost data',
  // Why the plan holds these products of all the top sellers (2026-10-19):
  // { total, evaluated, passed, failed, gate } from GET /dashboard's forecast
  // block. `criticalNote` says how Critical adds up from the Below safety stock
  // card's count, only when the API's figures show it. Either null leaves its
  // line out.
  scope = null, criticalNote = null,
}) => {
  if (count == null) {
    return (
      <KpiCard tone="purple" title="Reorder Recommendations" action>
        <SectionHead>Reorder status</SectionHead>
        <p className="hero-value">—</p>
        {reason && <p className="hero-kpi-sub">{reason}</p>}
      </KpiCard>
    );
  }
  return (
    <KpiCard
      tone="purple"
      title="Reorder Recommendations"
      action
      tooltip={tooltip}
      footer={(
        <>
          {asOf && <span className="hero-foot-note">{asOf}</span>}
          {count > 0 && <Link to={to} className="hero-link">See recommendations <ArrowUpRight size={14} aria-hidden="true" /></Link>}
        </>
      )}
    >
      <p className="hero-value">
        {orderQty > 0 ? (
          <HoverValue
            label="Pieces to order"
            what={`${n(orderQty)} pieces in total (${formatCompactCount(orderQty)}).`}
            notes={['Each pending order\'s quantity, rounded up to a whole piece, then added up (the Reorder page\'s own total).']}
          >
            {n(count)}
          </HoverValue>
        ) : n(count)}
        <span className="hero-unit">
          {count === 1 ? 'product' : 'products'}
          {SHOW_ORDER_VALUE && (
            <>
              {' · est. '}
              <HoverValue label="Order value" what={`Order value: ${valueReason.charAt(0).toLowerCase()}${valueReason.slice(1)}.`}>—</HoverValue>
            </>
          )}
        </span>
      </p>

      {/* The one high-priority list (adviser feedback, 2026-11-17): out of
          stock and below target together, each product once, counted by the
          backend from the plan (backend/act_now.py); it opens the Reorder
          page's Act Now card. */}
      {actNow && actNow.total > 0 && (
        <p className="hero-actnow">
          <Link to={to} className="hero-actnow-link">
            <strong>Act now: {n(actNow.total)} {actNow.total === 1 ? 'product' : 'products'}</strong>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
          <span className="hero-actnow-parts">
            {[
              actNow.out_of_stock > 0 && `${n(actNow.out_of_stock)} out of stock`,
              actNow.below_target > 0 && `${n(actNow.below_target)} below target`,
              actNow.check_manually > 0 && `${n(actNow.check_manually)} out of stock, not in the plan`,
            ].filter(Boolean).join(' · ')}
          </span>
          {/* Stock-outs with no order to decide: outside the total, but never unmentioned. */}
          {(actNow.out_of_stock_no_order > 0 || actNow.confirm > 0) && (
            <span className="hero-actnow-confirm">
              Also out of stock, nothing to order: {[
                actNow.out_of_stock_no_order > 0 && `${n(actNow.out_of_stock_no_order)} with no demand forecast`,
                actNow.confirm > 0 && `${n(actNow.confirm)} with no sale in 6 months`,
              ].filter(Boolean).join(', ')}. Confirm with SSM.
            </span>
          )}
        </p>
      )}

      {parts ? (
        <div className="hero-block">
          <SectionHead>Plan status</SectionHead>
          <ul className="hero-urgency">
            {parts.map((p) => {
              const row = ACTION_ROWS[p.key];
              const label = <strong>{n(p.value)} {row.name}</strong>;
              return (
                <li key={p.key} className={row.className}>
                  <span aria-label={`${n(p.value)} ${row.name}: ${row.note}`}>
                    {p.key === 'actNow' && p.value > 0 ? <NumLink to={to} title="See products below target stock">{label}</NumLink> : label}
                  </span>
                  <span className="hero-urgency-act">{row.note}</span>
                </li>
              );
            })}
          </ul>
          {criticalNote && <p className="hero-note">{criticalNote}</p>}
        </div>
      ) : count === 0 ? <p className="hero-note">Nothing is awaiting a decision.</p> : null}

      {scope && (
        <p className="hero-note">
          <HoverValue
            label="Why only these products are planned"
            subtle
            what={`Of the ${n(scope.total)} ${scope.tierLabel || 'top sellers'}, ${n(scope.evaluated)} had enough history to test. ${n(scope.passed)} passed `
              + `the reliability check and are planned; ${n(scope.failed)} did not (their forecast was no better than last `
              + `month's number${scope.gate != null ? `: MASE ${scope.gate} or more` : ''}); ${n(scope.total - scope.evaluated)} `
              + `had too little history. The ${n(scope.total - scope.passed)} not planned stay on SSM's own rule. `
              + 'The team adopted this reliability check; it is not confirmed by SSM or the adviser.'}
          >
            {n(scope.passed)} of {n(scope.total)} {scope.tierLabel || 'top sellers'} planned · reliability check adopted by the team
          </HoverValue>
        </p>
      )}
    </KpiCard>
  );
};
