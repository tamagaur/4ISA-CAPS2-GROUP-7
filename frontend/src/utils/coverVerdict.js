// Weeks of cover against SSM's rule, read the way the card shows it (2026-12-03, Kelvin; the adviser's consultation of
// 2026-11-29: A3 "the goal is to be near the line", above it is overstock and below it can run out; A5 "say whether
// the change is good or bad"). Every reading is on the value as shown, to one decimal, so a month shown as 3.0 weeks
// is never called under a 3-week rule (it was: the ring tested the unrounded 2.9x).

// Weeks to one decimal, as every weeks figure on the Dashboard is shown.
export const roundWeeks = (v) => Math.round(v * 10) / 10;

// 'above' | 'below' | 'on' the rule; null when either side is missing.
export const coverStatus = (cover, rule) => {
  if (cover == null || rule == null || !Number.isFinite(cover)) return null;
  const shown = roundWeeks(cover);
  if (shown > rule) return 'above';
  if (shown < rule) return 'below';
  return 'on';
};

// How far the shown value sits from the rule, in weeks (always >= 0).
export const weeksFromRule = (cover, rule) => (
  cover == null || rule == null ? null : roundWeeks(Math.abs(roundWeeks(cover) - rule))
);

// One month against an earlier one: the change in weeks, and whether it moved toward the rule (`closer`, better),
// away from it (`further`, worse), stayed put (`same`), or crossed to the other side at the same distance (`as_far`).
export const coverChange = (now, then, rule) => {
  if (now == null || then == null || rule == null) return null;
  const n = roundWeeks(now);
  const t = roundWeeks(then);
  const delta = roundWeeks(n - t);
  const gapNow = roundWeeks(Math.abs(n - rule));
  const gapThen = roundWeeks(Math.abs(t - rule));
  let direction = 'further';
  if (delta === 0) direction = 'same';
  else if (gapNow === gapThen) direction = 'as_far';
  else if (gapNow < gapThen) direction = 'closer';
  return { now: n, then: t, delta, direction };
};

// The words for a change's direction: good or bad, said plainly.
export const CHANGE_WORDS = {
  closer: 'better: closer to the rule',
  further: 'worse: further from the rule',
  same: 'no change',
  as_far: 'as far from the rule, on the other side',
};

// 'YYYY-MM' moved back `n` months.
export const monthsBack = (period, n) => {
  const y = Number(String(period).slice(0, 4));
  const m = Number(String(period).slice(5, 7));
  const o = y * 12 + (m - 1) - n;
  return `${Math.floor(o / 12)}-${String((o % 12) + 1).padStart(2, '0')}`;
};
