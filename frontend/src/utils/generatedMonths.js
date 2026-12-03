// frontend/src/utils/generatedMonths.js: a comparison that rests on a generated month says so (D-P3, Yuan 2026-12-03).
// practice_copy.generated_months (backend/practice_copy.py) lists months whose sales SSM has not sent; a range answer
// carries its own months (start/end) and the months it is compared with (compare_* on /class-changes, prior_* on /yoy).
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthText = (ym) => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

export const generatedInRange = (resp) => {
  const gen = resp?.practice_copy?.generated_months || [];
  const within = (m, a, b) => Boolean(a && b) && m >= a && m <= b;
  return gen.filter((m) => within(m, resp.start_period, resp.end_period)
    || within(m, resp.compare_start_period, resp.compare_end_period)
    || within(m, resp.prior_start_period, resp.prior_end_period));
};

// " Mar 2026 is a generated month (SSM has not sent it), so this comparison rests on generated sales." or ''.
export const generatedMonthsNote = (resp) => {
  const hit = generatedInRange(resp);
  if (hit.length === 0) return '';
  return ` ${hit.map(monthText).join(', ')} ${hit.length === 1 ? 'is a generated month' : 'are generated months'} (SSM has not sent `
    + `${hit.length === 1 ? 'it' : 'them'}), so this comparison rests on generated sales.`;
};

// Short form for a column heading: "Mar 2026 generated" or ''.
export const generatedMonthsShort = (resp) => {
  const hit = generatedInRange(resp);
  return hit.length ? `${hit.map(monthText).join(', ')} generated` : '';
};
