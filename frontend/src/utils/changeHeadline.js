// The headline and row tags of the Dashboard's "Changes in the top sellers" card.
//
// 2026-12-03, Kelvin, on the adviser's comments of 2026-11-29: the headline is in pieces or pesos, the unit the card's
// View by drop-down names, never a percent (B2: "peso and quantity should always come together"; A1: quantity first;
// principle 1: the unit matches the narrative; A5: a percent can mislead, and one on a small base did: +3,474% on 606
// pieces a year earlier). It is the list's first row in the order picked, so it is always a row the reader can see, and
// it says whether the change came from quantity or from price (B1: "price-driven or quantity-driven?").

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// The row that leads: the first one the list shows in the order picked (ui/cardParts DivergingBars sorts the same way),
// skipping `excluded` rows (a possible code change). sort: 'size' (largest either way), 'up' (largest rise; none when
// nothing rose), 'down' (largest drop; none when nothing fell). Ties keep list order.
export function pickLead(rows, sort = 'size') {
  const pool = (rows || []).filter((r) => r && finite(r.value) && !r.excluded);
  if (sort === 'up') return pool.filter((r) => r.value > 0).reduce((m, r) => (!m || r.value > m.value ? r : m), null);
  if (sort === 'down') return pool.filter((r) => r.value < 0).reduce((m, r) => (!m || r.value < m.value ? r : m), null);
  return pool.reduce((m, r) => (!m || Math.abs(r.value) > Math.abs(m.value) ? r : m), null);
}

// How many excluded rows the list puts above the lead, in the same order, so the headline can say why it is not the
// first row on screen.
export function excludedAhead(rows, lead, sort = 'size') {
  return excludedAheadRows(rows, lead, sort).length;
}

// The excluded rows themselves, so the headline can name the tag each carries ("Possible code change", "Replaced by a
// new size") rather than call them all one thing (2026-12-04).
export function excludedAheadRows(rows, lead, sort = 'size') {
  if (!lead) return [];
  const above = {
    size: (r) => Math.abs(r.value) > Math.abs(lead.value),
    up: (r) => r.value > lead.value,
    down: (r) => r.value < lead.value,
  }[sort];
  if (!above) return [];
  return (rows || []).filter((r) => r && r.excluded && finite(r.value) && above(r));
}

// "the 3 rows above it are marked "Possible code change" or "Replaced by a new size"": the tags of the rows the
// headline skips, in the words their labels use. Empty when it skips none.
export function skippedRowsText(skipped) {
  const n = (skipped || []).length;
  if (!n) return '';
  const tags = [...new Set(skipped.map((r) => r.tag).filter(Boolean))].map((t) => `“${t}”`);
  const marked = tags.length ? ` marked ${tags.join(' or ')}` : ' possible code changes';
  return n === 1 ? `the row above it is${marked}` : `the ${n} rows above it are${marked}`;
}

// marts._unranked_side's reason for a Unilever product with no sales row in a period.
export const NO_SALES_NOTE = 'no sales in the range';

// Whether a product's change came from quantity or price (B1), from the served figures of both periods
// (backend/routers/dashboard_range._with_pieces):
//   { kind: 'price', before, now, pct, driver }  sold in both periods: the price per piece in each, its change, and
//        which moved more, the number of pieces or the price, each measured as the size of its now-to-a-year-earlier
//        ratio (its logarithm, so a doubling and a halving count the same). driver: 'quantity' | 'price' | 'both'.
//   { kind: 'no_sale_now' }     no sale this period, some a year earlier: all of the change is quantity.
//   { kind: 'no_sale_before' }  the reverse.
//   { kind: 'returns' }         a period whose returns met or exceeded its sales: no price per piece there.
// null when there is nothing to say (pieces not served, or a side not collected).
export function changeCause(item) {
  if (!item) return null;
  const { pieces, compare_pieces: before, price_per_piece: price, compare_price_per_piece: beforePrice } = item;
  if ([pieces, before, price, beforePrice].every((v) => finite(v) && v > 0)) {
    const q = Math.abs(Math.log(pieces / before));
    const p = Math.abs(Math.log(price / beforePrice));
    return {
      kind: 'price',
      before: beforePrice,
      now: price,
      pct: finite(item.change_price_pct) ? item.change_price_pct : ((price - beforePrice) / beforePrice) * 100,
      driver: q > p ? 'quantity' : p > q ? 'price' : 'both',
    };
  }
  if (pieces === 0 && finite(before) && before > 0 && item.class_note === NO_SALES_NOTE) return { kind: 'no_sale_now' };
  if (before === 0 && finite(pieces) && pieces > 0 && item.compare_class_note === NO_SALES_NOTE) return { kind: 'no_sale_before' };
  if (typeof item.change_price_reason === 'string' && item.change_price_reason.includes('returns')) return { kind: 'returns' };
  return null;
}

// A price per piece in pesos, to the centavo: ₱69.44.
export function pesoPrice(v) {
  if (!finite(v)) return '—';
  return `₱${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// The tag under a product's name: which way it moved and from or to which class (the mockup's class letter on each
// row), or that it sold nothing in that period. Every row joined or left Class A, so the other class is all it adds.
// side: 'entered' or 'left'.
export function moveTag(item, side) {
  if (side === 'entered') {
    if (item?.compare_class) return `Joined from Class ${item.compare_class}`;
    return item?.compare_class_note === NO_SALES_NOTE ? 'Joined · no sale a year earlier' : 'Joined';
  }
  if (item?.class) return `Left for Class ${item.class}`;
  return item?.class_note === NO_SALES_NOTE ? 'Left · no sale this period' : 'Left';
}

// One period's net pieces (sales minus returns) in the headline's "before → now" (2026-12-04): below 0 means returns
// exceeded sales, said in words, since "-18 pcs" sold reads as an error.
export function netPiecesText(v) {
  if (v == null || !finite(Number(v))) return '—';
  const n = Math.round(Number(v));
  return n < 0 ? `returns ${Math.abs(n).toLocaleString()} pcs above sales` : `${n.toLocaleString()} pcs`;
}
