// The adviser's test for the pesos chart (Sir Catubag, consultation of 2026-11-29, 35:13–38:36): sales value and
// inventory value of the same month side by side; sales above inventory value is good ("you are generating revenue…
// nabibenta mo siya, nako-convert mo siya"); inventory value above sales is money that is not producing revenue (25:48).
// His own limit (38:23): it says the stock is turning into sales, not that the allocation is right; that is the
// pieces chart against SSM's rule. Sales are at selling price and stock at last purchase price, so this judges the
// direction only, never the gap as profit.
//
// A month is judged only on SSM's own figures: no verdict when the sales are generated (D-P3) or sample data, when the
// stock count is flagged or partial, or when either figure is missing. Each such month says why instead.
//
// month: { sales, stock, salesGenerated, salesSynthetic, stockFlagged, stockPartial }
// Returns { tone: 'good' | 'bad' | 'same' | null, text }.
export function salesStockVerdict(month) {
  const m = month || {};
  if (m.salesGenerated) return { tone: null, text: 'generated' };
  if (m.salesSynthetic) return { tone: null, text: 'sample data' };
  if (typeof m.sales !== 'number' || !(m.sales > 0)) return { tone: null, text: 'no sales' };
  if (typeof m.stock !== 'number' || !(m.stock > 0)) return { tone: null, text: 'no count' };
  if (m.stockFlagged) return { tone: null, text: 'count flagged' };
  if (m.stockPartial) return { tone: null, text: 'partial count' };
  if (m.sales === m.stock) return { tone: 'same', text: 'even' };
  return m.sales > m.stock ? { tone: 'good', text: 'good' } : { tone: 'bad', text: 'bad' };
}

// The words for a judged month, e.g. "sales ₱37.2M above inventory value ₱24.3M: good, stock is turning into sales".
// `format` is the page's peso formatter. Null when the month has no verdict.
export function salesStockSentence(month, format) {
  const v = salesStockVerdict(month);
  if (!v.tone) return null;
  const s = format(month.sales);
  const i = format(month.stock);
  if (v.tone === 'same') return `sales ${s} equal to inventory value ${i}`;
  return v.tone === 'good'
    ? `sales ${s} above inventory value ${i}: good, stock is turning into sales`
    : `inventory value ${i} above sales ${s}: bad, money tied up in stock`;
}
