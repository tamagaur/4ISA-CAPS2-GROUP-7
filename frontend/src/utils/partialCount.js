// A partial stock count's note on a card's face (2026-12-04): the served reason (GET /dashboard stock_partial_counts,
// pieces_series points' `partial`) reads "Partial count: products holding X% of the month's sales pesos are not in it
// (typically A-B%; measured YYYY-MM-DD)." Put in brackets after the month it gave two pairs of brackets and the date
// it was measured, which is a record-keeping detail, not the reader's. Shown as "May 2025: products holding X% … are
// not in it, typically A-B%". The served text itself is unchanged.
export function partialCountText(label, reason) {
  const body = String(reason || '')
    .replace(/^Partial count:\s*/, '')
    .replace(/;\s*measured \d{4}-\d{2}-\d{2}/, '')
    .replace(/\s*\(([^()]*)\)/g, ', $1')
    .replace(/\.\s*$/, '')
    .trim();
  return body ? `${label}: ${body}` : label;
}
