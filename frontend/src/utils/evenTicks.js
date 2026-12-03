// Even axis ticks that include zero (2026-12-04, the forecast-minus-actual bars): one step of 1, 2 or 5 times a power of ten.
export const evenTicks = (values, wanted = 4) => {
  const nums = (values || []).filter((v) => Number.isFinite(v));
  const lo = Math.min(0, ...nums);
  const hi = Math.max(0, ...nums);
  const span = hi - lo || 1;
  const rough = span / wanted;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= rough);
  const first = Math.floor(lo / step);
  const last = Math.ceil(hi / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step || 0);
};

// A tick's words: thousands with one decimal only where the step needs it.
export const tickText = (v) => (Math.abs(v) >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : `${v}`);
