# How we tested: one entry per chart (defense sheet)

> **Dated record (2026-12-04).** Counts are as of that day's run (plan: cycle March 2026, lp_run 11). Charts: `reports/figures/colour/`. Full captions: `reports/figures/colour/FIGURES_COLOUR_MANIFEST.md`.

**Terms.** WAPE: total miss divided by total actual. MAPE: average percentage miss per month. MASE: the miss compared with "repeat last month"; below 1 is better than that. Tier A: Unilever Class A as of February 2026, including products added as new. Interval: a 95% bootstrap range (products resampled).

**"Check" for charts a–q.** `scripts/manuscript_figures.py` compares plotted values with the manuscript values written into that script (October 2026 edit lists). A chart that differs is marked HELD. This checks agreement with that text, not that the text is right. Charts r–v have no such check.

All a–q scripts: `scripts/manuscript_figures.py` (function `fig_<letter>`), drawn in colour by `reports/figures/colour/make_colour_figures.py`.

## Descriptive

### a. Pieces sold and stock on hand, by month
- Question: how did pieces sold and stock held move over the last year?
- Procedure: monthly total of real sales pieces; stock is the count taken after each month, at last purchase price.
- Pass rule: none (descriptive). Check: Table 4.2.2, exact. HELD.
- Sample: all Unilever products with a sale that month; March 2025 – February 2026.
- Script: `fig_a`.
- Does not show: why they moved; stock is counted in Ilocos Sur, sales are La Union's; 2 March count unconfirmed.

### b. Annual sales value and volume
- Question: did pesos and pieces move together from year to year?
- Procedure: yearly totals, indexed to 2023 = 100.
- Pass rule: none. Check: Table 4.2.3, exact. Passes.
- Sample: all Unilever products sold in each year; 2023, 2024, 2025.
- Script: `fig_b`.
- Does not show: prices or product mix behind the gap; 2026 (two months only).

### c. Sales by category
- Question: which categories earn the revenue?
- Procedure: last 12 months' revenue per category; a negative month counts as 0.
- Pass rule: none. Check: Table 4.2.4, to the peso. HELD.
- Sample: 16 categories; March 2025 – February 2026.
- Script: `fig_c` (route `GET /category-trends`).
- Does not show: year-on-year change or trend.

### d. ABC Pareto curve
- Question: how concentrated is revenue, and which products are Class A?
- Procedure: rank by 12-month revenue; A up to 80% of the running total, B to 95%, C the rest; add new products that are A on the last 3 months.
- Pass rule: top 20% of products must earn 75–85% (214 products, 84.8%: passes). Check: Table 4.2.5. HELD.
- Sample: 1,068 ranked of 2,098 products on file; March 2025 – February 2026.
- Script: `fig_d`; classes from `analytics/classification/orchestrate_abc.py`.
- Does not show: the 1,030 products with no class (no positive revenue in the 12 months).

### e. Movement (FSN) by ABC class
- Question: are high-revenue products also the ones that sell often?
- Procedure: N = no sale in the last 6 months; F = average gap between sale months under 1.32 and at least 3 sale months; else S.
- Pass rule: none. Check: Table 4.2.7, exact. HELD.
- Sample: 1,068 classed products (A 177, B 226, C 665); March 2025 – February 2026.
- Script: `fig_e`; rule in `analytics/classification/fsn.py`.
- Does not show: the 1,030 products with no class (no positive revenue in the 12 months; 329 never sold, 624 none in 12 months, 77 no positive revenue); quantities.

### f. Del Monte monthly sales
- Question: what Del Monte history do we actually have?
- Procedure: monthly total of real sell-out pesos; months never collected are drawn as gaps, not zero.
- Pass rule: none. Check: Table 4.2.10. Passes.
- Sample: 17 collected months of 36; January 2023 – December 2025.
- Script: `fig_f`.
- Does not show: products (none exist); categories before and after January 2025 do not match.

## Predictive

### g. Model bake-off (from stored output, 2026-09-02)
- Question: which forecasting method misses least?
- Procedure: forecast one month ahead for each of the last 6 months, refitting each time; median MASE across products.
- Pass rule: no win rule. Lower is better; below 1 beats "repeat last month". Check: Table 4.2.13. Passes.
- Sample: 89 evaluable Tier A products (of 132 at the time); Holt-Winters 62, seasonal SARIMA 49.
- Script: `scripts/model_bakeoff.py` (run 2026-09-01); drawn by `fig_g`.
- Does not show: significance. Paired tests (none beat MA3 at p < 0.05): 4 candidates on this test (`reports/PRODUCTION_MODEL_DECISION.md`), more on an 80/20 split (`reports/BAKEOFF_8020_PROTOCOL.md`).

### h. Forecast against actual, by month
- Question: how close was the monthly total forecast?
- Procedure: backtest; each month forecast from earlier months only, then summed over products.
- Pass rule: none. Check: Table 4.2.18. HELD.
- Sample: forecast products only, 152–178 a month (219 in all); March 2025 – February 2026.
- Script: `fig_h`; rows stored by `scripts/accuracy_as_served.py`.
- Does not show: per-product error, which is much larger; live performance. Actuals are 90.8% of chart a's.

### i. Monthly WAPE
- Question: how large was the error each month?
- Procedure: sum of |forecast − actual| over products, divided by the sum of actual pieces.
- Pass rule: none. Check: Table 4.2.18. HELD.
- Sample: as chart h.
- Script: `fig_i`.
- Does not show: error in pesos; months before March 2025. It is not the median product WAPE.

### j. Surplus against shortage (pesos)
- Question: did we miss high or low, and what was the miss worth?
- Procedure: each product's miss times its average selling price; forecast above actual = surplus, below = shortage.
- Pass rule: none. Check: Table 4.2.18, within 1 peso. HELD.
- Sample: as chart h, products that have a price.
- Script: `fig_j`.
- Does not show: real stockouts or overstock. These are forecast misses, not stock outcomes.

### k. MASE per product
- Question: for how many products does the forecast beat "repeat last month"?
- Procedure: one-month-ahead holdout on the last 20% of each product's history.
- Pass rule: MASE below 1 (108 of 167 pass). Check: Table 4.2.15. HELD.
- Sample: 167 Tier A products with a score; forecast for March 2026.
- Script: `fig_k`.
- Does not show: the 10 Tier A products without a score.

### l. Half-year block tests (from stored output, 2026-09-22)
- Question: does any alternative beat MA3 consistently, by history length?
- Procedure: per half-year, compare median product WAPE with MA3's; 1,000 resamples.
- Win: interval of the difference below 0 AND more products better than worse. Loss is the mirror; else Tie; under 5 products, not testable. No multiple-test correction.
- Sample: Tier A, split by sales months (3–11, 12–23, 24+); five blocks, October 2023 – February 2026.
- Script: `reports/experiment_artifacts/scripts/candidate_followup_2026-09-22/cells_all.py`; drawn by `fig_l`.
- Does not show: size of a win; 17 of 36 versions (none won a block). HELD: the script's 0/4/1 is the served average on all lengths pooled; long histories give 0/2/0.

### p. Where the forecast error went
- Question: how much error was over-buying, and how much did safety stock cover?
- Procedure: split each product-month miss into over-forecast, under-forecast within safety stock, and under beyond it.
- Pass rule: none. Check: pinned totals match; values published 2026-10-24 do not. HELD.
- Sample: 4,260 Tier A product-months, 291 products; January 2024 – February 2026.
- Script: `fig_p` (rows `mart.error_decomposition_row`).
- Does not show: recorded stockouts; "beyond safety stock" is possible exposure.

### q. Concentration of exposure
- Question: do a few products carry most of the risk?
- Procedure: rank products by pesos beyond safety stock; running share.
- Pass rule: none. Check: the 2026-10-24 published total. HELD.
- Sample: 208 products with any exposure; January 2024 – February 2026.
- Script: `fig_q`.
- Does not show: products with none; lost sales actually observed.

### s. Accuracy by population (from stored output, 2026-12-03)
- Question: how does accuracy change with which products are counted?
- Procedure: median product MAPE (10,000 resamples), pooled WAPE, median MASE, one month ahead.
- Pass rule: none; reporting only.
- Sample: all scored 219 (MAPE 206), forecastable 176, decided in advance 189 (MAPE 187), order plan 97; March 2025 – February 2026.
- Script: `scripts/evaluation_metrics.py` (pinned file); drawn in the colour script.
- Does not show: intervals for WAPE or MASE; live performance.

### u. Forecast range calibration (from stored output, 2026-12-03)
- Question: when we say a range covers about 90%, does it?
- Procedure: range = forecast ± 1.645 × holdout error; count how often the actual falls inside.
- Pass rule: a replacement method had to be within 3 points of 50, 80 and 90%. The chart shows the stored range.
- Sample: planned 108 (576 held-out product-months); scored 206 (965 held out, 1,727 over the year).
- Script: `reports/experiment_artifacts/scripts/prescriptive_sweep_2026-12-03/g2_intervals/calib.py` (its inputs are not in git).
- Does not show: ranges more than one month ahead; April 2026 actuals (none).

## Prescriptive

### m. Order plan by urgency
- Question: how urgent is the March 2026 order?
- Procedure: Critical = stock below safety stock; Urgent = below target stock; Planned = the rest.
- Pass rule: none. Check: plan totals (108 rows, 323,868 pieces). Passes.
- Sample: 108 products, 61 with an order; stock count of 2 March 2026.
- Script: `fig_m`.
- Does not show: whether the order turned out right (no April result exists).

### n. Order plan by category
- Question: where does the order go?
- Procedure: the same plan rows, summed by product category.
- Pass rule: none. Check: category totals. Passes.
- Sample: 108 products, 8 categories; cycle March 2026.
- Script: `fig_n`.
- Does not show: pesos; products outside the plan.

### o. Plan against the 3-week rule
- Question: does the plan hold more or less stock than SSM's rule?
- Procedure: target stock, and average and peak stock in pesos, for both; rule read as a peak.
- Pass rule: none. Check: Table 4.2.22. HELD.
- Sample: 108 products; cycle March 2026.
- Script: `fig_o` (route `GET /policy-comparison`).
- Does not show: freed capital (none claimed). Weekly ordering is assumed; prices unconfirmed by SSM.

### r. Plan against the rule, simulated (from stored output, 2026-12-03)
- Question: replaying past months, which holds less stock and loses fewer sales?
- Procedure: simulate stock month by month under each; paired difference, 10,000 resamples.
- Pass rule: none. A difference counts only if its interval excludes 0.
- Sample: 94 products; 1,015 product-months (March 2025 – February 2026), 526 held out (September 2025 on).
- Script: `reports/experiment_artifacts/scripts/prescriptive_sweep_2026-12-03/inventory/inv.py` (its test harness and inputs are not in git).
- Does not show: real outcomes; demand lost in real life is not recorded.

### t. Supply shortage scenarios (from stored output, 2026-12-03)
- Question: if the supplier caps us, would a simpler rationing rule do better than the plan's LP?
- Procedure: cap supply at 10–25% of prior-year monthly pieces; compare three rules with the served LP.
- Win: held out, lost sales lower (whole interval below 0), stock not significantly higher, and the 12-month window agrees. None won.
- Sample: 526 product-months, 94 products; September 2025 – February 2026; 2,000 resamples.
- Script: `reports/experiment_artifacts/scripts/prescriptive_sweep_2026-12-03/f1_supply/run_f1.py` (its test harness and inputs are not in git).
- Does not show: how often such a cap happens. The LP line has no interval: it is the reference.

### v. All 127 alternatives, Holm-corrected (from stored output, 2026-12-03)
- Question: after testing many alternatives, did any truly beat what we serve?
- Procedure: each has a two-sided p value; Holm raises the bar because 127 were tried.
- Pass: meet the win rule set in advance AND survive the correction. Result: none; 71 differ significantly but are not wins.
- Sample: 108 planned or 206 scored products; settings chosen July 2024 – August 2025, tested September 2025 – February 2026.
- Script: `reports/experiment_artifacts/scripts/prescriptive_sweep_2026-12-03/holm3.py --with-addendum5` (its harness and inputs are not in git).
- Does not show: direction or size of each difference; untried alternatives.

## Why each model is on charts g and l

Chapter 3 names MA3, TSB, XGBoost (served averaged with MA3) and SARIMA as candidates, and Naive only as the yardstick for MASE. "Served" means the dashboard uses that version.

| Model on the chart | g | l | Why it is there |
|---|---|---|---|
| MA3 (`ma3`) | yes | baseline | Chapter 3 candidate; bake-off model; served for short histories and as fallback |
| TSB (`tsb`) | yes | yes | Chapter 3 candidate; bake-off model; served for 12–23 months |
| ARIMA(1,1,1) (`sarima_plain`) | yes | yes | Chapter 3 candidate (SARIMA); bake-off model |
| Seasonal SARIMA (`sarima_seasonal`) | yes | not run | Chapter 3 candidate (SARIMA); bake-off model |
| Naive (`naive`) | yes | yes | Bake-off model; Chapter 3's MASE yardstick |
| Holt-Winters, SBA (two settings), Theta, SES, MA6, Holt, damped Holt, Croston, seasonal naive, mean, drift | yes | yes | Bake-off models |
| XGBoost + MA3, trained on class A (`ens_xgb_ma3@A`) | no | yes | Chapter 3 candidate; served-model version (24+ months) |
| XGBoost + MA3, trained on classes A–C (`ens_xgb_ma3@ABC`) | no | yes | Served-model version; had a block Win |
| XGBoost alone, two loss settings (`xgb_abs@A`, `xgb_sq@A`) | no | yes | Chapter 3 candidate (XGBoost); had a block Win |

- **Not on g:** XGBoost and auto-ARIMA were tested separately (`reports/xgboost_bakeoff_unilever_tierA.csv`, `reports/arima_bakeoff_unilever_tierA.csv`). Neither had a lower median MASE than MA3 in its own file.
- **Not on l:** 17 of 36 versions (`reports/experiment_artifacts/cells_all.csv`). None won a block; `ens_4global@ABC`, `rf@A` and `xgb_abs@ABC` had a Win on the long-history months pooled.
