import React, { useId } from 'react';

// The card header's unit switch (2026-11-30, adviser B2: "View by: Peso /
// Quantity", a drop-down at the top right). A labelled native <select>, so it
// is reachable and operable from the keyboard. Quantity is the default. Place
// it in a `.card-head` row: `.view-by` pins itself to the right edge, even
// when the header wraps.
export const VIEW_BY = { PIECES: 'pieces', PESOS: 'pesos' };

const OPTIONS = [
  { value: VIEW_BY.PIECES, label: 'Quantity (pieces)' },
  { value: VIEW_BY.PESOS, label: 'Pesos' },
];

const ViewBySelect = ({ value = VIEW_BY.PIECES, onChange, label = 'View by', piecesUnavailable = null }) => {
  const id = useId();
  return (
    <span className="view-by">
      <label htmlFor={id} className="view-by-label">{label}</label>
      <select
        id={id}
        className="view-by-select"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
      >
        {OPTIONS.map((o) => (
          // Quantity stays listed when pieces are missing (Del Monte); the card says why instead of hiding the choice.
          <option key={o.value} value={o.value}>
            {o.value === VIEW_BY.PIECES && piecesUnavailable ? `${o.label}, not available` : o.label}
          </option>
        ))}
      </select>
    </span>
  );
};

export default ViewBySelect;
