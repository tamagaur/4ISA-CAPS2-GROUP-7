import React from 'react';
import { Info } from 'lucide-react';

// The dashboard's data notes (generated sales, gaps in the range, partial counts, a plan older than the forecast,
// Del Monte's category-only scope). Since 2026-12-04 every note's text is on the page, not behind a click: the
// adviser asked on 9 Nov that generated data be labelled where it is seen ("Para makita"). A plain bordered box, not
// a coloured warning strip (Kelvin, 3 Dec: no warning strips over the page).
const DashboardConfidenceStrip = ({ items = [] }) => {
  const visibleItems = items.filter((item) => item?.key && item.label && item.detail != null);
  if (visibleItems.length === 0) return null;

  return (
    <section className="dash-confidence-strip" aria-label="Data notes">
      <h2 className="dash-confidence-title">
        <Info size={14} aria-hidden="true" />
        Data notes
      </h2>
      <ul className="dash-confidence-items">
        {visibleItems.map((item) => (
          <li key={item.key} className="dash-confidence-item">
            <strong className="dash-confidence-label">{item.label}</strong>
            <div className="dash-confidence-detail">{item.detail}</div>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default DashboardConfidenceStrip;
