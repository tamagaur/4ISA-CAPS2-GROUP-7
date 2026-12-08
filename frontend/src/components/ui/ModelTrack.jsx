import React from 'react';

// The model each product's forecast uses, by how many months of sales it has (analytics/forecasting/router.py's
// bins: 3-11 the 3-month average, 12-23 TSB, 24 or more the average of XGBoost and the 3-month average), drawn as a
// track with the product's own place on it. Shared by the Dashboard's forecast explainer and the SKU Forecast page
// (2026-11-30). Styles: ui/viz.css.
export const MODEL_TONE = { 'XGBoost + 3-month average': '#5B5FEF', '3-month average': '#18A6B5', TSB: '#E8A33D' };

// The months-of-sales track (router.py's bins): where this product sits decides its model.
export const MODEL_BINS = [
  { from: 3, to: 12, label: '3-month average', tone: MODEL_TONE['3-month average'] },
  { from: 12, to: 24, label: 'TSB', tone: MODEL_TONE.TSB },
  { from: 24, to: 37, label: 'XGBoost + 3-month average', tone: MODEL_TONE['XGBoost + 3-month average'] },
];
// months: the product's months of sales, marked on the track; without it the track shows the rule alone.
export const MonthsTrack = ({ months = null }) => {
  const at = months == null ? null : Math.min(Math.max(months, 0), 36);
  return (
    <div className="viz-track" aria-label={months == null ? 'Which model, by months of sales' : `${months} months of sales`}>
      <div className="viz-track-bar">
        <span className="viz-track-zone is-none" style={{ flex: '3 1 0' }}>too few</span>
        {MODEL_BINS.map((b) => (
          <span key={b.label} className="viz-track-zone" style={{ flex: `${b.to - b.from} 1 0`, background: `${b.tone}22`, color: b.tone }}>{b.label}</span>
        ))}
        {/* Past three-quarters of the track the label sits left of the mark, so it stays inside the card (2026-12-04:
            "39 months" ran past the card's edge). */}
        {/* Dec 7 #1.10 (Sir Catubag: "May movement ba yan? Is it a target?… Label it clearly as coverage or as history"): the
            mark is this product's sales history, so it says so; it moves with the product picked because each product has
            sold for a different number of months. */}
        {at != null && <span className={`viz-track-marker${at / 37 > 0.75 ? ' is-end' : ''}`} style={{ left: `${(at / 37) * 100}%` }}><b>This product: {months} months of sales history</b></span>}
      </div>
      <div className="viz-track-scale"><span>0</span><span style={{ left: `${(3 / 37) * 100}%` }}>3</span><span style={{ left: `${(12 / 37) * 100}%` }}>12</span><span style={{ left: `${(24 / 37) * 100}%` }}>24</span><span style={{ left: '100%' }}>36+</span></div>
      {/* Dec 7 #1.10: the scale's title, so the track reads as months of history, not a goal. */}
      <span className="viz-track-title">Months of sales history (not a target)</span>
    </div>
  );
};

