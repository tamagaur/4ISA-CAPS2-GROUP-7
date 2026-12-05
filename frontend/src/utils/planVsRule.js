// The words of the What to order tab (2026-12-04, Kelvin: "apply all of them and do what is best"), each from served
// figures only. Sir Catubag, 29 Nov: every number answers "of what?" and "is it good or bad?" (principle 3); above SSM's
// 3 weeks is money tied up unless there is a reason for it (A3); the labels' basis is shown (H2).
// 2026-12-05 (audit UI-4, Audrey: option B): the verdicts say only what the card's own figures show. The card compares
// PIECES, so "so more/less money is tied up" is not shown by it (more pieces need not be more pesos) and is dropped until
// the card has a peso side; good or bad stays in the headline's colour (OrderCards tone 'watch'). The why (safety stock)
// stays in the card's "How this is measured", not repeated in the verdict.
import { COULD_RUN_OUT, OUT_OF_STOCK_NOT_COUNTED, RUNNING_LOW, STOCK_STATUS_LABEL } from '../labels.js';

// GET /dashboard policy_comparison.target_vs_rule_pct: positive = the plan's targets hold LESS stock than the rule.
export const ruleDirection = (pct) => {
  if (pct == null || !Number.isFinite(Number(pct))) return null;
  if (Number(pct) > 0) return 'less';
  if (Number(pct) < 0) return 'more';
  return 'same';
};

// The sign dropped; whole numbers from ten up, one decimal below ten (the served value has one).
export const pctText = (pct) => {
  const a = Math.abs(Number(pct));
  return `${a >= 10 ? Math.round(a) : Number(a.toFixed(1))}%`;
};

const productsWord = (n) => `${Number(n).toLocaleString()} ${Number(n) === 1 ? 'product' : 'products'}`;

// The verdict under the headline: good or bad, and where the difference sits. `above`: products whose target is above
// their own 3 weeks (skus_above_rule); `count`: the products compared (sku_count). The products above the rule are the
// ones whose safety stock, which grows with how much their sales swing, takes the target past 3 weeks (the target is
// the sales until the next delivery plus safety stock: backend policy_comparison).
// `weeks`: the rule's weeks as served (policy_comparison.rule_weeks); no default is written in (2026-12-05, audit UI-1).
export const planVsRuleVerdict = ({ pct, above, count, weeks }) => {
  const dir = ruleDirection(pct);
  if (dir == null) return null;
  if (dir === 'same') return 'The same stock as the rule asks.';
  const rest = above != null && count != null ? count - above : null;
  const split = above == null || count == null ? ''
    : above === 0 ? ` No product gets more than ${weeks} weeks.`
      : ` ${above.toLocaleString()} of ${productsWord(count)} get more than ${weeks} weeks.`
        + ` The other ${rest.toLocaleString()} get ${weeks} weeks or less.`;
  return dir === 'more'
    ? `More stock than the rule asks.${split}`
    : `Less stock than the rule asks.${split}`;
};

// One class's line under its bars: "N products · X% more".
export const classLine = (group) => {
  if (!group) return '';
  const dir = ruleDirection(group.target_vs_rule_pct);
  const head = productsWord(group.sku_count ?? 0);
  if (dir == null) return head;
  return dir === 'same' ? `${head} · the same` : `${head} · ${pctText(group.target_vs_rule_pct)} ${dir}`;
};

export const className = (tier) => (tier ? `Class ${tier}` : 'No class');

// A row's status in the words the Summary tile and the ABC page use (labels.js), not the Reorder page's badges: one set
// of words for one rule (H2). The tone colours the row.
export const ORDER_STATUS = {
  // Out of stock outranks every other status (adviser feedback, 2026-11-17; Kelvin, 2026-12-04: "make it say out of
  // stock"), in labels.js's words for a 0 nobody counted (9 Nov: it says so). Keyed apart from the urgencies: the row's
  // stock_not_in_count decides it, whatever its urgency.
  NOT_COUNTED: { label: OUT_OF_STOCK_NOT_COUNTED, tone: 'danger', rule: 'not in the stock count the plan opened on, so read as 0 on hand' },
  CRITICAL: { label: COULD_RUN_OUT, tone: 'danger', rule: 'on hand below safety stock' },
  URGENT: { label: RUNNING_LOW, tone: 'warn', rule: 'at or above safety stock, below target stock' },
  PLANNED: { label: STOCK_STATUS_LABEL['IN STOCK'], tone: null, rule: 'at or above target stock' },
  'NO DATA': { label: 'Stock can’t be read', tone: null, rule: 'no usable pack size' },
};

export const orderStatus = (urgency, notInCount = false) => (
  notInCount ? ORDER_STATUS.NOT_COUNTED : ORDER_STATUS[urgency] || { label: urgency || '—', tone: null, rule: null }
);

// The two sides of the rule (2026-12-04, Kelvin: option 2 "with both"): GET /dashboard policy_comparison.by_rule,
// `above` (target above 3 weeks of the product's own forecast) and `at_or_below`. The plan holds Class A products only,
// so its by_class is one bar; the sides show where the plan puts more stock than the rule and where less, each with its
// safety stock's share of its target, the part that decides which side a product lands on.
export const sideName = (key, weeks) => (key === 'above' ? `More than ${weeks} weeks` : `${weeks} weeks or less`);

// The two lines under a side's bars: "N products · X% more than the rule" and "safety stock Y% of target".
export const sideLines = (group) => {
  if (!group) return [];
  const dir = ruleDirection(group.target_vs_rule_pct);
  const head = productsWord(group.sku_count ?? 0);
  const first = dir == null ? head
    : dir === 'same' ? `${head} · the same as the rule` : `${head} · ${pctText(group.target_vs_rule_pct)} ${dir} than the rule`;
  const share = group.safety_stock_share_pct;
  return share == null ? [first] : [first, `safety stock ${pctText(share)} of target`];
};

// The verdict over the two sides: the direction, the split and each side's safety-stock share, figures only. The why
// (safety stock is the same service factor × the spread of a product's sales over the delivery window,
// analytics/optimization/lp.compute_safety_stock) is in the card's "How this is measured" (2026-12-05, audit UI-4).
export const ruleSidesVerdict = ({ pct, sides, weeks }) => {
  const dir = ruleDirection(pct);
  if (dir == null) return null;
  const head = dir === 'same' ? 'The same stock as the rule asks.'
    : dir === 'more' ? 'More stock than the rule asks.'
      : 'Less stock than the rule asks.';
  const above = (sides || []).find((s) => s.key === 'above');
  const below = (sides || []).find((s) => s.key === 'at_or_below');
  const total = (above?.sku_count ?? 0) + (below?.sku_count ?? 0);
  if (!above) return `${head} No product gets more than ${weeks} weeks.`;
  if (!below) return `${head} Every one of the ${productsWord(total)} gets more than ${weeks} weeks.`;
  const a = above.safety_stock_share_pct;
  const b = below.safety_stock_share_pct;
  const count = `${above.sku_count.toLocaleString()} of ${productsWord(total)} get more than ${weeks} weeks`;
  if (a == null || b == null) {
    return `${head} ${count}. The other ${below.sku_count.toLocaleString()} get ${weeks} weeks or less.`;
  }
  return `${head} ${count}: their safety stock is ${pctText(a)} of their target, against ${pctText(b)} for the other`
    + ` ${below.sku_count.toLocaleString()}, which get ${weeks} weeks or less.`;
};

// The plan's classes when they are fewer than A, B and C (the live plan: Class A only), for the line that says so.
export const missingClassesNote = (byClass, period = null) => {
  const have = (byClass || []).map((g) => g.class).filter(Boolean);
  if (have.length === 0) return null;
  const missing = ['A', 'B', 'C'].filter((t) => !have.includes(t));
  if (missing.length === 0) return null;
  const list = (xs) => (xs.length === 1 ? `Class ${xs[0]}` : `Classes ${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  return `The plan covers ${list(have)} products only${period ? ` (ABC run of ${period})` : ''}: ${list(missing)}`
    + ` ${missing.length === 1 ? 'has' : 'have'} no plan target, so no bars.`;
};
