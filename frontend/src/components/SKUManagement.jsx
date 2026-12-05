import React, { useState, useMemo, useRef, useEffect } from 'react';
import { KpiTile } from './KpiTiles';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { Plus, Search, Clock, X, RotateCcw, Tag, Layers, Filter, List, Info, FolderTree, Lock } from 'lucide-react';
import PageHeader from './ui/PageHeader';
import { ClassBadge } from './ui/StatusBadge';
import AddSKUModal from './AddSKUModal';
import { useToast } from './ToastProvider';
import ViewSKUModal from './ViewSKUModal';
import { categoryNotSaved, categoryOptions, categoryPatch } from '../utils/skuEdit';
import EditSKUModal from './EditSKUModal';
import { getSKUs, createSKU, updateSKU } from '../api/sku';
import { usePermissions } from '../permissions/context';
import { P } from '../permissions/keys';
import { formatUnits } from '../utils/formatNumber';
import { formatDate, formatMonth } from '../utils/formatDate';
import { labelForPrincipal } from '../principals';
import { createLatestOnly } from '../utils/latestOnly';
import Pagination from './Pagination';
import ProductName from './ProductName';
import { LoadingStatus, SkeletonLine, SkeletonStatCards, SkeletonTable } from './Skeleton';
import LoadError, { describeLoadError } from './ui/LoadError';
import SlowLoadNotice from './ui/SlowLoadNotice';
import TierBasisLabel, { currentPeriodFor, isStaleTier, latestPeriod, tierBasisText } from './TierBasisLabel';
import TopSellersByPeriod from './TopSellersByPeriod';
import { isPreRegroupDelMonte } from '../utils/abcMonth';
import {
  NO_SALES_NOTE, categoryText, classSplit, classSplitText, noClassTitle, noSalesTitle, shownClass, staleClassTitle,
} from '../utils/skuLabels';
import { UNCATEGORISED_TIP, isUncategorised, uncategorisedLabel } from '../utils/categoryNames';
import './SKUManagement.css';
import { localeOrDash } from '../utils/formatNumber';

// Product names render verbatim. A helper used to pull a pack size out onto
// a second line, but its pattern only matched sizes after a space or
// bracket ("…40(6+1)65G" split, "…12X2X135ML" didn't), so a few rows got
// an odd "(65G)" line while most identical-looking names didn't.

// Brand filter sentinels. <select> values are strings, so "no brand" needs a
// literal that cannot collide with a real brand — hence the underscores.
// Both are excluded before the brand list is handed to AddSKUModal, which
// offers it as values to ASSIGN; neither is a brand anyone can pick.
const ALL_BRANDS = 'All Brands';
const NO_BRAND = '__NO_BRAND__';
// Category filter sentinel for SKUs with no ABC tier in any run (never
// ranked: no sales in any classified month). Same underscore convention.
const NOT_CLASSIFIED = '__NOT_CLASSIFIED__';
// Class filter sentinel for Del Monte's old sub-categories, last ranked
// before the Jan 2025 regrouping (2026-10-22). They keep their old class in
// the table but are left out of Class A/B/C, as the ABC page leaves them out.
const PRE_REGROUP = '__PRE_REGROUP__';

// ?category= from Category Trends: a product's category_path, matched exactly,
// or Category Trends' own bucket for Unilever products with no category
// (backend/routers/category_trends.py: COALESCE(category_path, 'UNCLASSIFIED')),
// matched the same way so the link lists the products that row counts.
const UNCLASSIFIED_CATEGORY = 'UNCLASSIFIED';
const inProductCategory = (sku, category) => (category === UNCLASSIFIED_CATEGORY
  ? sku.principal === 'unilever' && (!sku.categoryPath || sku.categoryPath === UNCLASSIFIED_CATEGORY)
  : sku.categoryPath === category);
const productCategoryLabel = (category, count) => (category === UNCLASSIFIED_CATEGORY ? uncategorisedLabel(count) : category);

// A case count, which can be fractional (loose pieces): "12.75 cases".
const casesText = (n) => `${Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })} cases`;

// The code shown under a product's name. A Del Monte sell-out category has
// no SKU code (its sku_id is the category path, DEC-03), so its name — the
// category — stands alone. Recently-viewed rows saved before `grain` was
// mapped have none and keep their code.
const codeOf = (sku) => (sku.grain === 'category' ? null : sku.code);
// The product master's status in words, as GET /sku sends it ('ACTIVE' → 'Active').
const statusWord = (status) => {
  const text = String(status).toLowerCase();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

const SKUManagement = () => {
  // Shared principal scope (Topbar's segmented control) — the SKU list
  // reloads whenever it changes, via loadSKUs' effect dep below.
  const { principal } = useOutletContext() || {};
  // Adding and editing SKUs needs sku.edit (Kelvin's permissions proposal;
  // the backend checks POST/PATCH /sku). Without it the list is read-only.
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission(P.SKU_EDIT);
  // The detail window links to the product's forecast and, when the plan
  // covers it, its order recommendation.
  const navigate = useNavigate();
  const [rawItems, setRawItems] = useState([]);
  // When each principal's stock was counted and which LP plan the target
  // stock comes from (GET /sku, 2026-10-03). The Technical Adviser asked
  // every stock figure to state its count date: the file filed as "Mar
  // 2026" was counted on 6 Apr 2026. planCycle is null without lp.view.
  const [stockCountDates, setStockCountDates] = useState({});
  // The MONTH of each principal's latest count (GET /sku's
  // stock_count_periods, 2026-10-21). Del Monte has a month but no day: its
  // stored day is a placeholder, so the backend withholds it (audit FE-5).
  const [stockCountPeriods, setStockCountPeriods] = useState({});
  const [planCycle, setPlanCycle] = useState(null);
  // Each principal's latest ABC run (GET /sku's tier_a_periods).
  const [tierAPeriods, setTierAPeriods] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Every load is tagged with the next number in this counter, and only the response
  // whose tag is still the latest may touch state. A principal switch (or a reload after
  // an edit) therefore makes every older in-flight response unusable however late it
  // lands (FE-2: the previous principal's SKUs used to overwrite the new list). The effect
  // cleanup bumps the counter too, so a response arriving after unmount is dropped.
  const latestLoad = useRef(createLatestOnly());

  const loadSKUs = () => {
    const tag = latestLoad.current.start();
    const isCurrent = () => latestLoad.current.isCurrent(tag);
    setLoading(true);
    setError(null);
    return getSKUs({ principal })
      .then((res) => {
        if (!isCurrent()) return;
        setRawItems(res.items || []);
        setStockCountDates(res.stock_count_dates || {});
        setStockCountPeriods(res.stock_count_periods || {});
        setPlanCycle(res.planning_cycle_date ?? null);
        setTierAPeriods(res.tier_a_periods || {});
      })
      .catch((err) => {
        if (!isCurrent()) return;
        setError(describeLoadError(err));
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  };

  useEffect(() => {
    loadSKUs();
    const gate = latestLoad.current;
    return () => gate.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [principal]);

  // Map API shape -> the row shape the rest of this page renders.
  const skus = useMemo(
    () => {
      // Each principal's latest ranking: GET /sku's tier_a_periods, else the newest one among its rows.
      const newest = rawItems.reduce((acc, i) => {
        if (i.tier_period && !(acc[i.principal] >= i.tier_period)) acc[i.principal] = i.tier_period;
        return acc;
      }, {});
      return rawItems.map((item) => {
        // What the Class column shows (utils/skuLabels.js shownClass): `cat` below stays the class as stored.
        const shown = shownClass({
          principal: item.principal, tier: item.tier, tierPeriod: item.tier_period,
          currentRun: currentPeriodFor(item.principal, tierAPeriods, newest[item.principal]),
        });
        return {
        shownCat: shown.cat,
        noSales: shown.noSales,
        id: item.product_key,
        code: item.sku_id,
        principal: item.principal,
        // 'sku' (an item code) or 'category' (a Del Monte sell-out category).
        grain: item.grain,
        // Real Product_Dimension.brand. This used to be hardcoded 'Unilever'
        // — the principal, not a brand — and because the edit flow sends
        // brand back on save, any edit would have overwritten a real brand
        // with 'Unilever'.
        //
        // Trimmed, so a whitespace-padded value doesn't become its own entry
        // in the filter list alongside the clean one. Internal spacing is
        // left alone: 'False  (10)' really is stored with two spaces, and
        // collapsing it here would render a value that matches no row.
        //
        // Coverage is per principal, not uniform: every Unilever SKU has a
        // brand, while Del Monte has almost none (see the no-brand card).
        brand: (item.brand || '').trim() || null,
        // A Del Monte category's name is its path when it has no other; a
        // product with no name shows its code alone (ProductName's fallback).
        product: item.product_name || (item.grain === 'category' ? item.sku_id : ''),
        cat: item.tier,
        // The period `cat` was computed in. A tier is the SKU's LAST KNOWN
        // classification, so this is what says whether it is current.
        catPeriod: item.tier_period,
        // A Del Monte sub-category last ranked before the Jan 2025
        // regrouping: it no longer exists as a series, so GET /abc leaves it
        // out and this page keeps it out of its class counts too (Technical
        // Adviser, 2 Oct 2026: the same thing gives the same number on every
        // page; 2026-10-22).
        preRegroup: isPreRegroupDelMonte(item.principal, item.tier_period),
        // The product category, for the ?category= link from Category
        // Trends. GET /sku sends category_path (Product_Dimension.category_path,
        // backend/routers/sku.py): set on every Unilever SKU, null on Del
        // Monte's item codes (no product-level sales). A Del Monte category
        // row's sku_id IS its path (DEC-03), hence the fallback.
        categoryPath: item.category_path ?? (item.grain === 'category' ? item.sku_id : null),
        leadTime: item.lead_time_days != null ? `${item.lead_time_days} days` : null,
        leadTimeDays: item.lead_time_days,
        reorderPt: item.reorder_point,
        status: item.status,
        currentStock: item.current_stock,
        currentStockCases: item.current_stock_cases,
        // The day this product's principal's latest stock was counted.
        stockCountDate: item.stock_count_date ?? null,
        // Its month ('YYYY-MM'), for a principal with no count day (Del Monte).
        stockCountPeriod: item.stock_count_period ?? null,
        // The LP cycle the target stock comes from (same for every row).
        planCycle,
        unitPrice: item.unit_price,
        unitCost: item.unit_cost,
        notes: item.notes,
        };
      });
    },
    [rawItems, planCycle, tierAPeriods]
  );

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [selectedSKU, setSelectedSKU] = useState(null);
  const [editingSKU, setEditingSKU] = useState(null);

  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState(ALL_BRANDS);
  const [categoryFilter, setCategoryFilter] = useState('All');
  // ?category=<category_path> (Category Trends links here, 2026-10-22): the
  // product category, matched exactly. Lives in the URL so the link, the
  // chip and Clear all agree; clearing it removes the param.
  const [searchParams, setSearchParams] = useSearchParams();
  const productCategory = searchParams.get('category') || null;
  const clearProductCategory = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    setSearchParams(next, { replace: true });
  };

  // Combobox & Highlight State
  const [isComboboxOpen, setIsComboboxOpen] = useState(false);
  const [highlightedSKUId, setHighlightedSKUId] = useState(null);
  const comboboxRef = useRef(null);

  // Persistent Recently Viewed SKUs (max 5)
  const [recentlyViewedSKUs, setRecentlyViewedSKUs] = useState(() => {
    try {
      const saved = localStorage.getItem('san2_recent_sku_views');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Handle click outside combobox to close dropdown
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target)) {
        setIsComboboxOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Distinct brands for the filter, sorted case-insensitively so the list
  // reads alphabetically instead of putting every lowercase entry after Z.
  //
  // A "(No brand)" entry is offered whenever the loaded scope actually has
  // rows without one, because the summary card counts those rows and they
  // were otherwise unreachable — the card claimed thousands were missing a
  // brand and no filter could show you which.
  //
  // Values are deliberately NOT screened for plausibility. The column
  // currently holds Del Monte category names ('DAIRY', 'KETCHUPS') and 12
  // corrupt 'False (n)' entries from a bad cell in the source sheet.
  // Dropping them here would hide a data defect while the same values stayed
  // visible in the table and the edit modal, with no way left to find them.
  const brands = useMemo(() => {
    const distinct = [...new Set(skus.map(s => s.brand).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const hasUnbranded = skus.some(s => !s.brand);
    return [ALL_BRANDS, ...(hasUnbranded ? [NO_BRAND] : []), ...distinct];
  }, [skus]);

  // Drop a brand selection that the currently loaded scope has no option
  // for. Switching principal swaps the whole brand list, so a filter left
  // on e.g. REXONA (Unilever) under Del Monte would sit in a <select> whose
  // options no longer contain it — the control renders blank while the
  // table silently shows nothing. Guarded on a non-empty list so a failed
  // or in-flight reload never clears a valid selection.
  useEffect(() => {
    if (skus.length === 0) return;
    if (!brands.includes(brandFilter)) setBrandFilter(ALL_BRANDS);
  }, [brands, brandFilter, skus.length]);

  const filteredSKUs = useMemo(() => {
    return skus.filter(sku => {
      const matchesSearch = searchQuery === '' ||
        sku.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        sku.product.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (sku.brand || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesBrand =
        brandFilter === ALL_BRANDS ||
        (brandFilter === NO_BRAND ? !sku.brand : sku.brand === brandFilter);
      const matchesCategory =
        categoryFilter === 'All' ||
        (categoryFilter === NOT_CLASSIFIED ? !sku.shownCat
          : categoryFilter === PRE_REGROUP ? sku.preRegroup
            : sku.shownCat === categoryFilter && !sku.preRegroup);
      const matchesProductCategory = !productCategory || inProductCategory(sku, productCategory);
      return matchesSearch && matchesBrand && matchesCategory && matchesProductCategory;
    });
  }, [skus, searchQuery, brandFilter, categoryFilter, productCategory]);

  // Pagination. The SKU master runs 2,000+ rows and this page renders the
  // whole table — unpaginated it built every row into the DOM at once, which
  // is slow to render and impossible to scan. Mirrors the pagination
  // ABCClassification.jsx already added over the same corpus, so the two
  // SKU tables behave the same way.
  const PAGE_SIZE_OPTIONS = [25, 50, 100];
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(filteredSKUs.length / pageSize));
  // Clamped rather than stored, so narrowing the filters while on a high page
  // number can't strand the user on an empty page.
  const safeCurrentPage = Math.min(currentPage, totalPages);

  // Any filter/search change puts the user back on page 1 — staying on page 7
  // of a result set that just shrank to 2 pages shows nothing.
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, brandFilter, categoryFilter, productCategory, pageSize]);

  const pagedSKUs = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredSKUs.slice(start, start + pageSize);
  }, [filteredSKUs, safeCurrentPage, pageSize]);

  // Summary cards show counts that can actually vary and mean something. The
  // old Active/Disabled pair (and matching tabs) could never change: every SKU
  // is ACTIVE in Product_Dimension and PATCH /sku doesn't write status yet.
  const totalSKUs = skus.length;
  // Del Monte's old sub-categories are left out (see preRegroup), so this is
  // the ABC page's Class A for the same runs.
  const categoryASKUs = skus.filter(s => s.shownCat === 'A' && !s.preRegroup).length;
  const preRegroupA = skus.filter(s => s.cat === 'A' && s.preRegroup).length;
  // The same count split by principal, so the card says what the one number is made of
  // (Unilever SKUs and Del Monte categories are different things; 2026-11-18).
  const categoryAByPrincipal = skus.reduce((acc, s) => {
    if (s.shownCat === 'A' && !s.preRegroup) acc[s.principal] = (acc[s.principal] || 0) + 1;
    return acc;
  }, {});
  const categoryAParts = Object.entries(categoryAByPrincipal).map(([p, n]) => `${localeOrDash(n)} ${labelForPrincipal(p)} ${p === 'delmonte' ? (n === 1 ? 'category' : 'categories') : 'SKUs'}`).join(' + ');
  const preRegroupRows = skus.filter(s => s.preRegroup).length;

  // Each principal's newest classification period — its current ABC run.
  // Anything older is a carried-forward tier from a month the SKU last had
  // sales in, which the table marks so a stale category is never read as a
  // fresh one. Per principal: Unilever's run is 2026-02 and Del Monte's
  // 2025-12, so one latest month across both marked every Del Monte tier
  // "carried forward, no sales since" under All principals.
  const latestCatPeriodByPrincipal = useMemo(
    () => skus.reduce((acc, s) => {
      if (s.catPeriod && !(acc[s.principal] >= s.catPeriod)) acc[s.principal] = s.catPeriod;
      return acc;
    }, {}),
    [skus]
  );
  const isCurrentTier = (s) => s.catPeriod === currentPeriodFor(s.principal, tierAPeriods, latestCatPeriodByPrincipal[s.principal]);
  // Carried forward and more than 6 months behind the newest run: marked stale. Display only.
  const isStaleCat = (s) => !!s.catPeriod && !isCurrentTier(s)
    && isStaleTier(s.catPeriod, latestPeriod(tierAPeriods, latestCatPeriodByPrincipal[s.principal]));
  // Category A's own carried-forward count — the card used to print every
  // tier's (821 of them, 20 of which are A). (as of 2026-09-29)
  const categoryACarried = skus.filter(s => s.shownCat === 'A' && !s.preRegroup && s.catPeriod && !isCurrentTier(s)).length;
  const noBrandSKUs = skus.filter(s => !s.brand).length;
  // Del Monte's product master mixes item codes with sell-out categories
  // (DEC-03). Categories carry no brand, and item codes are never ranked one
  // by one (Del Monte is ranked by category), so the cards count them apart.
  const categoryRows = skus.filter(s => s.grain === 'category').length;
  const unrankedDelMonteItems = skus.filter(s => !s.cat && s.principal === 'delmonte' && s.grain !== 'category').length;
  // No tier in ANY run up to the latest one — not a stale tier, an absent
  // one. Shown as its own count (and filter) rather than defaulted to C:
  // an invented category is worse than an honest gap.
  const notClassifiedSKUs = skus.filter(s => !s.shownCat).length;
  // The C pill's two parts (2026-12-05): Unilever's ranked C, and the products shown as C for want of sales.
  const split = classSplit(skus.filter(s => s.principal === 'unilever').map(s => ({ cat: s.shownCat, noSales: s.noSales })));

  // The stock column's period line: "counted Apr 6, 2026", or each
  // principal's own count when the list spans both: "Unilever counted Apr
  // 6, 2026 · Del Monte Dec 2025 count". A principal with a count month but
  // no day (Del Monte) is named by its month. Until 2026-10-21 only the days
  // were listed, so with Del Monte's withheld the one Unilever day headed
  // every row, Del Monte's included (audit NEW-FE-1).
  const countWhen = (p) => (stockCountDates[p]
    ? `counted ${formatDate(stockCountDates[p])}`
    : stockCountPeriods[p] ? `${formatMonth(stockCountPeriods[p])} count` : null);
  const countPrincipals = [...new Set([...Object.keys(stockCountPeriods), ...Object.keys(stockCountDates)])]
    .filter((p) => countWhen(p));
  const stockCountText = countPrincipals.length === 1
    ? countWhen(countPrincipals[0])
    : countPrincipals.length > 1
      ? countPrincipals.map((p) => `${labelForPrincipal(p)} ${countWhen(p)}`).join(' · ')
      : null;
  // The stock is always each principal's LATEST count, whatever range the
  // Dashboard is on: said in plain words above the table (Technical Adviser,
  // 2 Oct 2026: pages follow the filter or say plainly what period they
  // show; 2026-10-22). Del Monte's count has a month but no recorded day.
  const latestCountWhen = (p) => (stockCountDates[p]
    ? formatDate(stockCountDates[p])
    : stockCountPeriods[p] ? `${formatMonth(stockCountPeriods[p])} count, exact day not recorded` : null);
  const latestCountText = countPrincipals.length === 1
    ? latestCountWhen(countPrincipals[0])
    : countPrincipals.map((p) => `${labelForPrincipal(p)} ${latestCountWhen(p)}`).join('; ');
  // The "As of" line under the page header (adviser feedback F7a): when the
  // stock was counted and which plan the target stock is from, each from GET
  // /sku (stock_count_dates, else stock_count_periods: Del Monte has a count
  // month but no day; planning_cycle_date). The top sellers' month follows
  // in TierBasisLabel (tier_a_periods). A part whose field is missing is left out.
  const asOfStockWhen = (p) => (stockCountDates[p]
    ? `stock counted ${formatDate(stockCountDates[p])}`
    : stockCountPeriods[p] ? `stock from the ${formatMonth(stockCountPeriods[p])} count` : null);
  const asOfStock = countPrincipals.length === 1
    ? [asOfStockWhen(countPrincipals[0])]
    : countPrincipals.map((p) => `${labelForPrincipal(p)} ${asOfStockWhen(p)}`);
  const asOfParts = [...asOfStock, planCycle ? `${formatMonth(planCycle)} plan` : null].filter(Boolean);
  const hasTierBasis = tierBasisText(tierAPeriods) != null;
  // Rows with a count in cases but no pieces: no usable pack size to convert
  // with (all of Del Monte's counted item codes today).
  const casesOnlyCount = skus.filter(s => s.currentStock == null && s.currentStockCases != null).length;
  // Each principal's ABC run month, for the Class A card ("Feb 2026").
  const runMonthsText = Object.entries(latestCatPeriodByPrincipal)
    .map(([p, period]) => (Object.keys(latestCatPeriodByPrincipal).length > 1
      ? `${labelForPrincipal(p)} ${formatMonth(period)}`
      : formatMonth(period)))
    .join(' · ');
  const countUnit = categoryRows > 0 ? 'products' : 'SKUs';

  // The Audit Log entries for adding and editing a SKU are written by the
  // server as part of POST/PATCH /sku, not from here.
  const handleAddSKU = async (formData) => {
    // Only fields POST /sku actually stores (see backend/routers/sku.py's
    // INSERT); unit price, lead time and notes have no column yet.
    const created = await createSKU({
      sku_code: formData.skuCode,
      principal: 'unilever',
      product_name: formData.productName,
      brand: formData.brand,
    });

    await loadSKUs();
    // Outlives the modal's own success screen, which auto-dismisses after 1.5s.
    toast.success(`SKU ${created.sku_id} created`);
  };

  const handleOpenViewModal = (sku) => {
    setSelectedSKU(sku);
    setIsViewModalOpen(true);

    // Track recently viewed SKU (max 5)
    setRecentlyViewedSKUs(prev => {
      const filtered = prev.filter(s => s.id !== sku.id);
      const updated = [sku, ...filtered].slice(0, 5);
      try {
        localStorage.setItem('san2_recent_sku_views', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to save recent view', err);
      }
      return updated;
    });
  };

  const handleOpenEditModal = (sku) => {
    setIsViewModalOpen(false);
    setEditingSKU(sku);
    setIsEditModalOpen(true);
  };

  const handleSaveSKU = async (updatedSKU) => {
    const previousSKU = skus.find(s => s.id === updatedSKU.id);

    // PATCH /sku persists product_name, pack_size, brand and category from this
    // form (unit price, lead time, status and notes are locked in it). Brand is sent only when it actually changed, so saving an
    // unrelated edit can never rewrite it.
    // The name is sent only when it changed, like the brand: a save must
    // never rewrite a name the user didn't touch.
    const payload = {};
    if (!previousSKU || (previousSKU.product || '') !== (updatedSKU.product || '')) {
      payload.product_name = updatedSKU.product;
    }
    if (previousSKU && (previousSKU.brand || '') !== (updatedSKU.brand || '') && updatedSKU.brand) {
      payload.brand = updatedSKU.brand;
    }
    Object.assign(payload, categoryPatch(previousSKU, updatedSKU));
    const saved = await updateSKU(updatedSKU.id, payload);

    await loadSKUs();
    const unsaved = categoryNotSaved(payload, saved);
    if (unsaved) throw new Error(unsaved);
    setSelectedSKU(updatedSKU);
    toast.success(`SKU ${updatedSKU.code} updated`);
  };

  // Handle selecting a combobox suggestion row
  const handleSelectSuggestion = (sku) => {
    setSearchQuery(sku.code);
    setIsComboboxOpen(false);

    // Highlight target row and scroll smoothly to it
    setHighlightedSKUId(sku.id);
    setTimeout(() => {
      const el = document.getElementById(`sku-row-${sku.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);

    // Clear flash highlight after 2s
    setTimeout(() => {
      setHighlightedSKUId(null);
    }, 2000);
  };

  const hasActiveFilters =
    productCategory != null ||
    searchQuery !== '' ||
    brandFilter !== ALL_BRANDS ||
    categoryFilter !== 'All';

  const handleClearFilters = () => {
    setSearchQuery('');
    setBrandFilter(ALL_BRANDS);
    setCategoryFilter('All');
    if (productCategory) clearProductCategory();
  };

  const getCatClass = (cat) => {
    switch (cat) {
      case 'A': return 'cat-badge cat-a';
      case 'B': return 'cat-badge cat-b';
      case 'C': return 'cat-badge cat-c';
      default: return 'cat-badge';
    }
  };

  // Says, on hover, which ABC run a category came from — and calls out a
  // carried-forward one explicitly rather than leaving the reader to
  // compare dates.
  const catTitle = (sku) => {
    if (sku.noSales) return noSalesTitle({ tier: sku.cat, tierPeriod: sku.catPeriod });
    if (!sku.cat) return noClassTitle(sku);
    if (!sku.catPeriod) return `Class ${sku.cat}`;
    const when = formatMonth(sku.catPeriod);
    if (sku.preRegroup) {
      return `Class ${sku.cat} — last ranked ${when}: an old Del Monte sub-category from before the Jan 2025 regrouping. It no longer exists, so it is left out of the class counts.`;
    }
    return isCurrentTier(sku)
      ? `Class ${sku.cat} — current run (${when})`
      : `Class ${sku.cat} — last classified ${when}; no sales since, so this is carried forward${isStaleCat(sku) ? ' (stale: over 6 months old)' : ''}`;
  };

  // Hover text for a stock cell: the figure with both units and its count.
  const stockTitle = (sku) => {
    const when = sku.stockCountDate ? `, counted ${formatDate(sku.stockCountDate)}`
      : sku.stockCountPeriod ? `, from the ${formatMonth(sku.stockCountPeriod)} count` : '';
    if (sku.currentStock != null) {
      const cases = sku.currentStockCases != null ? ` (${localeOrDash(sku.currentStockCases)} cases)` : '';
      return `${localeOrDash(sku.currentStock)} pieces${cases}${when}`;
    }
    if (sku.currentStockCases != null) {
      return `${casesText(sku.currentStockCases)}${when}; no pack size is recorded to convert this to pieces`;
    }
    return 'No stock record in the latest count';
  };

  return (
    <div className="sku-management">
      <div className="sku-content">
        {/* The mockup's subtitle (2026-11-28); Add SKU sits on the list's own
            card, as in the mockup. */}
        <PageHeader
          title="SKU"
          accent="Management"
          subtitle="Every product, its class and stock, and the gaps in the list."
        />
        {/* What the page's figures are as of, visible at the top (Technical
            Adviser, F7a), as the mockup's tags. Hidden while a list loads or
            fails, so the dates of the previous principal are never shown beside
            the new one. */}
        {!loading && !error && (asOfParts.length > 0 || hasTierBasis) && (
          <div className="sku-asof">
            {asOfParts.length > 0 && (
              <p className="sku-asof-tags">
                {asOfParts.map((part) => (
                  <span key={part} className="sku-asof-tag">{part.charAt(0).toUpperCase()}{part.slice(1)}</span>
                ))}
              </p>
            )}
            <TierBasisLabel periods={tierAPeriods} className="sku-asof-tiers" />
          </div>
        )}

        {/* Summary Cards — skeletons until the list lands: the counts are
            derived from it, so before then they would read 0, a number
            rather than a wait. */}
        {/* The shared KPI card (UI pass): one short line each, the longer
            notes behind the "?". A master-list count has no month: its
            period is "now", said in the first card's line. */}
        {/* The mockup's tiles (2026-11-25 redesign): the same four counts. */}
        <div className="kpi-tiles sku-tiles">
          {loading ? <SkeletonStatCards count={4} cardClassName="kpi-card" /> : (<>
          <KpiTile
            label={categoryRows > 0 ? 'Total products' : 'Total SKUs'}
            Icon={List}
            value={localeOrDash(totalSKUs)}
            unit={countUnit}
            context={categoryRows > 0
              ? `${(totalSKUs - categoryRows).toLocaleString()} item codes · ${localeOrDash(categoryRows)} Del Monte categories`
              : 'in the current product master'}
          />
          <KpiTile
            label="Class A"
            Icon={Layers}
            value={localeOrDash(categoryASKUs)}
            unit={countUnit}
            context={`latest ABC run per SKU${runMonthsText ? ` · ${runMonthsText}` : ''}`}
            tooltip={`${categoryAParts && Object.keys(categoryAByPrincipal).length > 1 ? `Made up of ${categoryAParts}. ` : ''}`
              + `Each SKU's class is from the most recent run that ranked it.${categoryACarried > 0
              ? ` ${localeOrDash(categoryACarried)} of these are carried forward from earlier runs.` : ''}`}
          />
          {notClassifiedSKUs === 0 && split.noSales > 0 ? (
            <KpiTile
              label="No sales in 12 months"
              Icon={Filter}
              value={localeOrDash(split.noSales)}
              unit={countUnit}
              context="shown as class C"
            />
          ) : (
          <KpiTile
            label="Not classified"
            Icon={Filter}
            value={localeOrDash(notClassifiedSKUs)}
            unit={countUnit}
            context={unrankedDelMonteItems === 0 ? 'no sales in any ABC run'
              : unrankedDelMonteItems === notClassifiedSKUs ? 'Del Monte item codes · ranked by category'
                : `${localeOrDash(unrankedDelMonteItems)} Del Monte item codes · the rest never sold`}
          />
          )}
          <KpiTile
            label="No brand recorded"
            Icon={Tag}
            iconTone={noBrandSKUs > 0 ? 'danger' : null}
            value={localeOrDash(noBrandSKUs)}
            valueTone={noBrandSKUs > 0 ? 'watch' : null}
            unit={countUnit}
            context="fill in from the product's Edit button"
          />
          </>)}
        </div>

        {loading && (
          <>
            <LoadingStatus>Loading SKUs…</LoadingStatus>
            <SlowLoadNotice />
            <div className="ui-card is-flush">
              <div className="ui-card-intro">
                <div className="sku-filters-row" aria-hidden="true">
                  <SkeletonLine width="100%" height="2.25rem" />
                </div>
              </div>
              <div className="data-table-card ui-card-table">
                <SkeletonTable rows={8} columns={7} />
              </div>
            </div>
          </>
        )}
        {error && !loading && <LoadError what="the product list" message={error} onRetry={loadSKUs} />}

        {/* The list beside the top sellers, as in the mockup (2026-11-28). */}
        <div className="sku-columns">
        {!loading && !error && (
          <div className="ui-card is-flush sku-list-card">
            <div className="ui-card-intro">
            <div className="sku-card-head">
              <h3 className="sku-card-title">Every product and its details</h3>
              {canEdit ? (
                <button type="button" className="sku-pill is-on" onClick={() => setIsAddModalOpen(true)}>
                  <Plus size={14} aria-hidden="true" />
                  Add SKU
                </button>
              ) : (
                // Where Add SKU would be, in the same lock note as the Reorder
                // page's (2026-12-04; it was a line in the page subtitle).
                // Not "only an admin": sku.edit can be granted to a staff account.
                <p className="ui-note is-locked sku-view-only-note" role="note">
                  <Lock size={14} aria-hidden="true" />
                  <span>
                    <strong>Your account can&apos;t add or edit SKUs, since that changes the product list for everyone.</strong>{' '}
                    Ask an admin if a product&apos;s details are wrong.
                  </span>
                </p>
              )}
            </div>
            {/* Filters Row */}
            <div className="sku-filters-row">
              {/* Searchable Combobox */}
              <div className="sku-combobox-container" ref={comboboxRef}>
                <div className="sku-search-wrapper">
                  <Search className="search-icon" size={16} />
                  <input
                    type="text"
                    placeholder="Search by name, SKU code, or brand..."
                    value={searchQuery}
                    onFocus={() => setIsComboboxOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsComboboxOpen(true);
                    }}
                    className="sku-search-input"
                  />
                  {searchQuery && (
                    <button
                      className="sku-input-clear-btn"
                      onClick={() => setSearchQuery('')}
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Combobox Dropdown Panel */}
                {isComboboxOpen && (
                  <div className="sku-combobox-dropdown">
                    {searchQuery.trim() !== '' ? (
                      /* Live Matching Suggestions */
                      <div className="sku-combobox-section">
                        <div className="sku-section-header">
                          <span>SUGGESTIONS ({filteredSKUs.length})</span>
                        </div>
                        {filteredSKUs.length > 0 ? (
                          filteredSKUs.map((sku) => (
                            <div
                              key={sku.id}
                              className="sku-suggestion-row"
                              onClick={() => handleSelectSuggestion(sku)}
                            >
                              <div className="sku-row-middle">
                                <ProductName name={sku.product} code={codeOf(sku)} className="sku-row-product" />
                              </div>
                              <div className="sku-row-left">
                                <span className="sku-row-brand">{sku.brand || '—'}</span>
                              </div>
                              <div className="sku-row-right">
                                <span className={getCatClass(sku.shownCat ?? sku.cat)} title={catTitle(sku)}>{(sku.shownCat ?? sku.cat) || '—'}</span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="sku-no-suggestions">No matching SKUs found.</div>
                        )}
                      </div>
                    ) : (
                      /* Quick Access Panel when search input is focused with no query */
                      <div className="sku-combobox-default">
                        {recentlyViewedSKUs.length > 0 ? (
                          <div className="sku-combobox-section">
                            <div className="sku-section-header">
                              <Clock size={12} />
                              <span>RECENTLY VIEWED</span>
                            </div>
                            {recentlyViewedSKUs.map((saved) => skus.find((s) => s.id === saved.id) || saved).map((sku) => (
                              <div
                                key={sku.id}
                                className="sku-suggestion-row"
                                onClick={() => handleSelectSuggestion(sku)}
                              >
                                <div className="sku-row-middle">
                                  <ProductName name={sku.product} code={codeOf(sku)} className="sku-row-product" />
                                </div>
                                <div className="sku-row-left">
                                  <span className="sku-row-brand">{sku.brand || '—'}</span>
                                </div>
                                <div className="sku-row-right">
                                  <span className={getCatClass(sku.shownCat ?? sku.cat)} title={catTitle(sku)}>{(sku.shownCat ?? sku.cat) || '—'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="sku-combobox-section">
                            <div className="sku-section-header">
                              <span>RECENT SKUS</span>
                            </div>
                            {filteredSKUs.slice(0, 5).map((sku) => (
                              <div
                                key={sku.id}
                                className="sku-suggestion-row"
                                onClick={() => handleSelectSuggestion(sku)}
                              >
                                <div className="sku-row-middle">
                                  <ProductName name={sku.product} code={codeOf(sku)} className="sku-row-product" />
                                </div>
                                <div className="sku-row-left">
                                  <span className="sku-row-brand">{sku.brand || '—'}</span>
                                </div>
                                <div className="sku-row-right">
                                  <span className={getCatClass(sku.shownCat ?? sku.cat)} title={catTitle(sku)}>{(sku.shownCat ?? sku.cat) || '—'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* The mockup's Class pills (2026-11-28), and the brand list kept
                  beside them as one pill-shaped select. */}
              <div className="sku-filter-controls">
                <span className="sku-filter-label" id="sku-class-label">Class</span>
                <div className="sku-pills" role="group" aria-labelledby="sku-class-label">
                  {[
                    ['All', 'All'], ['A', 'A'], ['B', 'B'], ['C', 'C'],
                    ...(notClassifiedSKUs > 0 ? [[NOT_CLASSIFIED, 'Not classified']] : []),
                    ...(preRegroupRows > 0 ? [[PRE_REGROUP, 'Before Jan 2025 regrouping']] : []),
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`sku-pill${categoryFilter === value ? ' is-on' : ''}`}
                      aria-pressed={categoryFilter === value}
                      onClick={() => setCategoryFilter(value)}
                      title={value === PRE_REGROUP ? 'Del Monte sub-categories last ranked before the Jan 2025 regrouping' : undefined}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {split.noSales > 0 && <span className="sku-class-split">{classSplitText(split.rankedC, split.noSales)}</span>}
                <label className="sku-brand-select">
                  <span className="sku-filter-label">Brand</span>
                  <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)}>
                    {brands.map(b => (
                      <option key={b} value={b}>{b === NO_BRAND ? '(No brand)' : b === ALL_BRANDS ? 'All brands' : b}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Active Filter Chips Bar */}
            {hasActiveFilters && (
              <div className="sku-active-chips-row">
                <span className="chips-label">
                  <Filter size={12} /> Active Filters:
                </span>

                {productCategory && (
                  <span className="sku-active-chip">
                    <FolderTree size={12} aria-hidden="true" /> Category: {productCategoryLabel(productCategory, skus.filter((s) => inProductCategory(s, productCategory)).length)}
                    <button className="sku-chip-remove" onClick={clearProductCategory} aria-label="Remove the category filter">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {searchQuery && (
                  <span className="sku-active-chip">
                    Search: "{searchQuery}"
                    <button className="sku-chip-remove" onClick={() => setSearchQuery('')}>
                      <X size={12} />
                    </button>
                  </span>
                )}

                {brandFilter !== ALL_BRANDS && (
                  <span className="sku-active-chip">
                    Brand: {brandFilter === NO_BRAND ? '(No brand)' : brandFilter}
                    <button className="sku-chip-remove" onClick={() => setBrandFilter(ALL_BRANDS)}>
                      <X size={12} />
                    </button>
                  </span>
                )}

                {categoryFilter !== 'All' && (
                  <span className="sku-active-chip">
                    Class: {categoryFilter === NOT_CLASSIFIED ? 'Not classified'
                      : categoryFilter === PRE_REGROUP ? 'Before the Jan 2025 regrouping' : `Class ${categoryFilter}`}
                    <button className="sku-chip-remove" onClick={() => setCategoryFilter('All')}>
                      <X size={12} />
                    </button>
                  </span>
                )}

                <button
                  className="clear-all-chips-btn"
                  onClick={handleClearFilters}
                  title="Reset all filters and search query"
                >
                  <RotateCcw size={12} />
                  Clear all filters
                </button>
              </div>
            )}

            {/* What period the stock is, and why some rows are in cases
                (2026-10-22). Figures and dates come from GET /sku only. */}
            {latestCountText && (
              <p className="ui-note is-info sku-stock-note">
                <Info size={14} aria-hidden="true" />
                <span>
                  Stock: latest count ({latestCountText}), not your selected range.
                  {casesOnlyCount > 0 && (
                    <> {localeOrDash(casesOnlyCount)} {casesOnlyCount === 1 ? 'product has' : 'products have'} a count in cases only:
                      no pieces-per-case is recorded for {casesOnlyCount === 1 ? 'it' : 'them'}, so pieces can&apos;t be shown.</>
                  )}
                </span>
              </p>
            )}
            {productCategory && !skus.some((s) => inProductCategory(s, productCategory)) && (
              <p className="ui-note is-warning">
                <Info size={14} aria-hidden="true" />
                {productCategory === UNCLASSIFIED_CATEGORY ? (
                  <span>No Unilever product in this list is missing its category.</span>
                ) : (
                  <span>
                    No product in this list is recorded under the category &ldquo;{productCategory}&rdquo;. Unilever products
                    carry their category; Del Monte&apos;s item codes have none recorded (Del Monte has no product-level sales), so
                    for Del Monte only its category rows match.
                  </span>
                )}
              </p>
            )}
            </div>
            {/* Table */}
            <div className="data-table-card ui-card-table">
              <table className="data-table sku-table">
                {/* The mockup's columns (2026-11-28): code, product (its brand
                    under it), category, class, on hand, status. Target stock
                    is in the product's details (View). */}
                <thead>
                  <tr>
                    <th className="col-fit">Code</th>
                    <th className="col-text col-product">Product</th>
                    <th className="col-text">Category</th>
                    <th className="table-center col-fit" title="The SKU's class in the most recent ABC run that ranked it">
                      Class
                      <span className="sku-th-sub">latest ABC run</span>
                    </th>
                    {/* Stock with its unit and period (Technical Adviser,
                        2026-10-03): the count's own date, not the month the
                        file is filed under. */}
                    <th
                      className="table-num col-fit"
                      title={`Stock on hand at the latest count, in pieces (cases x pack size + loose pieces)${casesOnlyCount > 0
                        ? '; in cases where no pack size is recorded to convert them' : ''}`}
                    >
                      {casesOnlyCount > 0 ? 'On hand (pieces or cases)' : 'On hand (pieces)'}
                      {stockCountText && <span className="sku-th-sub">{stockCountText}</span>}
                    </th>
                    <th className="col-fit" title="The product's status in the product master">Status</th>
                    <th className="table-center col-fit"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pagedSKUs.map((sku) => (
                    <tr
                      key={sku.id}
                      id={`sku-row-${sku.id}`}
                      className={highlightedSKUId === sku.id ? 'highlighted-row-flash' : ''}
                    >
                      <td className={`sku-code-cell ${codeOf(sku) ? '' : 'cell-empty'}`}>{codeOf(sku) || '—'}</td>
                      <td className="cell-product">
                        <ProductName
                          name={sku.product}
                          onOpen={() => handleOpenViewModal(sku)}
                          openLabel="View details"
                        />
                        {sku.brand && <span className="sku-row-meta">{sku.brand}</span>}
                      </td>
                      {/* The product category as recorded (GET /sku category_path);
                          Unilever's UNCLASSIFIED bucket means none is recorded. */}
                      <td
                        className={`sku-category-cell ${isUncategorised(sku.categoryPath) ? 'cell-empty' : ''}`}
                        title={isUncategorised(sku.categoryPath) && sku.principal === 'unilever' ? UNCATEGORISED_TIP : undefined}
                      >
                        {categoryText(sku.categoryPath)}
                      </td>
                      <td className="table-center">
                        {/* The shared class badge; faded when the class is
                            carried forward from an earlier run. */}
                        <ClassBadge
                          tier={sku.shownCat}
                          faded={sku.noSales || Boolean(sku.catPeriod && !isCurrentTier(sku))}
                          title={catTitle(sku)}
                        />
                        {sku.noSales && <span className="sku-no-sales-note">{NO_SALES_NOTE}</span>}
                        {sku.preRegroup
                          ? <span className="sku-chip-regroup">before the Jan 2025 regrouping</span>
                          : !sku.noSales && isStaleCat(sku) && (
                            <span
                              className="tier-chip-stale"
                              title={staleClassTitle(sku, currentPeriodFor(sku.principal, tierAPeriods, latestCatPeriodByPrincipal[sku.principal]))}
                            >
                              stale
                            </span>
                          )}
                      </td>
                      {/* Pieces when the pack size converts the warehouse's
                          case count; the cases alone, labelled, when it can't
                          (GET /sku sends no pieces then). */}
                      <td
                        className={`table-num ${sku.currentStock != null || sku.currentStockCases != null ? '' : 'cell-empty'}`}
                        title={stockTitle(sku)}
                      >
                        {sku.currentStock != null
                          ? formatUnits(sku.currentStock)
                          : sku.currentStockCases != null
                            ? casesText(sku.currentStockCases)
                            : '—'}
                      </td>
                      {/* The status as GET /sku sends it (product master). */}
                      <td>
                        {sku.status
                          ? <span className={`sku-status-tag is-${String(sku.status).toLowerCase()}`}>{statusWord(sku.status)}</span>
                          : <span className="cell-empty">—</span>}
                      </td>
                      <td className="table-center">
                        <button
                          className="table-btn"
                          onClick={() => handleOpenViewModal(sku)}
                          aria-label={`View details: ${sku.product || sku.code}`}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredSKUs.length === 0 && (
                    <tr className="table-empty-row">
                      <td colSpan="7">No data for this selection.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              totalItems={filteredSKUs.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              idPrefix="sku"
            />
          </div>
        )}

        {/* Top sellers at a month's end (adviser feedback F7c), from the ABC
            ranking itself (GET /abc), so it needs the ABC page's permission.
            Keyed on the principal: each has its own latest ranking month. */}
        {hasPermission(P.ABC_VIEW) && (
          <TopSellersByPeriod key={principal ?? ''} principal={principal} />
        )}
        </div>
      </div>

      <AddSKUModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddSKU}
        brands={brands.filter(b => b !== ALL_BRANDS && b !== NO_BRAND)}
      />

      <ViewSKUModal
        isOpen={isViewModalOpen}
        sku={selectedSKU}
        onClose={() => setIsViewModalOpen(false)}
        onEdit={canEdit ? handleOpenEditModal : undefined}
        // Unilever SKUs only: a Del Monte row is a category with no series.
        onOpenForecast={hasPermission(P.FORECAST_VIEW) && selectedSKU?.principal === 'unilever' && selectedSKU?.grain !== 'category'
          ? () => navigate(`/forecast?sku=${encodeURIComponent(selectedSKU.code)}`)
          : undefined}
        // A target stock means the current plan has a row for it.
        onOpenReorder={hasPermission(P.LP_VIEW) && selectedSKU?.reorderPt != null
          ? () => navigate(`/reorder?sku=${encodeURIComponent(selectedSKU.code)}`)
          : undefined}
      />

      <EditSKUModal
        isOpen={isEditModalOpen}
        sku={editingSKU}
        categories={categoryOptions(skus)}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleSaveSKU}
      />
    </div>
  );
};

export default SKUManagement;
