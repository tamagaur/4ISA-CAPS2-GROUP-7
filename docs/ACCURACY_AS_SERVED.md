# Forecast accuracy, as served

Computed 2026-12-02 from code version `7d4096f` (uncommitted changes in: M analytics/db/migrations/0083_product_recode_merge.sql) by `scripts/accuracy_as_served.py`. Quote the **as served** rows, and quote them together with this version.

Actuals version `actuals-2026-02-fe117168af90`: Unilever per-SKU sales through 2026-02, 24,733 rows (analytics/actuals_version.py). A figure here is tied to that data; recompute after a month loads and it is a different figure.

Window 2023-10 to 2026-02, Unilever Tier A the month before each test month (basis `t12m_new`), one month ahead, the router as the live forecast runs it. Latest demand month: 2026-02.

## Headline (quote these)

| Run | Median product WAPE | Pooled WAPE (pieces) | Total WAPE (pesos) | Surplus share of miss (pesos) | Surplus share of miss (pieces) | Products | Product-months |
|---|---|---|---|---|---|---|---|
| **As served** (no calendar factor) | 37.91% | 29.44% | 10.01% | 55.43% | 55.50% | 291 | 4,260 |
| **As served, calendar-adjusted** (the run 7 equivalent) | 36.05% | 28.21% | 8.23% | 52.01% | 52.01% | 291 | 4,260 |

*As served* means: months after a product's last sale are scored (a forecast of 0 against 0 counts); the dead-SKU rule is applied as the live forecast applies it (6 months, positive sales only, returns and blanks are not sales); a net-negative month is 0 in both the history and the actual; a blank-quantity month is not scored. Total WAPE (pesos) is the WAPE of the monthly peso totals over products with a price; surplus share of miss is (over-forecast miss) / (total miss), in the unit named. Median product WAPE is over products whose scored actuals are not all 0 (12 of 291 products have an undefined WAPE in the plain run, 12 in the calendar run).

## MASE pass rate (quote this one number)

**108 of 167** Unilever Tier A products (as of 2026-02, basis `t12m_new`) have MASE < 1 (64.7%); median MASE 0.756. The cohort is 177 products, 167 with status ok; 167 have a defined MASE (0 undefined).

Definition (Hyndman & Koehler 2006, non-seasonal), the same call that writes `Forecast_Result.mase` (`run_baseline_forecast.served_forecasts`): MASE = MAE / scale. MAE is the served model's rolling one-step error over the last 20% of the product's own series (median 7 months, blank-quantity months not scored). The scale is the mean absolute lag-1 difference, mean |y(t) - y(t-1)|, of the first 80% of that series only (in-sample naive, training months). Calendar-adjusted, as the live forecast is served. The gate (MASE < 1, `analytics.params.MASE_GATE`) is unchanged.

Cross-check: `Forecast_Result` for 2026-03-01 stores 108 of 167 for the same cohort. Since the recomputation trains XGBoost on the runner's own pool (2026-11-11), every product's MASE equals the stored one (175 of 175 to three decimals, measured 2026-11-12, before the merged re-codes of 2026-12-02 changed the cohort); the pass count is what to quote. A rolling-origin MASE over the whole as-served window (scale taken before each product's first scored month) is a different protocol with a different count and is not quoted.

## Per route (stored MASE definition)

Same 167 products and the same scored product-months as the MASE figure above (the last 20% of each product's series, rolling one step, calendar-adjusted as served). Route = the bin the router assigns the product today (short / medium / long history). WAPE is pooled over the route's scored product-months: sum |actual - forecast| / sum |actual|. MASE is the median over the route's products, with each product's own scale. The MA3 columns score the plain 3-month moving average on exactly the same rows; it is not calendar-adjusted, so on rows where MA3 is the served model the two differ by the calendar factor alone.

| Route | Served model(s) | Products | Scored product-months | WAPE, selected | WAPE, MA3 | Median MASE, selected | Median MASE, MA3 | MASE < 1, selected | MASE < 1, MA3 |
|---|---|---|---|---|---|---|---|---|---|
| short | ma3 27 | 27 | 53 | 49.29% | 54.69% | 0.767 | 0.714 | 16 of 27 | 14 of 27 |
| medium | tsb 34 | 34 | 137 | 53.69% | 59.47% | 1.056 | 1.186 | 15 of 34 | 11 of 34 |
| long | xgb_ma3_avg 106 | 106 | 789 | 32.45% | 37.38% | 0.691 | 0.888 | 77 of 106 | 67 of 106 |
| all routes | xgb_ma3_avg 106, tsb 34, ma3 27 | 167 | 979 | 34.03% | 39.02% | 0.756 | 0.925 | 108 of 167 | 92 of 167 |

## Minimum-history inclusion

Rule, fixed before the results were read: a product is evaluated only if it has at least N scored months, N = 3, 6 or 12. "Scored months" = the months its MASE is computed over (the table above). The filter reads the month count only; no MASE, WAPE or pass/fail value enters it. The last four columns describe what each threshold removes, to show whether the removal is lopsided.

| Minimum scored months | Included | Excluded | MASE < 1 (included) | Share | Median MASE | Median product WAPE | Excluded: MASE < 1 | Excluded: median MASE | Excluded by route | Excluded: scored months |
|---|---|---|---|---|---|---|---|---|---|---|
| none (unfiltered) | 167 | 0 | 108 of 167 | 64.7% | 0.756 | 31.41% | - | - | - | - |
| >= 3 | 142 | 25 | 92 of 142 | 64.8% | 0.759 | 31.09% | 16 of 25 | 0.726 | short 25 | 1-2 |
| >= 6 | 99 | 68 | 74 of 99 | 74.7% | 0.684 | 28.50% | 34 of 68 | 0.979 | medium 34, short 25, long 9 | 1-5 |
| >= 12 | 0 | 167 | - | - | - | - | all 167 | 0.756 | long 106, medium 34, short 27 | 1-8 |

- N = 3: removes 25 of 167 products by month count alone (routes: short 25); of those, 16 (64.0%) have MASE < 1 and their median MASE is 0.726; the pass rate of the products kept is 64.8% against 64.7% unfiltered.
- N = 6: removes 68 of 167 products by month count alone (routes: medium 34, short 25, long 9); of those, 34 (50.0%) have MASE < 1 and their median MASE is 0.979; the pass rate of the products kept is 74.7% against 64.7% unfiltered.
- N = 12: removes 167 of 167 products by month count alone (routes: long 106, medium 34, short 27); of those, 108 (64.7%) have MASE < 1 and their median MASE is 0.756; no product is left.

The exclusion is by month count only. A threshold that removes products of one route removes them because that route has short holdouts, which is not independent of how they score; read the excluded columns before quoting a filtered figure.

## What the old figure was, and why it moved

| Run | Median product WAPE | Pooled WAPE (pieces) | Total WAPE (pesos) | Surplus share of miss (pesos) | Surplus share of miss (pieces) | Products | Product-months |
|---|---|---|---|---|---|---|---|
| Stored run 5 (`414cd352`), scored as the accuracy mart scores it | 38.25% | 31.24% | 10.17% | 56.78% | 59.11% | 280 | 3,741 |
| Stored run 7 (`34985eb3`), calendar-adjusted, same scoring | 37.50% | 30.75% | 10.77% | 57.25% | 59.66% | 280 | 3,741 |

Run 5 reproduces the 38.72% median quoted before. It predates c0b2727 (net-negative months as 0, positive-sales dead test) and it never scored a month with no sales row, and it applies no dead-SKU rule. It is not a replay of today's serving code.

Where the as-served number comes from, step by step on the same product-months (plain run):

| Run | Median product WAPE | Pooled WAPE (pieces) | Total WAPE (pesos) | Surplus share of miss (pesos) | Surplus share of miss (pieces) | Products | Product-months |
|---|---|---|---|---|---|---|---|
| As served, **dead rule off** (router's own number) | 38.02% | 29.93% | 9.94% | 56.12% | 56.23% | 291 | 4,260 |
| As served (dead rule on) | 37.91% | 29.44% | 10.01% | 55.43% | 55.50% | 291 | 4,260 |
| Sensitivity: as served, scored against **raw net quantity** (returns stay negative) | 38.01% | 29.46% | 10.14% | 55.60% | 55.55% | 291 | 4,260 |
| Sensitivity: as served, **calendar-adjusted**, raw net quantity | 36.16% | 28.23% | 8.17% | 52.20% | 52.07% | 291 | 4,260 |

The dead-SKU rule fired on 84 of 4,260 scored product-months (plain run) and 84 in the calendar run. Product-months not scored: 59 with fewer than 3 sales months (the live forecast serves a provisional average, not a forecast), 9 with a blank actual.

## Limits of these numbers

- The cohort changes every month (Tier A the month before), so the product count is for the whole window, not for Tier A as of 2026-02 (189 products).
- The MA3 benchmark on the same product-months has a median product WAPE of 38.14% (served: plain 37.91%, calendar 36.05%); MA3 is never calendar-adjusted. The served models are not shown to beat MA3 here, and the calendar factor raises the median error on these months.
- Dead-SKU rule: months-with-history gate and window are the live runner's (`DEAD_SKU_MONTHS` = 6); this script does not change them.
- The dashboard card reads these forecasts from `mart.accuracy_mart` (runs stored by `--write-run`), which scores each month against the sales mart's raw net quantity: a net-negative month stays negative there, where this document floors it to 0. Over the full window the card therefore equals the **raw net quantity** sensitivity row above, not the headline row (median, total WAPE in pesos and surplus share in pesos agree to the rounding shown). The one exception, since 2026-11-17, is the card's pooled pieces WAPE: it applies this document's rule, a net-negative month counted as 0 sold (`backend/marts.POOLED_WAPE_RULE`). A shorter date range on the card is a different window.
- Per product-month rows are in the git-ignored `local/accuracy_as_served_rows.csv`.
