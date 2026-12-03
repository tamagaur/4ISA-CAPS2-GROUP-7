// F6 / D-P1 (Kelvin, 2026-12-04): the Act now count, worded the same on the Summary and on Reorder Recommendations. From the
// served groups only (backend/act_now.py act_now_groups): below target + not in the stock count = the plan's products waiting for
// a decision; + the top sellers outside the plan to check by hand = everything to act on.
const n = (v) => Number(v).toLocaleString('en-US');

export const actNowSentence = ({ belowTarget, notCounted, outside = 0 }) => {
  if (belowTarget == null || notCounted == null) return null;
  const inPlan = belowTarget + notCounted;
  const head = `${n(belowTarget)} below target + ${n(notCounted)} not in the stock count = ${n(inPlan)} waiting for a decision`;
  return outside > 0 ? `${head}, + ${n(outside)} outside the plan = ${n(inPlan + outside)}` : head;
};
