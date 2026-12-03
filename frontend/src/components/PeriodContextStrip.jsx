// One line under the top bar on the pages that read the shared date range
// but have no full filter bar of their own (the dashboard has one): what the
// shared filters are set to, and how THIS page follows them, with the way
// back to change them. The Technical Adviser changes a filter and watches
// what moves.
//
// Only pages that use the date range (2026-10-20): a page the range does not
// touch — the order plan (its own planning cycle), the product list, the
// activity log, the Reference Guide, the admin pages — shows no date at all,
// rather than a range it ignores. The principal filter in the top bar is
// gated the same way (Topbar.jsx's PAGES_WITH_PRINCIPAL).
import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, Pin } from 'lucide-react';
import { labelForPrincipal } from '../principals';
import { abcMonthViewLabel } from '../labels';
import { COMPARE_MODES, comparisonRange, rangeText } from '../periodFilter';
import './PeriodContextStrip.css';

// follows: the page's figures change with the date range.
const PAGE_RULES = {
  '/abc': {
    follows: 'partly',
    // Per principal (2026-11-06): Unilever's month view ranks the 12 months
    // up to the month picked, Del Monte's that one month (labels.js).
    text: (principal) => (principal === 'unilever'
      ? `The "Selected range" view follows the date range. The "${abcMonthViewLabel('unilever')}" view ranks the 12 months up to the month you pick on the page.`
      : principal === 'delmonte'
        ? `The "Selected range" view follows the date range. The "${abcMonthViewLabel('delmonte')}" view ranks the month you pick on the page.`
        : `The "Selected range" view follows the date range. The "${abcMonthViewLabel('all')}" view ranks Unilever over the 12 months up to the month you pick on the page, and Del Monte on that month alone.`),
  },
  '/forecast': {
    follows: true,
    text: 'The chart follows the date range unless you set its own range on the page, and always keeps the tested months and a year before them; “Back to the Dashboard’s range” goes back to this one.',
  },
  '/category-trends': {
    follows: 'partly',
    // Drawn like the Sales forecast page's strip (2026-10-25); the text still
    // says which part of the range it follows.
    look: 'follows',
    text: 'Trends are fitted as of the end of the date range, on the 24 months of sales up to it. The start of the range does not shorten that history.',
  },
};

// `floor`: the first month any data exists; preview starts it at Jan 2021 (the generated back-cast), real data at Jan 2023.
const PeriodContextStrip = ({ pathname, principal, range, compare, floor }) => {
  const rule = PAGE_RULES[pathname];
  if (!rule) return null;
  const versus = comparisonRange(range, compare, floor);
  // A comparison window that starts before the first month of data has nothing in it (scenario audit 2026-11-18: the strip
  // said "compared with the same months last year (Jan 2022 – Dec 2022)" on the quick range 2023).
  const compareText = compare === COMPARE_MODES.NONE || !versus
    ? 'no comparison'
    : versus.beforeData
      ? `no comparison: there is no data for ${versus.label}`
      // Worded as the Compare options are (2026-12-03): this strip's pages have no month tiles, so "both" reads year-over-year.
      : `compared ${compare === COMPARE_MODES.YEAR || compare === COMPARE_MODES.BOTH ? 'year-over-year' : 'with the prior period of the same duration'} (${versus.label})`;
  const look = rule.look ?? rule.follows;
  const tone = look === true || look === 'follows' ? 'is-follows' : look === 'partly' ? 'is-partly' : 'is-fixed';
  return (
    <div className={`period-strip ${tone}`} role="note">
      <span className="period-strip-filters">
        <CalendarRange size={14} aria-hidden="true" />
        <strong>{labelForPrincipal(principal)} · {rangeText(range)}</strong>
        <span className="period-strip-compare">· {compareText}</span>
      </span>
      <span className="period-strip-rule">
        {tone !== 'is-follows' && <Pin size={12} aria-hidden="true" />}
        {typeof rule.text === 'function' ? rule.text(principal) : rule.text}
      </span>
      <Link to={{ pathname: '/', search: window.location.search }} className="period-strip-link">
        Change filters
      </Link>
    </div>
  );
};

export default PeriodContextStrip;
