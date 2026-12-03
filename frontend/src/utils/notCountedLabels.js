// The Summary's "Could run out" pill (2026-12-04): how many of the products that could run out are missing from the
// stock count (GET /dashboard plan_gaps.could_run_out: not_in_count of products). The count is a part of that tile's
// products, never every plan product missing from the count.
const n = (v) => Number(v).toLocaleString('en-US');

export const couldRunOutNotCountedPill = (notInCount, couldRunOut) => (notInCount > 0 && couldRunOut > 0
  ? `${n(notInCount)} of the ${n(couldRunOut)} that could run out ${notInCount === 1 ? 'is' : 'are'} not in the stock count`
  : null);
