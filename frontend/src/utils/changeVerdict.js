// Which way a change went for the reader, from the change and the direction
// that is better for that measure (2026-11-30, adviser 29 Nov: every number
// says "is it good or bad?"). A rise is not good in itself and a fall is not
// bad in itself: more pieces sold is better, more stock above the rule is worse.
//
// change: a signed number (a percent or a count), or null when there is none.
// better: 'up' or 'down', the direction that is better for this measure.
// Returns 'better' | 'worse' | 'same' | null (null: no change to judge, or no
// direction given, so no verdict is drawn).
export function changeTone(change, better) {
  if (typeof change !== 'number' || !Number.isFinite(change)) return null;
  if (better !== 'up' && better !== 'down') return null;
  if (change === 0) return 'same';
  return (change > 0) === (better === 'up') ? 'better' : 'worse';
}

// Days in a 'YYYY-MM' month (day 0 of the next month is this month's last day).
export const daysInMonth = (period) => new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0).getDate();

// Percent change in a month's flow per day (audit AN-2, 2026-12-05): months differ in length, so raw totals made Feb
// against Jan read -9.7% from the three missing days alone. The same sum as backend/dashboard_pieces
// _per_day_change_pct, for the pieces_series months the page compares itself. Null without a positive earlier month.
export function perDayChangePct(now, period, then, thenPeriod) {
  if (typeof now !== 'number' || typeof then !== 'number' || !(then > 0)) return null;
  return ((now / daysInMonth(period)) / (then / daysInMonth(thenPeriod)) - 1) * 100;
}

// The short verdict in words, e.g. "Down on Jan 2026 (worse)". `against` names
// the month or count compared with; the verdict word comes from changeTone.
export function changeVerdict(change, better, against) {
  const tone = changeTone(change, better);
  if (!tone || !against) return null;
  if (tone === 'same') return `Same as ${against}`;
  const direction = change > 0 ? 'Up' : 'Down';
  // A comparison month that already carries a note in brackets keeps one pair: the tone goes before it (2026-12-04,
  // "Down on Jan (...) (better)" read as a double bracket).
  const noted = /^(.*?) (\(.*\))$/.exec(against);
  return noted ? `${direction} on ${noted[1]}, ${tone} ${noted[2]}` : `${direction} on ${against} (${tone})`;
}
