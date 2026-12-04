import React from 'react';
import { AlertTriangle } from 'lucide-react';
import InfoTip from './InfoTip';

const DashboardConfidenceStrip = ({ items = [] }) => {
  const visibleItems = items.filter((item) => item?.key && item.label && item.detail != null);
  if (visibleItems.length === 0) return null;

  return (
    <div className="dash-confidence-strip" role="status" aria-label="Data confidence notes">
      <AlertTriangle size={14} aria-hidden="true" />
      <strong className="dash-confidence-title">Data confidence</strong>
      <div className="dash-confidence-items">
        {visibleItems.map((item) => (
          <InfoTip
            key={item.key}
            label={item.title || item.label}
            trigger={item.label}
            triggerClassName="dash-confidence-trigger"
          >
            {item.detail}
          </InfoTip>
        ))}
      </div>
    </div>
  );
};

export default DashboardConfidenceStrip;
