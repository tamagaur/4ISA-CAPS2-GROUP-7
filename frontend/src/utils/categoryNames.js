// Sales with no category (2026-12-05). Not a category: never ranked, headlined or given a trend, listed after every
// category, and named the same way on every page. The count is always the one passed in, never typed here.
export const UNCATEGORISED_NAME = 'Not yet categorised';
export const UNCATEGORISED_TIP = 'These products could not be matched to a category safely and wait for SSM to confirm. '
  + 'They are kept out of the trend ranking.';

// NULL, blank or the stored 'UNCLASSIFIED' (backend/routers/category_trends.py is_uncategorised). A category whose name
// contains "Other" (Other Foods, Other Sauces) is a category like any other.
export const isUncategorised = (name) => ['', 'UNCLASSIFIED'].includes(String(name ?? '').trim().toUpperCase());

export const uncategorisedLabel = (count) => (count == null
  ? UNCATEGORISED_NAME
  : `${UNCATEGORISED_NAME} (${count.toLocaleString('en-US')} ${count === 1 ? 'product' : 'products'})`);

// A Del Monte row of a ranking IS a category (no SKU code). A product with no category is still a product.
export const isUncategorisedRow = (item) => !item.sku_id && isUncategorised(item.category_path);

// A ranked list of categories (GET /dashboard/pareto): the sales with no category go last, with no rank, and the
// categories are numbered among themselves. Classes, shares and the categories' running totals stay the ranking's own. A list
// without that row (every product list) is returned as it came.
export const rankCategoriesOnly = (items) => {
  const other = items.filter(isUncategorisedRow);
  if (!other.length) return items;
  return [
    ...items.filter((i) => !isUncategorisedRow(i)).map((i, n) => ({ ...i, rank: n + 1 })),
    ...other.map((i) => ({ ...i, rank: null, cumulative_share: null, product_name: UNCATEGORISED_NAME })),
  ];
};

// {named: the categories, other: the rows with none}, each in the order given.
export const splitUncategorised = (rows, key) => ({
  named: rows.filter((r) => !isUncategorised(r[key])),
  other: rows.filter((r) => isUncategorised(r[key])),
});
