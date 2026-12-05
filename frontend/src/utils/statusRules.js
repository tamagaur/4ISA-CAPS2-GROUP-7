// The stock-status rule in words (2026-11-30, the adviser's consultation of 2026-11-29: "what does critical mean?"),
// shown beside every status label: under the Reorder page's badges, under the ABC page's labels, and on the status
// rules card (components/PagePieces.jsx). The rule itself is backend/stock_status.py's; this only words it.
//
// D3 ("More than needed" = stock above this month's demand + target stock) follows the mockup's default, decided by
// Kelvin on 2026-11-30 pending Audrey (STATE.md).
import { COULD_RUN_OUT, RUNNING_LOW } from '../labels.js';
import { formatMonth } from './formatDate.js';
import { URGENCY_HOVER } from './urgency.js';

// GET /recommendations' urgency, under the Reorder page's badges.
export const URGENCY_RULE = {
  CRITICAL: `${COULD_RUN_OUT} · below safety stock`,
  URGENT: `${RUNNING_LOW} · below target stock`,
  PLANNED: 'At or above target stock',
};

// GET /abc's stock_status, under the ABC page's labels.
export const STOCK_RULE = {
  CRITICAL: 'on hand < safety stock',
  LOW: 'safety stock ≤ on hand < target stock',
  'IN STOCK': 'on hand ≥ target stock',
};

export const MORE_THAN_NEEDED = 'More than needed';

// D3: above this month's demand + target stock, only where all three are known.
export const isMoreThanNeeded = (stock, demand, target) =>
  stock != null && demand != null && target != null && stock > demand + target;

export const NOT_ORDERED = 'Not ordered this cycle';
export const NOT_ORDERED_NO_DEMAND = 'No forecast demand this cycle: not ordered';

const nothingOrdered = (row) => !(Number(row.planQty ?? row.orderQty) > 0);

// Why a row orders nothing, where "at or above target stock" would mislead: the server explains the 0
// (zero_order_reason), or there is no target to be above (target stock 0). null for any other row. 2026-12-05.
export const notOrdered = (row) => {
  if (!nothingOrdered(row)) return null;
  if (row.zeroOrderReason) return { headline: NOT_ORDERED, reason: row.zeroOrderReason };
  if (row.rop !== 0) return null;
  if (row.forecast !== 0) return { headline: NOT_ORDERED, reason: 'Target stock is 0 pieces for this cycle.' };
  const month = row.planningCycleDate ? `${formatMonth(row.planningCycleDate)} ` : '';
  return {
    headline: NOT_ORDERED_NO_DEMAND,
    reason: `The ${month}forecast is 0 pieces, so safety stock and target stock are 0.`,
  };
};

// A planned badge's "at or above target stock" is not said of a row notOrdered() explains, nor of a target of 0.
const noTargetWording = (row) => row.urgency === 'PLANNED' && (row.rop === 0 || notOrdered(row) !== null);

// The pill's hover (utils/urgency.js), with the same exception.
export const urgencyHoverFor = (row) => (
  noTargetWording(row) ? notOrdered(row)?.headline : URGENCY_HOVER[row.urgency]
);

// The line under a Reorder badge (a row of the Reorder page: urgency, stock, forecast, rop = target stock,
// stockNotInCount). A planned row above demand + target names it; a row with no known urgency gets no line.
export const urgencyRuleFor = (row) => {
  if (noTargetWording(row)) return null;
  return row.urgency === 'PLANNED' && !row.stockNotInCount && isMoreThanNeeded(row.stock, row.forecast, row.rop)
    ? `${MORE_THAN_NEEDED} · above demand + target`
    : URGENCY_RULE[row.urgency] || null;
};
