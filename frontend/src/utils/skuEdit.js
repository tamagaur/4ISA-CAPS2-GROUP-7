// A product's category in the Edit SKU modal (2026-12-05): Unilever products only, one of the categories Unilever
// products already have, or Not yet categorised (stored UNCLASSIFIED). No free text and no new categories: the route
// (backend/routers/sku.py category_change) checks the same list.
import { isUncategorised } from './categoryNames.js';

export const UNCATEGORISED_VALUE = 'UNCLASSIFIED';

// What changing it reaches (the readers are listed in STATE.md, 2026-12-05).
export const CATEGORY_REACH_NOTE = 'Changes Category Trends and the category charts straight away. Forecasts and the order plan use it from the '
  + 'next planning run; accuracy by category, after the next data refresh. A later stock-on-hand file that lists this product replaces it.';

export const hasCategoryField = (sku) => sku?.principal === 'unilever' && sku.grain !== 'category';

// The stored value of a row's category; none is UNCLASSIFIED.
export const storedCategory = (sku) => (isUncategorised(sku?.categoryPath) ? UNCATEGORISED_VALUE : sku.categoryPath);

export const categoryOptions = (skus) => [...new Set(
  skus.filter((s) => hasCategoryField(s) && !isUncategorised(s.categoryPath)).map((s) => s.categoryPath),
)].sort();

// The part of PATCH /sku's body for the category: nothing unless it changed.
export const categoryPatch = (previous, updated) => (
  hasCategoryField(previous) && storedCategory(previous) !== storedCategory(updated) ? { category: storedCategory(updated) } : {}
);

// What to say when the answer to PATCH /sku does not hold the category that was sent (a server without this field
// answers 200 and ignores it); null when it does, or none was sent.
export const categoryNotSaved = (payload, saved) => (
  payload.category && saved?.category_path !== payload.category
    ? 'The category was not saved: the server has not been updated to accept it yet. Other changes were saved.'
    : null
);
