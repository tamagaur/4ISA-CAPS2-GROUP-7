// GET /dashboard portfolio_forecast.tested (backend/forecast_tested.py, 2026-12-03): the Forecast card's forecast against what
// sold over its tested months. Text and rows only; every figure is served. No miss percentage is computed here.
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (ym) => (ym ? `${NAMES[Number(String(ym).slice(5, 7)) - 1]} ${String(ym).slice(0, 4)}` : '');

// Chart rows: the gap between forecast and actual as a [low, high] band.
export const testedRows = (tested) => (tested?.available ? tested.months : []).map((m) => ({
  ...m,
  label: monthName(m.month),
  gap: [Math.min(m.forecast_pieces, m.actual_pieces), Math.max(m.forecast_pieces, m.actual_pieces)],
}));

// "Forecast above sales in 6 of 11 months, below in 5 · largest miss −373,701 pcs (Jan 2026)".
export const testedStrip = (tested) => {
  const months = tested?.available ? tested.months : [];
  if (!months.length) return null;
  const above = months.filter((m) => m.direction === 'above').length;
  const below = months.filter((m) => m.direction === 'below').length;
  const worst = months.reduce((w, m) => (Math.abs(m.net_miss_pieces) > Math.abs(w.net_miss_pieces) ? m : w), months[0]);
  const sign = worst.net_miss_pieces > 0 ? '+' : worst.net_miss_pieces < 0 ? '−' : '';
  return `Forecast above sales in ${above} of ${months.length} months, below in ${below} · largest miss ${sign}`
    + `${Math.round(Math.abs(worst.net_miss_pieces)).toLocaleString('en-US')} pcs (${monthName(worst.month)})`;
};

// "92 of 126 had a past forecast that month", only where fewer than the card's products did.
export const coverageNote = (m) => (m && m.products_scored < m.products_in_card
  ? `${m.products_scored.toLocaleString('en-US')} of ${m.products_in_card.toLocaleString('en-US')} had a past forecast that month`
  : null);
