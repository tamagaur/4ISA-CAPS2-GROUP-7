// Dec 7 #1.11 (Sir Catubag: "Kung could run out siya, pwede nyo malagay ilang days… dun sa out of stock naman… yung number of
// days na wala na siya. Or hindi siya ma-picture out."): the short line under the orders card's Status column
// (OrderCards.jsx), from Kelvin's GET /stock-days (backend/stock_days.py). Could run out: its days_left, whole days rounded
// down (0 = under a day). Out of stock: the last count that had stock, never a number of days (counts are monthly).
// Text from served figures only; `reasons` is the route's own code-to-text map, for the hover.
export const stockDayText = (item) => {
  if (!item) return null;
  if (item.status === 'out_of_stock') return item.out_of_stock_since?.label ?? 'no stock count on record shows it above 0';
  if (item.status !== 'could_run_out') return null;
  if (item.days_left == null) return 'days left: not worked out';
  if (item.days_left === 0) return 'under 1 day left';
  return `${item.days_left.toLocaleString('en-US')} ${item.days_left === 1 ? 'day' : 'days'} left`;
};

export const stockDayWhy = (item, reasons = null) => {
  if (!item) return undefined;
  const code = item.status === 'out_of_stock' ? item.out_of_stock_since_reason || item.days_left_reason : item.days_left_reason;
  if (code && reasons?.[code]) return reasons[code];
  if (item.status === 'could_run_out') return 'Days left = stock on hand ÷ (the plan month’s forecast ÷ days in that month), rounded down.';
  if (item.status === 'out_of_stock') return 'Stock is counted once a month, so there is no stock-out date and no number of days: this is the last count that had the product above 0.';
  return undefined;
};
