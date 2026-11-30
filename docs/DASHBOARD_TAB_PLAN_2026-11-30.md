# Dashboard implementation plan, tab by tab (2026-11-30)

Turns the revised mockup into the running system, one Dashboard tab at a time.
- **Mockup:** https://claude.ai/artifact/UrmaD8zA8kwSixSxqXnaRo, version 26, second row ("Revised after the adviser's consultation"). The Dashboard board is `Dashboard-v2`, and Reorder's rules come from `Reorder-v2`. The mockup uses sample figures; the app shows only what the API serves.
- **Code read:** `thea-dashboardedits` at 29e9fa1 (2026-11-30). Every file:line below was read that day.
- **Adviser items:** A1–K1, in `Downloads\Documents\CAPS\CONSULTATION_2026-11-29_ADVISER_FEEDBACK.md`.
- **Relation to the earlier plan:** for the Dashboard, this replaces Phase 1 of Part 3 in `ADVISER_FEEDBACK_PLAN.md`. Its decisions D1–D8 still apply.

## Rules for every change

1. **The plan doesn't move.** It stays at 115 rows / 330,212 pieces, and nothing changes the forecast or the LP. Every new field is a read.
2. **No new route.** The route count is a pinned Chapter 4 figure. New data goes in as fields on existing routes.
3. **Stay out of the month-load closure.** It is the 98 files in `scripts/demo_rehearsal.FILES`. Checked 2026-11-30:

   | In the closure (read only, never edit) | Not in it (new code goes here) |
   |---|---|
   | `backend/marts.py`, `stock_status.py`, `routers/recommendations.py`, `data_notes.py`, `stock_signal.py` | `backend/routers/dashboard.py`, `dashboard_range.py`, `pareto.py`, `abc.py`, `forecast.py` |

   New computations live in new modules that the open routers call. Those modules may call `marts` functions; they never edit them.
4. **One unit per chart.** The unit goes in the title and on the axis. The **View by** drop-down (Quantity (pieces) | Pesos) sits at the **top right of the card header**, in the title row and pinned right when the header wraps. Quantity is the default.
5. **Every change says which way is better.** A pill is green when the change is better and amber when it is worse, followed by a short line in words ("down on January (worse)").
6. **Stock against sales carries the location caveat.** Stock is the Ilocos Sur count and sales are La Union's. The caveat goes on the face of the Sales & stock section and in each such card's "How this is measured".
7. **Pesos say what they value:** "value of inventory, at last purchase price (an estimate)".
8. **Del Monte has no pieces.** With Del Monte picked, each pieces card shows the reason, never zeros (D4).
9. **Every card keeps "How this is measured"**, with its formula and that month's own numbers where it has one.

## Step 0: shared parts, built first (Tue 1 Dec morning)

| # | Part | Files | Done when | Size |
|---|---|---|---|---|
| 0.1 | `ViewBySelect`: a labelled `<select>` (Quantity (pieces) / Pesos) for the card header | new `components/ui/ViewBySelect.jsx`; card header style in `ui/cardParts.jsx` | Every card in this plan uses it; it sits top right and is keyboard reachable | S |
| 0.2 | `ChangePill` with a `better` direction prop, plus one verdict line | `components/KpiTiles.jsx` (tile foot, `KpiTile` at :61) | A pill's colour comes from the change and the direction passed in, never from a hard-coded colour | S |
| 0.3 | `LocationCaveat`: one line that reads the served `caveat` field (the `/dashboard` response already has a `caveat` key; its text comes from `data_notes.py:55,72`) | new `components/ui/LocationCaveat.jsx` | The text comes from the API, not from the component | S |
| 0.4 | **Equal-months fix.** Today `class-changes` compares the range with the same months a year earlier (`dashboard_range.py:167-191`, `month_add(start,-12)`), even when the range has only 2 months of data. This produced the "−₱2.0M, Left" rows and the "−83.5%" on the Sales tile in the 30 Nov screenshot | `dashboard_range.py` (clip `end` to the last month with data before working out the compare window); the Sales tile's own comparison (**UNVERIFIED** where it is set: `Dashboard.jsx` tiles at :1829, `utils/periodComparison.js`) | Jan–Dec 2026 with data through Feb compares Jan–Feb 2026 with Jan–Feb 2025, and says so | M |

## Tab 1: Summary (`DashboardSteps.jsx:13`, rows `dash-summary`, `dash-glance`)

**Today:** five tiles (`Dashboard.jsx:1829-1930`): Sales ₱, Inventory value ₱, Stock cover (weeks), Below safety stock, To order this cycle. Under them, the section highlights (`DashboardHighlights.jsx:14`).

**Mockup:** Pieces sold · Stock on hand · More than needed · Could run out · To order. Each tile shows pieces large, pesos on the second line, and pills naming their month.

| # | Change | Frontend | Data | Adviser | Size |
|---|---|---|---|---|---|
| 1.1 | Compare with previous month and same month last year; each pill names its month ("vs Jan 2026", "vs Feb 2025") | `DashboardLayout.jsx` compare control; `periodFilter.js:17` `COMPARE_MODES` already has `year`, `previous` and `none`; add a "both" mode | B1 | A5 | M |
| 1.2 | **Pieces sold** tile: pieces large, ₱ second, two pills, verdict "more sold is better" | tile `sales` in `Dashboard.jsx:1831` | Served: `kpis.sales_snapshot.pieces` (`dashboard.py:1503`, from `marts.pieces_by_period`). Needs the previous month and last year's month (B1) | A1, A5 | S |
| 1.3 | **Stock on hand** tile: pieces large, ₱ second, pills vs previous month and last year, verdict measured against the 3-week rule ("further above the rule (worse)") | tile `inventory` (:1843) | Served: stock pieces at the count (`dashboard.py:1704`, `marts.stock_pieces_at`). Needs the previous count, last year's count, and above-rule pieces for both months (B1) | A1, A3, A5 | M |
| 1.4 | If there is no count for the same month last year, the pill reads "No count for Feb 2025" (recon R4 settles which months have counts) | same | B1 returns null with a reason | A5 | S |
| 1.5 | **More than needed** tile (new): pieces above target stock, products, value tied up, change vs last month, "farther from / closer to the plan" | replaces `cover` (:1857); weeks of cover moves to tab 2 (2.4) | B1 (needs D3) | A1, A3, G1 | M |
| 1.6 | **Could run out** tile: products below safety stock, pieces short, "N not in stock count, treated as 0" | tile `below` (:1879) | Served: count and items. Needs the pieces short (B1) | A1, H2 | S |
| 1.7 | **To order** tile: pieces large, product count second | tile `order` (:1904) | Served (`reorder_preview`, `total_order_qty`) | F1 | S |
| 1.8 | Highlights under the tiles: each section's headline rewritten in pieces | `DashboardHighlights.jsx`, items at `Dashboard.jsx:1934-2000` | From the same fields as each tab | A1 | S |
| 1.9 | Del Monte: the pieces tiles show the reason | tiles | Served (principal scope) | D4 | S |

## Tab 2: Sales & stock (`DashboardSteps.jsx:14`, row `dash-sales`)

**Today:** `SalesVsStockWidget` (`Charts.jsx:781`) on `sales_vs_stock` (`dashboard.py:2059`: sales and stock pesos per month, plus received), then `SalesHeatmap` (`SalesHeatmap.jsx:30`).

**Mockup order:** the section caveat, then the stock-vs-sales chart, How far off, How fast, What it's worth, and the heatmap last.

| # | Change | Frontend | Data | Adviser | Size |
|---|---|---|---|---|---|
| 2.0 | Section caveat under the heading (Ilocos Sur / La Union) | `Dashboard.jsx` section `dash-sales` (:2180); 0.3 | Served (`caveat`) | rule 6 | S |
| 2.1 | **Pieces sold and stock on hand, by month.** Bar pair (this year, a year earlier), stock line, SSM's 3-week rule as a dashed line that moves with sales, axis "Pieces, thousands". View by (top right): Pesos = sales value and stock value side by side, same unit | `SalesVsStockWidget` (`Charts.jsx:781`), keeping its bar-pair design; 0.1 | B2 | A2a, A4 | L |
| 2.2 | "How to read the line" strip, three boxes: close to the line is the goal; above is money tied up unless there's a reason (stocking up before December, products that keep); below could run out. The hover ends with the same verdict | same | none (fixed definitions) | A3 | S |
| 2.3 | Above / below strip under the chart, summed product by product and never netted. The tooltip shows sold, a year earlier, on hand, rule, above, below and weeks | same | B2 | A3, A7 | M |
| 2.4 | **How far off is each product?** (new): diverging bars, "Measured against: the plan's need / SSM's 3-week rule", "Show: biggest gap / most above / most short", on hand and need under each name | new card on `DivergingBars` (`ui/cardParts.jsx:88`) | B3 | A1, A3, A7 | M |
| 2.5 | **How fast is stock moving?** (supporting, tagged "speed, not amount"): weeks of cover against the 3-week line, plus formula boxes for weeks of cover and turnover with that month's numbers | new small card | B2 (nothing more) | A2b, A6 | M |
| 2.6 | **What is that stock worth?** Money tied up above the plan's need, beside Stock with no sale in 6 months, equal height, each with Pieces and Value columns and "value of inventory, at last purchase price (an estimate)" | move `IdleStockCard` (`RangeCards.jsx:136`) here from the order tab (update `DashboardSteps.jsx:14,17` rows); new sibling card | B4; idle card served (`/dashboard/idle-stock`) | G1 | M |
| 2.7 | Heatmap stays in pesos, labelled "(₱)" | `SalesHeatmap.jsx` | served | — | S |

## Tab 3: Top products (`DashboardSteps.jsx:15`, row `dash-abc`)

**Today:** `ClassShareCard` ("19% of products make 80% of sales", pesos only) and `ClassChanges` (`RangeCards.jsx:1108`; pesos only; sort Biggest / Rises / Drops).

| # | Change | Frontend | Data | Adviser | Size |
|---|---|---|---|---|---|
| 3.1 | **Share by ABC class:** rows Products · Pieces sold · Pesos sold · Stock on hand (pieces). The lede names its measures ("17% of products make 79% of pesos and 61% of pieces"), with a note that classes are ranked on pesos. No drop-down: the rows show both | `ClassShareCard.jsx` | B5 | C1, C2 | S |
| 3.2 | **Changes in the top sellers:** View by drop-down at the top right; columns Pieces · Pesos · Price per piece; bars follow the drop-down; sort pills stay | `ClassChanges` (`RangeCards.jsx:1108`); 0.1 | Built 2026-11-30: `class_changes` (`marts.py:636`) carries pesos only (correction: `pieces` and `prior_pieces` are `marts.product_yoy`'s, :728); the router adds them from `product_yoy` over the same two windows. Price per piece = pesos ÷ pieces, worked out in the router or the frontend. Needs 0.4 | B1, B2, B3, A5 | M |
| 3.3 | Tag "Same months, a year apart" with the months named | same | 0.4 | A5 | S |

## Tab 4: Forecast (`DashboardSteps.jsx:16`, row `dash-forecast`)

**Today:** `PortfolioForecastWidget` (`Charts.jsx:2653`) on `portfolio_forecast` (`dashboard.py:2325`: `series`, `gated_sku_count`, `mase_gate`, `calendar_adjustment` at :2337), plus a "Validation evidence" link.

| # | Change | Frontend | Data | Adviser | Size |
|---|---|---|---|---|---|
| 4.1 | Headline "N pieces, the sum of N products' forecasts for March 2026" | `PortfolioForecastWidget` | Served (`gated_sku_count`) | D1 | S |
| 4.2 | **By product** button that opens a table (product, pieces, share, model); its total equals the headline | same | B7 | D1, I1 | S |
| 4.3 | Forecast vs actual in the tested months: gap shaded between the lines; a miss strip under the chart (forecast − actual per month, how many above and below) | same (the chart-zone fix is in `ui/lineDesign.jsx`) | Served (backtest in `series`; confirm in recon) | I2 | M |
| 4.4 | "How a model is picked" box: 3–11 months 3-month average, 12–23 TSB, 24+ XGBoost and 3-month average averaged | evidence boxes in the same card | none; the text must match `analytics/forecasting/router.py:7-13` | E2 | S |
| 4.5 | "What moves March's forecast" steps: February's sales → models' level → calendar adjustment → fading and succession → forecast | same | Partly served: `calendar_adjustment` gives the total before and after the factor. The treatment effect needs B9 | D2 | S |
| 4.6 | "Compare the models" dialog, by months-of-sales group | new dialog | B8, or the pinned figures (`docs/EVALUATION_METRICS.md`, `reports/model_bakeoff_unilever_tierA_allmetrics.csv`). Never recomputed | E3 | M |

## Tab 5: What to order (`DashboardSteps.jsx:17`, rows `dash-order`, `dash-policy`; `idle-stock` moves to tab 2)

**Today:** an action card plus `ReorderRecommendationWidget` (`Charts.jsx:3271`). `PolicyComparisonWidget` (`Charts.jsx:3519`) is hidden (`SHOW_POLICY_CARD = false`, `Dashboard.jsx:231`). `IdleStockCard` sits here.

| # | Change | Frontend | Data | Adviser | Size |
|---|---|---|---|---|---|
| 5.1 | Orders product by product: the 8 most urgent with a Need (target) column, the total in the footer ("Total, all 64 products"), "Review in Reorder" | `ReorderRecommendationWidget` | Served (`reorder_preview` / `/recommendations`) | F1 | S |
| 5.2 | Rules legend beside the status, using Reorder-v2's words: Critical = Could run out (on hand < safety stock), Urgent = Running low (safety stock ≤ on hand < target). The text comes from `labels.js:66-67,144-145` | same; the same legend on Reorder (Reorder-v2) | none | H2 | S |
| 5.3 | **Our plan vs SSM's 3-week rule, in pieces, by class.** Turn the card on once D7 is settled. **The headline's sign comes from `target_vs_rule_pct`:** the comment at `dashboard.py:2455-2458` records the targets holding 18.2% *more* than the rule, while the mockup's sample says "16% less" | `SHOW_POLICY_CARD` (`Dashboard.jsx:231`); `PolicyComparisonWidget`; by class needs B5-style grouping | Served (`policy_comparison`: `lp_target_stock_units`, `rule_stock_units`, `target_vs_rule_pct`). By class is a new field | A2a | S |

## Backend fields (existing routes only; new modules)

Proposed modules: `backend/dashboard_pieces.py` (B1–B5) and `backend/forecast_breakdown.py` (B7, B9), called from `routers/dashboard.py`. B6 lives in `routers/dashboard_range.py`. Each comes with a test in `tests/backend/`.

| ID | Route | Fields | Built from (read only) | For |
|---|---|---|---|---|
| B1 | `GET /dashboard` | Latest month: sold and stock pieces, each with the previous month and the same month last year (null plus reason when no count); more than needed {pieces, products, value}; could run out {products, pieces short, not counted}; above-rule pieces for this month and last | `marts.pieces_by_period` (:325), `marts.stock_pieces_at` (:429), `marts.stock_pieces_by_product` (:470), the plan rows | 1.1–1.6 |
| B2 | `GET /dashboard` | Monthly series for the range: sold pieces, sold a year earlier, month-end stock pieces, rule pieces, above-rule and below-rule pieces summed product by product, products above and below, weeks in the month. Unilever only; Del Monte null with a reason | `marts.product_sales` (:791, per product and month, pieces only when the unit is confirmed), `marts.stock_pieces_by_product` | 2.1, 2.3, 2.5 |
| B3 | `GET /dashboard` | Per product for the plan month: name, class, on hand, in the count, safety stock, target stock, rule pieces; top 10 each way plus totals | plan rows plus B2's per-product reads | 2.4 |
| B4 | `GET /dashboard` | Value at last purchase price of the pieces above target: total, top 5, others | the same per-product rows plus the stock pesos basis `marts.stock_detail` uses (:846) | 2.6 |
| B5 | `GET /dashboard` | Class share of pieces sold and of stock pieces (and, for 5.3, rule and target by class) | B2 reads joined to the ABC classes | 3.1, 5.3 |
| B6 | `GET /dashboard/class-changes` | Equal-months windows (0.4); pieces and price per piece (built 2026-11-30) | `marts.class_changes` and `marts.product_yoy`, both unchanged | 3.2 |
| B7 | `GET /dashboard` | Plan-month forecast by product: top N plus others, model per product | the gated rows `portfolio_forecast` already reads | 4.2 |
| B8 | `GET /dashboard/accuracy` | By months-of-sales group: products, model, its WAPE, the 3-month average's, repeat-last-month's; from stored backtests, otherwise pinned figures only | stored backtests | 4.6 |
| B9 | `GET /dashboard` | Over the plan month: models' level before the factor, calendar effect, treatment effect | `Forecast_Result` model parameters | 4.5 |

## Decisions needed before the build

| # | Decision | Why it blocks | Default in the mockup | Who | By |
|---|---|---|---|---|---|
| D2b | **Which 3-week rule.** The code and mockup have three: (1) `marts.stock_detail` uses 3 × the 12-month average weekly **pesos** (the current Stock cover card's "above the rule"); (2) the policy comparison uses 3 × the plan month's forecast in pieces; (3) the mockup chart uses 3 × that month's pieces sold | 2.1, 2.3, 2.4 and 1.3 must use one rule and say which | (3) for past months (the line moves with demand, A2), (2) for the plan month; (1) retired from the Summary | team, Audrey | Tue 1 Dec |
| D3 | "More than needed" = on hand > target stock | 1.5, 2.4, 5.2 | yes, display only (`stock_status.py` is in the closure) | Audrey, Kelvin | Wed 2 Dec |
| D7 | Plan level against the rule: target stock (mockup) or safety stock | 5.3 | target stock | Audrey | Thu 3 Dec |
| H1 | Top sellers by pieces by default | SKU Management (outside the Dashboard) | pieces | team | Thu 3 Dec |

## Order of work

| Day | Work |
|---|---|
| Tue 1 Dec | Recon R1–R6 (Part 2 of the earlier plan); decide D2b; Step 0; work on served data: 1.2, 1.6, 1.7, 1.9, 3.2 (pieces columns), 4.1, 4.3, 4.4, 5.1, 5.2. Kelvin starts B1–B3 |
| Wed 2 Dec | Tab 1 with B1; tab 2 with B2–B4 (2.1–2.6) |
| Thu 3 Dec | Tab 3 (B5, B6); tab 4 (4.2 with B7, 4.5); 5.3 after D7 |
| Fri 4 Dec | 4.6 (or the Chapter 4 figure only); the other pages (ABC, SKU Forecast, SKU Management, Reorder-v2, Reference Guide) |
| Sat 5 Dec | Checks, merge into `kelvin-be` through Kelvin, deploy, rehearsal |
| Sun 6 Dec | Defence |

If time runs short, cut in this order: 4.6 (keep the Chapter 4 figure), 4.5, 2.5's turnover box, 3.3.

## Checks for each tab before it is called done

- The tab's own tests: `npm test` for touched `*.test.js`, and pytest for new backend modules.
- `tests/test_demo_rehearsal.py` still passes, proving no closure file was edited.
- Three sampled products: the tab's figures equal a read-only query.
- The plan still reads 115 rows / 330,212 pieces (`tests/invariants/test_a_plan_agreement.py`).
- Every chart names its unit in the title and on the axis; nothing nets above against below.
- With Del Monte picked, every pieces card shows its reason.
