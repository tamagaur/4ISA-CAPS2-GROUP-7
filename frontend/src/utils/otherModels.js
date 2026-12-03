// SKU Forecast's "Show the other models" (2026-12-03): the text and the lines drawn from GET /forecast's other_models block
// (backend/other_models.py). Stored values only; a missing score says why.
export const OTHER_MODELS_DEFAULT_LABEL = "Model used for this product's history length (MA3 / TSB / XGBoost+MA3)";

const pct1 = (v) => `${(v * 100).toFixed(1)}%`;

// The lines the switch adds: every model except the one chosen by history length (the default line already shows it).
export const otherModelLines = (block) => (block?.available ? (block.lines || []).filter((l) => !l.chosen_by_history) : []);

// "WAPE 17.2% · MASE 0.55"; a score the server withheld or could not compute says so.
export const scoreText = (s, scale) => {
  if (!s) return '';
  const wape = s.wape != null ? `WAPE ${pct1(s.wape)}` : (s.accuracy_withheld ? 'WAPE withheld' : 'WAPE —');
  const mase = s.mase != null ? `MASE ${s.mase.toFixed(2)}` : (s.accuracy_withheld ? 'MASE withheld'
    : scale == null ? 'MASE — (no sales before the tested months to compare with)' : 'MASE —');
  return `${wape} · ${mase}`;
};

// Why a line is short or absent: never a silently missing line.
export const lineNote = (l) => ((l.points || []).length === 0 ? 'not enough history to run in any tested month' : (l.note || null));
