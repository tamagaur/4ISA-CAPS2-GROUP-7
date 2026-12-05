// The tile spark line's months, in order, split where a month is missing (2026-12-05, audit FE-5; components/KpiTiles
// KpiSpark). points: [{ period: 'YYYY-MM', value }]: a null value or a month left out is a gap. Without a period, a
// point's place in the list is its slot, so a null still leaves its gap.
const monthSlot = (p, i) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(p?.period ?? ''));
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : i;
};
export const sparkSegments = (points) => {
  const known = (points || [])
    .map((p, i) => ({ x: monthSlot(p, i), v: p?.value }))
    .filter((p) => typeof p.v === 'number' && Number.isFinite(p.v))
    .sort((a, b) => a.x - b.x);
  const segments = [];
  known.forEach((p, i) => {
    if (i === 0 || p.x - known[i - 1].x > 1) segments.push([]);
    segments[segments.length - 1].push(p);
  });
  return { known, segments };
};
