// The month a stock count is compared against, with the flagged counts passed over on the way (2026-12-04, Kelvin:
// "no Summary text compares stock against a flagged count without saying so"). GET /dashboard pieces_summary.stock
// .previous carries `skipped_flagged` (backend/dashboard_pieces.stock_pieces): the counts flagged unusual that the
// comparison walked past to reach `label`.
export const compareLabel = (point) => {
  if (!point?.label) return point?.label ?? null;
  const skipped = (point.skipped_flagged || []).map((s) => s.label).filter(Boolean);
  if (skipped.length === 0) return point.label;
  const list = skipped.length === 1 ? skipped[0] : `${skipped.slice(0, -1).join(', ')} and ${skipped[skipped.length - 1]}`;
  return `${point.label} (${list} ${skipped.length === 1 ? 'count' : 'counts'} flagged, skipped)`;
};

// The period the stock verdict compares against: the pill's own month when the API names it, else the month before.
export const comparePeriod = (point, fallback) => point?.period || fallback || null;
