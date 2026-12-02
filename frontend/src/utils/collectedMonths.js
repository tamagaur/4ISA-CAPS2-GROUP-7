// Yuan's D7 (2026-12-02): a month with no sales row counts as 0 pieces only if that month's data was collected;
// a month that was not collected (outside the series' collected months, or a Del Monte gap) is "no data", never 0.

// The same month a year earlier: "2026-02" -> "2025-02".
export const yearEarlier = (period) => {
  const [y, m] = period.split('-');
  return `${parseInt(y, 10) - 1}-${m}`;
};

// Pieces sold in the same month a year before `period`.
//   quantities: Map period -> quantity for the months that have a point (a blank capture is null, kept null)
//   collected:  Set of the periods whose data was collected
// Returns the quantity, 0 for a collected month with no sales row, or null when that month was not collected.
export const sameMonthLastYear = (period, quantities, collected) => {
  const prior = yearEarlier(period);
  if (!collected.has(prior)) return null;
  return quantities.has(prior) ? quantities.get(prior) : 0;
};
