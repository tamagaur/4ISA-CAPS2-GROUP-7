// The heading and controls above the Reorder table, as in the mockup
// (2026-11-28): the title with how many rows are showing, then Status pills,
// Class pills, the Filter menu for the other views and the search box. They only
// choose which rows are listed (utils/reorderView.js filterRows, and the class
// filter in ReorderRecommendations.jsx); the cards and quantities don't move.
import React from 'react';
import { Filter, Search, X } from 'lucide-react';
import InfoTip from './InfoTip';
import ReorderActionMenu from './ReorderActionMenu';
import { BELOW_TARGET, OUT_OF_STOCK_NOT_COUNTED, tierShort } from '../labels';

// The mockup's Status pills: one urgency each, or all of them.
const STATUS = [
  { view: 'all', label: 'All' },
  { view: 'critical', label: 'Critical' },
  { view: 'urgent', label: 'Urgent' },
  { view: 'planned', label: 'Planned' },
];

// The other views the summary cards open, kept in one Filter menu.
const MENU_VIEWS = [
  { view: 'review', label: 'Needs review' },
  { view: 'not_in_count', label: OUT_OF_STOCK_NOT_COUNTED },
  { view: 'below_target', label: BELOW_TARGET },
  { view: 'review_later', label: 'Review later' },
  { view: 'no_order', label: 'No order needed' },
];

const Pill = ({ on, onClick, children, title }) => (
  <button type="button" className={`reorder-pill${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick} title={title}>
    {children}
  </button>
);

const ReorderTableControls = ({
  view, onViewChange, counts, query, onQueryChange, classFilter = null, onClassChange, classes = [], shownText = null,
}) => {
  const menuActive = MENU_VIEWS.find((m) => m.view === view);
  return (
    <div className="reorder-table-head">
      <div className="reorder-table-title">
        <h3 className="reorder-table-heading">
          The plan, product by product
          <InfoTip
            label="About this table"
            trigger={<><i className="dash-info-i" aria-hidden="true">i</i><span className="visually-hidden">About this table</span></>}
            triggerClassName="dash-info-btn"
          >
            Every suggested order in the plan. Below target stock or not in the stock count first, then the rest; within
            each, the largest revenue at risk first. Click a product for its forecast, cover and cases.
          </InfoTip>
        </h3>
        {shownText && <span className="reorder-table-shown" aria-live="polite">{shownText}</span>}
      </div>

      <div className="reorder-filter-row">
        <span className="reorder-filter-label" id="reorder-status-label">Status</span>
        <div className="reorder-pills" role="group" aria-labelledby="reorder-status-label">
          {STATUS.map(({ view: v, label }) => (
            <Pill key={v} on={view === v} onClick={() => onViewChange(v)} title={`${label}: ${(counts[v] ?? 0).toLocaleString()} products`}>
              {label}
            </Pill>
          ))}
        </div>
        {classes.length > 0 && onClassChange && (
          <>
            <span className="reorder-filter-label" id="reorder-class-label">Class</span>
            <div className="reorder-pills" role="group" aria-labelledby="reorder-class-label">
              <Pill on={classFilter == null} onClick={() => onClassChange(null)}>All</Pill>
              {classes.map((t) => (
                <Pill key={t} on={classFilter === t} onClick={() => onClassChange(classFilter === t ? null : t)} title={`Class ${t}`}>
                  {tierShort(t)}
                </Pill>
              ))}
            </div>
          </>
        )}
        <ReorderActionMenu
          label={menuActive ? `Filter: ${menuActive.label}` : 'More filters'}
          buttonClassName={`reorder-pill reorder-filter-pill${menuActive ? ' is-on' : ''}`}
          buttonContent={(
            <>
              <Filter size={13} aria-hidden="true" />
              {menuActive ? menuActive.label : 'Filter'}
            </>
          )}
          items={MENU_VIEWS.map(({ view: option, label }) => ({
            key: option,
            label: `${label} (${(counts[option] ?? 0).toLocaleString()})`,
            checked: view === option,
            onSelect: () => onViewChange(view === option ? 'all' : option),
          }))}
        />
        <label className="reorder-search">
          <Search size={14} aria-hidden="true" />
          <span className="visually-hidden">Search product, SKU, or brand</span>
          <input
            type="search"
            value={query}
            placeholder="Search products"
            onChange={(e) => onQueryChange(e.target.value)}
          />
          {query && (
            <button type="button" className="reorder-search-clear" aria-label="Clear the search" onClick={() => onQueryChange('')}>
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>
    </div>
  );
};

export default ReorderTableControls;
