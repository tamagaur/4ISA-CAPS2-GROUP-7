// GET /dashboard portfolio_forecast.tested (backend/forecast_tested.py, 2026-12-03): the Forecast card's forecast against what
// sold over its tested months. Text and rows only; every figure is served. No miss percentage is computed here.
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (ym) => (ym ? `${NAMES[Number(String(ym).slice(5, 7)) - 1]} ${String(ym).slice(0, 4)}` : '');

// Dec 7 #1.7 (Sir Catubag: "Where's the peso?… para alam nila kung ilang pieces versus magkano"): the same months in pieces
// or in pesos. Pesos are Kelvin's GET /forecast-pesos (backend/forecast_pesos.py: selling price, VAT-inclusive, each
// product-month at its own recorded price), read through pesosView below.
const UNITS = {
  pieces: { f: 'forecast_pieces', a: 'actual_pieces', n: 'products_scored', fmt: (v) => `${Math.round(v).toLocaleString('en-US')} pcs` },
  pesos: { f: 'forecast_pesos', a: 'actual_pesos', n: 'products_priced', fmt: (v) => `₱${Math.round(v).toLocaleString('en-US')}` },
};
export const unitOf = (unit) => UNITS[unit] || UNITS.pieces;
// GET /forecast-pesos's months in the chart's shape: products_priced = the products scored less those with no price, and
// the card's product count from portfolio_forecast.tested, so the coverage note reads the same way in both units.
export const pesosView = (forecastPesos, tested) => (forecastPesos?.available ? {
  available: true,
  months: (forecastPesos.months || []).map((m) => ({
    ...m,
    products_priced: (m.products_scored ?? 0) - (m.products_without_price ?? 0),
    products_in_card: tested?.products_in_card ?? m.products_scored,
  })),
} : { available: false, months: [] });
const monthsIn = (tested, unit) => {
  const { f, a } = unitOf(unit);
  return (tested?.available ? tested.months : []).filter((m) => m[f] != null && m[a] != null);
};

// Chart rows: the gap between forecast and actual as a [low, high] band. A month with no figure in the unit is left out.
export const testedRows = (tested, unit = 'pieces') => {
  const { f, a } = unitOf(unit);
  return monthsIn(tested, unit).map((m) => ({
    ...m,
    label: monthName(m.month),
    gap: [Math.min(m[f], m[a]), Math.max(m[f], m[a])],
  }));
};

// Dec 7 #1.7 (Sir Catubag: "yung area doon sa shortage mo make it pink… pag nasa baba light green"): the gap split in
// two, potential shortage (sold more than forecast) and surplus (forecast above sales), on a numeric month axis (x = the
// month's position). Where the two lines cross between two months, a point is added at the crossing so each shade
// ends exactly there; it lies on both straight lines, so the lines are drawn as before. Crossing points carry
// `crossing: true` and no month, and the hover skips them.
export const testedShading = (rows, unit = 'pieces') => {
  const { f, a } = unitOf(unit);
  const out = [];
  const shade = (forecast, actual) => ({
    shortage: actual >= forecast ? [forecast, actual] : null,
    surplus: forecast >= actual ? [actual, forecast] : null,
  });
  rows.forEach((m, i) => {
    if (i > 0) {
      const p = rows[i - 1];
      const d0 = p[a] - p[f];
      const d1 = m[a] - m[f];
      if (d0 * d1 < 0) {
        const t = d0 / (d0 - d1);
        const v = p[f] + t * (m[f] - p[f]);
        out.push({ x: i - 1 + t, crossing: true, [f]: v, [a]: v, shortage: [v, v], surplus: [v, v] });
      }
    }
    out.push({ ...m, x: i, ...shade(m[f], m[a]) });
  });
  return out;
};

// "Forecast above sales in A of N months, below in B · largest miss −X pcs (month)".
export const testedStrip = (tested, unit = 'pieces') => {
  const { f, a, fmt } = unitOf(unit);
  const months = monthsIn(tested, unit);
  if (!months.length) return null;
  const miss = (m) => m[f] - m[a];
  const above = months.filter((m) => miss(m) > 0).length;
  const below = months.filter((m) => miss(m) < 0).length;
  const worst = months.reduce((w, m) => (Math.abs(miss(m)) > Math.abs(miss(w)) ? m : w), months[0]);
  const sign = miss(worst) > 0 ? '+' : miss(worst) < 0 ? '−' : '';
  return `Forecast above sales in ${above} of ${months.length} months, below in ${below} · largest miss ${sign}`
    + `${fmt(Math.abs(miss(worst)))} (${monthName(worst.month)})`;
};

// "K of N had a past forecast that month", only where fewer than the card's products did.
export const coverageNote = (m, unit = 'pieces') => {
  const { n } = unitOf(unit);
  if (!m || !(m[n] < m.products_in_card)) return null;
  return `${m[n].toLocaleString('en-US')} of ${m.products_in_card.toLocaleString('en-US')} had a past forecast`
    + `${unit === 'pesos' ? ' and a selling price' : ''} that month`;
};
