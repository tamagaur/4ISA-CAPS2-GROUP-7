// What the SKU list says where it has a dash (2026-12-05): why a product has no class, which ABC run a stale class comes
// from, and that no category is on file. Words only.
import { formatMonth } from './formatDate.js';

export const NO_CATEGORY = 'No category on file';

// GET /sku's category_path. Unilever's UNCLASSIFIED bucket means none is on file.
export const categoryText = (categoryPath) => (categoryPath && categoryPath !== 'UNCLASSIFIED' ? categoryPath : NO_CATEGORY);

// A product no ABC run has ranked. For Unilever that is a product with no sales in the ranking window; Del Monte is
// ranked by category, so its item codes are never ranked one by one, whatever they sold.
export const noClassTitle = ({ principal, grain }) => {
  if (principal === 'unilever') return 'Not classified: no sales in the last 12 months';
  return grain === 'category'
    ? 'Not classified: no ABC run has ranked this category'
    : 'Not classified: Del Monte is ranked by category, not by item code';
};

// The "stale" chip: the run the class comes from, against the principal's latest run.
export const staleClassTitle = ({ cat, catPeriod }, latestRun) => (
  `Class ${cat} comes from the ${formatMonth(catPeriod)} ABC run; the ${formatMonth(latestRun)} run does not rank this product.`
);
