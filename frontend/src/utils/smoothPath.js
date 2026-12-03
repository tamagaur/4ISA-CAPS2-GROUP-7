// The one line shape for hand-drawn SVG lines (2026-11-30: "make the line
// graphs smooth, all the same, like Category Trends"). It is d3-shape's
// curveMonotoneX, the curve Recharts draws for type="monotone", so a sparkline
// in a tile bends exactly like the charts beside it. Monotone: the curve never
// overshoots a point, so it never invents a peak or a dip between two months.
//
// points: [[x, y], ...] in drawing order (x increasing). Returns an SVG path
// `d`; '' for no points.

const sign = (v) => (v < 0 ? -1 : 1);

// d3 slope3: the tangent at the middle of three points.
function slope3(x0, y0, x1, y1, x2, y2) {
  const h0 = x1 - x0;
  const h1 = x2 - x1;
  const s0 = (y1 - y0) / (h0 || (h1 < 0 && -0));
  const s1 = (y2 - y1) / (h1 || (h0 < 0 && -0));
  const p = (s0 * h1 + s1 * h0) / (h0 + h1);
  return (sign(s0) + sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0;
}

// d3 slope2: the tangent at an end, from its neighbour's tangent t.
function slope2(x0, y0, x1, y1, t) {
  const h = x1 - x0;
  return h ? ((3 * (y1 - y0)) / h - t) / 2 : t;
}

const fmt = (v) => Number(v.toFixed(2));

export function smoothPath(points) {
  const pts = (points || []).filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]));
  const n = pts.length;
  if (n === 0) return '';
  const [[fx, fy]] = pts;
  if (n === 1) return `M${fmt(fx)},${fmt(fy)}`;
  if (n === 2) return `M${fmt(fx)},${fmt(fy)}L${fmt(pts[1][0])},${fmt(pts[1][1])}`;
  const t = new Array(n);
  for (let i = 1; i < n - 1; i += 1) {
    t[i] = slope3(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }
  t[0] = slope2(pts[0][0], pts[0][1], pts[1][0], pts[1][1], t[1]);
  t[n - 1] = slope2(pts[n - 1][0], pts[n - 1][1], pts[n - 2][0], pts[n - 2][1], t[n - 2]);
  let d = `M${fmt(fx)},${fmt(fy)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = (x1 - x0) / 3;
    d += `C${fmt(x0 + dx)},${fmt(y0 + dx * t[i])},${fmt(x1 - dx)},${fmt(y1 - dx * t[i + 1])},${fmt(x1)},${fmt(y1)}`;
  }
  return d;
}

// Straight segments through the same points (2026-12-03, Kelvin's brief: straight lines, as the charts now are,
// ui/lineDesign LINE_TYPE). The tiles' sparklines, the highlight trend and the ABC concentration curve use this.
export function straightPath(points) {
  const pts = (points || []).filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]));
  return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${fmt(x)},${fmt(y)}`).join('');
}

// "x1,y1 x2,y2 ..." (an SVG polyline's points) as [[x, y], ...].
export const parsePoints = (text) => String(text || '')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .map((pair) => pair.split(',').map(Number));
