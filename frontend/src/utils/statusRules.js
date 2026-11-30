// The stock-status rule in words (2026-11-30, the adviser's consultation of 2026-11-29: "what does critical mean?"),
// shown beside every status label: under the Reorder page's badges, under the ABC page's labels, and on the status
// rules card (components/PagePieces.jsx). The rule itself is backend/stock_status.py's; this only words it.
//
// D3 ("More than needed" = stock above this month's demand + target stock) follows the mockup's default, decided by
// Kelvin on 2026-11-30 pending Audrey (STATE.md).
import { COULD_RUN_OUT, RUNNING_LOW } from '../labels.js';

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

// The line under a Reorder badge (a row of the Reorder page: urgency, stock, forecast, rop = target stock,
// stockNotInCount). A planned row above demand + target names it; a row with no known urgency gets no line.
export const urgencyRuleFor = (row) => (
  row.urgency === 'PLANNED' && !row.stockNotInCount && isMoreThanNeeded(row.stock, row.forecast, row.rop)
    ? `${MORE_THAN_NEEDED} · above demand + target`
    : URGENCY_RULE[row.urgency] || null
);
