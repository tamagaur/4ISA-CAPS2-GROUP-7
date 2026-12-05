// What the SKU list says where it has a dash (2026-12-05): why a product has no class, which ABC run a stale class comes
// from, and that no category is on file. Words only.
import { formatMonth } from './formatDate.js';
import { UNCATEGORISED_NAME, isUncategorised } from './categoryNames.js';

export const NO_CATEGORY = UNCATEGORISED_NAME;

// GET /sku's category_path. Unilever's UNCLASSIFIED bucket means none is on file.
export const categoryText = (categoryPath) => (isUncategorised(categoryPath) ? NO_CATEGORY : categoryPath);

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

// How a class is shown (2026-12-05), on SKU Management and the ABC page. A Unilever product the latest run did not rank
// had no sales in that run's 12 months: it reads C with the note below, whatever it was classed before. Display only: the
// stored class, the ranked counts, the Pareto check and the plan are not touched. Del Monte rows, and a page that does not
// know the latest run, are left as they are.
export const NO_SALES_NOTE = 'no sales in the last 12 months';

export const shownClass = ({ principal, tier, tierPeriod, currentRun }) => {
  if (principal !== 'unilever' || !currentRun || (tier && tierPeriod === currentRun)) return { cat: tier || null, noSales: false };
  return { cat: 'C', noSales: true };
};

export const noSalesTitle = ({ tier, tierPeriod }) => (
  tier ? `C: ${NO_SALES_NOTE} · last class: ${tier}, ${formatMonth(tierPeriod)}` : `C: ${NO_SALES_NOTE}`
);

// A top seller is a row shown as A: one shown as C for want of sales is not, whatever it was last classed
// (2026-12-05). So the top-seller count and the stock check agree with the Class A tile and the badges.
export const isTopSeller = (row) => row.shownCat === 'A';

// Rows already carrying shownClass(): the class pills' counts, and how the C ones split.
export const classSplit = (rows) => {
  const count = (test) => rows.filter(test).length;
  return {
    A: count((r) => r.cat === 'A'),
    B: count((r) => r.cat === 'B'),
    C: count((r) => r.cat === 'C'),
    rankedC: count((r) => r.cat === 'C' && !r.noSales),
    noSales: count((r) => r.noSales),
  };
};

export const classSplitText = (ranked, noSales) => `C: ${ranked.toLocaleString('en-US')} ranked + ${noSales.toLocaleString('en-US')} no sales`;
