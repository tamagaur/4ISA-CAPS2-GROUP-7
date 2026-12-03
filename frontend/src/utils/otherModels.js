// SKU Forecast's other models (2026-12-03; MAPE 2026-12-04): the text and the lines drawn from GET /forecast's other_models block
// (backend/other_models.py). Stored values only; a missing score says why.
export const SHORT_NAMES = { ma3: 'MA3', tsb: 'TSB', xgb_ma3_avg: 'XGBoost+MA3' };

export const pct1 = (v) => `${(v * 100).toFixed(1)}%`;

// The lines the switch adds: every model this product's history is long enough for.
export const otherModelLines = (block) => (block?.available ? (block.lines || []).filter((l) => l.eligible !== false) : []);
// The models named but not drawn, with the server's words ("not eligible: needs N months").
export const ineligibleLines = (block) => (block?.available ? (block.lines || []).filter((l) => l.eligible === false) : []);

// "MAPE x%"; "MAPE -" where it is not defined; a withheld figure says so.
export const mapeText = (s) => {
  if (!s) return '';
  if (s.mape != null) return `MAPE ${pct1(s.mape)}`;
  return s.accuracy_withheld ? 'MAPE withheld' : 'MAPE -';
};

// "MAPE x% · MASE y"; a score the server withheld or could not compute says so.
export const scoreText = (s, scale) => {
  if (!s) return '';
  const mase = s.mase != null ? `MASE ${s.mase.toFixed(2)}` : (s.accuracy_withheld ? 'MASE withheld'
    : scale == null ? 'MASE - (no sales before the tested months to compare with)' : 'MASE -');
  return `${mapeText(s)} · ${mase}`;
};

// Why a line is short or absent: never a silently missing line.
export const lineNote = (l) => ((l.points || []).length === 0 ? 'not enough history to run in any tested month' : (l.note || null));

// The tested months as { month: value } for one block of points.
export const pointsByMonth = (s) => new Map((s?.points || []).map((p) => [p.month, p.value]));

// The model-against-average card needs both figures over the tested months.
export const comparable = (block) => block?.served?.mape != null && (block.lines || []).find((l) => l.model === 'ma3')?.mape != null;
