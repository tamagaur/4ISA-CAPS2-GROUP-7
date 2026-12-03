# Manuscript changes: merged re-codes (R1) and partial counts (R2), 2026-12-02

Dated record (2026-12-02, Phase 2a of Yuan's decisions R1-R4; Phase 2b rows filled 2026-12-03; commit beside this file). For whoever updates Chapters 4 and 5.

**What changed in the data.** Yuan merged the 38 HIGH re-code pairs (analytics/recode_pairs_confirmed.csv): each old product code's sales and stock counts are now counted under the code that replaced it, everywhere (classification, forecasts, backtests, the plan, the dashboard). The 63 MEDIUM pairs are not merged. Mar 2024 and Apr 2024 are flagged as partial stock counts, as May 2025 was (R2). The pairs are Yuan's decision; SSM has not confirmed them.

**Where the 'after' values come from.** A copy of live (backup full_backup_20261130T163346Z, restored locally) with the merge applied by `python -m scripts.apply_recode_merge --local` from this commit, and measured with the repository's own figure code. Live itself is changed in Phase 3; until then live still shows the 'before' column. Every 'before' value equals the pins of 18e0237.

**Does any conclusion change?** Not in direction, and none loses significance (section 1). The Holm test over all 127 alternatives, the band coverage, the bootstrap intervals and the supply-shortage scenarios were re-run on the merged data in Phase 2b (2026-12-03; section 9). One wording in the chapter pack is wrong and was wrong before the merge too: "all in the losing direction" (section 9.4).

## 1. Conclusions (Chapters 4-5)

| Conclusion | Before | After | Direction |
|---|---|---|---|
| The plan holds less stock than SSM's 3-week rule (target stock vs rule) | -12.3% | -11.8% | unchanged (still below) |
| Average stock below the rule, rule read as peak (pesos) | -9.6% | -10.8% | unchanged |
| Peak stock above the rule, rule read as peak (pesos) | +12.0% | +11.0% | unchanged |
| Forecast accuracy (pooled WAPE, as served, calendar) | 28.87% | 28.21% | slightly better |
| No alternative passes Holm (127 alternatives) | 0 pass (H1 and H2); 70 differ significantly; 1 nominal win (2e, p 0.0048) | 0 pass (H1 and H2); 71 differ significantly; 0 nominal wins | unchanged (none passes) |
| **The chapters' headline** (Chapter 4 prescriptive evaluation, Chapter 5): plan stock minus rule, %, 12 months Mar 2025-Feb 2026 (Figure r) | +3.2 [-1.5, +7.7] | +2.7 [-1.7, +7.3] | unchanged (interval still crosses 0: about the same stock) |
| **The chapters' headline**: plan lost sales minus rule, %, 12 months (Figure r) | -39.9 [-58.3, -24.4] ("40% fewer, 24% to 58%") | -40.3 [-59.2, -23.9] ("40% fewer, 24% to 59%") | unchanged |
| Plan vs rule, held out Sep 2025-Feb 2026 (not the headline): plan stock minus rule, % (Figure r) | +8.9 [+1.5, +17.5] | +9.1 [+1.9, +17.7] | unchanged (more stock, significant before and after) |
| Plan vs rule, held out (not the headline): plan lost sales minus rule, % (Figure r) | -57.3 [-86.3, -34.1] | -56.5 [-82.0, -30.8] | unchanged (fewer lost sales, significant) |
| Plan vs rule, held out: stock the rule needs to match the plan's fill rate, PHP M/month (Figure r) | 7.50 [0.53, 11.27] | 5.95 [0.02, 10.40] | unchanged (still above 0; the lower bound is now close to 0) |

## 2. The March 2026 plan (Tables 4.2.19, 4.2.20, 4.2.22; plan totals in the text)

| Figure | Before | After |
|---|---:|---:|
| Rows in the plan | 115 | 108 |
| Rows ordering more than 0 | 64 | 61 |
| Order, pieces | 330,212 | 323,868 |
| Critical: rows | 15 | 12 |
| Critical: ordering | 15 | 12 |
| Critical: pieces | 58,832 | 51,088 |
| Urgent: rows | 5 | 5 |
| Urgent: pieces | 33,328 | 35,004 |
| Planned: rows | 95 | 91 |
| Planned: ordering | 44 | 44 |
| Planned: pieces | 238,052 | 237,776 |
| Safety stock, pieces | 466,159 | 463,051 |
| Target stock, plan, pieces | 888,137 | 885,786 |
| Target stock, 3-week rule, pieces | 791,209 | 792,629 |
| Products the plan holds below the rule | 48 | 46 |
| Products compared | 115 | 108 |
| Target vs rule (%) | -12.30 | -11.80 |

Plan vs rule in pesos (Table 4.2.22 and its text):

| Reading | Before | After |
|---|---:|---:|
| rule read as peak, average: lp stock pesos | 6,675,571 | 6,655,630 |
| rule read as peak, average: rule stock pesos | 7,384,586 | 7,463,190 |
| rule read as peak, average: difference pesos | -709,015 | -807,561 |
| rule read as peak, average: pct vs rule | -9.60 | -10.80 |
| rule read as peak, peak: lp stock pesos | 9,924,781 | 9,939,424 |
| rule read as peak, peak: rule stock pesos | 8,861,503 | 8,955,828 |
| rule read as peak, peak: difference pesos | 1,063,278 | 983,595 |
| rule read as peak, peak: pct vs rule | 12 | 11 |
| rule read as average, average: lp stock pesos | 6,675,571 | 6,655,630 |
| rule read as average, average: rule stock pesos | 8,861,503 | 8,955,828 |
| rule read as average, average: difference pesos | -2,185,932 | -2,300,199 |
| rule read as average, average: pct vs rule | -24.70 | -25.70 |
| rule read as average, peak: lp stock pesos | 9,924,781 | 9,939,424 |
| rule read as average, peak: rule stock pesos | 10,338,421 | 10,448,467 |
| rule read as average, peak: difference pesos | -413,639 | -509,043 |
| rule read as average, peak: pct vs rule | -4 | -4.90 |

## 3. Classification and forecasts (Tables 4.2.5, 4.2.7, 4.2.13, 4.2.15; Figures d, e, k)

| Figure | Before | After |
|---|---:|---:|
| Tier A (Class A, t12m_new) as of 2026-02 | 189 | 177 |
| Class B as of 2026-02 | 230 | 226 |
| Class C as of 2026-02 | 672 | 665 |
| Forecast rows, March 2026 | 189 | 177 |
| Forecasts with status ok | 175 | 167 |
| MASE below 1 (the plan's entry test) | 115 | 108 |
| Median MASE | 0.7550 | 0.7560 |
| Forecast total, pieces | 1837120.87 | 1837349.64 |

## 4. Accuracy (the six metrics, docs/EVALUATION_METRICS.md; the headline in docs/ACCURACY_AS_SERVED.md; Table 4.2.18; Figures h-j, s)

| Figure | Before | After |
|---|---:|---:|
| metrics: card.all_scored.MAE | 3,898.11 | 3,959.74 |
| metrics: card.all_scored.MAE_product_months | 2,052 | 1,990 |
| metrics: card.all_scored.MAE_products | 233 | 219 |
| metrics: card.all_scored.MAPE | 0.3870 | 0.3730 |
| metrics: card.all_scored.MAPE_mean | 10.57 | 9.82 |
| metrics: card.all_scored.MAPE_product_months | 1,839 | 1,816 |
| metrics: card.all_scored.MAPE_products | 218 | 206 |
| metrics: card.all_scored.MASE | 0.7178 | 0.7171 |
| metrics: card.all_scored.MASE_mean | 0.8273 | 0.8371 |
| metrics: card.all_scored.MASE_mean_without_sku | 0.8280 | 0.8371 |
| metrics: card.all_scored.MASE_mean_without_sku_products | 189 | 186 |
| metrics: card.all_scored.MASE_product_months | 1,871 | 1,846 |
| metrics: card.all_scored.MASE_products | 190 | 186 |
| metrics: card.all_scored.MASE_share_below_1 | 0.7474 | 0.7419 |
| metrics: card.all_scored.R2 | 0.2985 | 0.2678 |
| metrics: card.all_scored.R2_mean | 0.2430 | 0.2286 |
| metrics: card.all_scored.R2_mean_without_sku | 0.2430 | 0.2286 |
| metrics: card.all_scored.R2_mean_without_sku_products | 203 | 194 |
| metrics: card.all_scored.R2_product_months | 2,010 | 1,953 |
| metrics: card.all_scored.R2_products | 203 | 194 |
| metrics: card.all_scored.R2_share_above_0 | 0.7537 | 0.7423 |
| metrics: card.all_scored.RMSE | 11,551.29 | 11,602.00 |
| metrics: card.all_scored.RMSE_product_months | 2,052 | 1,990 |
| metrics: card.all_scored.RMSE_products | 233 | 219 |
| metrics: card.all_scored.WAPE | 0.3195 | 0.3089 |
| metrics: card.all_scored.WAPE_product_months | 2,052 | 1,990 |
| metrics: card.all_scored.WAPE_products | 233 | 219 |
| metrics: card.all_scored.mean_actual_pieces | 12,199.66 | 12,817.81 |
| metrics: card.all_scored.product_months | 2,052 | 1,990 |
| metrics: card.all_scored.products | 233 | 219 |
| metrics: card.forecastable.MAE | 3,881.59 | 3,986.27 |
| metrics: card.forecastable.MAE_product_months | 1,647 | 1,678 |
| metrics: card.forecastable.MAE_products | 179 | 176 |
| metrics: card.forecastable.MAPE | 0.3242 | 0.3204 |
| metrics: card.forecastable.MAPE_mean | 0.5166 | 0.5236 |
| metrics: card.forecastable.MAPE_product_months | 1,577 | 1,605 |
| metrics: card.forecastable.MAPE_products | 179 | 176 |
| metrics: card.forecastable.MASE | 0.7216 | 0.7108 |
| metrics: card.forecastable.MASE_mean | 0.8491 | 0.8551 |
| metrics: card.forecastable.MASE_mean_without_sku | 0.8503 | 0.8551 |
| metrics: card.forecastable.MASE_mean_without_sku_products | 144 | 151 |
| metrics: card.forecastable.MASE_product_months | 1,516 | 1,577 |
| metrics: card.forecastable.MASE_products | 145 | 151 |
| metrics: card.forecastable.MASE_share_below_1 | 0.7310 | 0.7351 |
| metrics: card.forecastable.R2 | 0.2723 | 0.2688 |
| metrics: card.forecastable.R2_mean | 0.2079 | 0.2162 |
| metrics: card.forecastable.R2_mean_without_sku | 0.2079 | 0.2162 |
| metrics: card.forecastable.R2_product_months | 1,622 | 1,656 |
| metrics: card.forecastable.R2_share_above_0 | 0.7516 | 0.7391 |
| metrics: card.forecastable.RMSE | 11,855.54 | 11,783.49 |
| metrics: card.forecastable.RMSE_product_months | 1,647 | 1,678 |
| metrics: card.forecastable.RMSE_products | 179 | 176 |
| metrics: card.forecastable.WAPE | 0.2938 | 0.2907 |
| metrics: card.forecastable.WAPE_product_months | 1,647 | 1,678 |
| metrics: card.forecastable.WAPE_products | 179 | 176 |
| metrics: card.forecastable.mean_actual_pieces | 13,209.80 | 13,710.51 |
| metrics: card.forecastable.product_months | 1,647 | 1,678 |
| metrics: card.forecastable.products | 179 | 176 |
| metrics: card.order_plan.MAE | 3,351.53 | 3,550.69 |
| metrics: card.order_plan.MAE_product_months | 1,010 | 1,032 |
| metrics: card.order_plan.MAE_products | 100 | 97 |
| metrics: card.order_plan.MAPE | 0.2721 | 0.2743 |
| metrics: card.order_plan.MAPE_mean | 0.3071 | 0.3032 |
| metrics: card.order_plan.MAPE_product_months | 1,005 | 1,027 |
| metrics: card.order_plan.MAPE_products | 100 | 97 |
| metrics: card.order_plan.MASE | 0.6261 | 0.6136 |
| metrics: card.order_plan.MASE_mean | 0.6535 | 0.6446 |
| metrics: card.order_plan.MASE_mean_without_sku | 0.6535 | 0.6446 |
| metrics: card.order_plan.MASE_mean_without_sku_products | 83 | 87 |
| metrics: card.order_plan.MASE_product_months | 935 | 984 |
| metrics: card.order_plan.MASE_products | 83 | 87 |
| metrics: card.order_plan.MASE_share_below_1 | 0.9398 | 0.9425 |
| metrics: card.order_plan.R2 | 0.3314 | 0.3284 |
| metrics: card.order_plan.R2_mean | 0.2789 | 0.2766 |
| metrics: card.order_plan.R2_mean_without_sku | 0.2789 | 0.2766 |
| metrics: card.order_plan.R2_mean_without_sku_products | 96 | 94 |
| metrics: card.order_plan.R2_product_months | 1,005 | 1,027 |
| metrics: card.order_plan.R2_products | 96 | 94 |
| metrics: card.order_plan.R2_share_above_0 | 0.8333 | 0.8085 |
| metrics: card.order_plan.RMSE | 9,019.58 | 8,962.38 |
| metrics: card.order_plan.RMSE_product_months | 1,010 | 1,032 |
| metrics: card.order_plan.RMSE_products | 100 | 97 |
| metrics: card.order_plan.WAPE | 0.2817 | 0.2763 |
| metrics: card.order_plan.WAPE_product_months | 1,010 | 1,032 |
| metrics: card.order_plan.WAPE_products | 100 | 97 |
| metrics: card.order_plan.mean_actual_pieces | 11,898.59 | 12,851.84 |
| metrics: card.order_plan.product_months | 1,010 | 1,032 |
| metrics: card.order_plan.products | 100 | 97 |
| metrics: full.all_scored.MAE | 4,020.51 | 4,061.88 |
| metrics: full.all_scored.MAE_product_months | 4,370 | 4,260 |
| metrics: full.all_scored.MAE_products | 310 | 291 |
| metrics: full.all_scored.MAPE | 0.4832 | 0.4553 |
| metrics: full.all_scored.MAPE_mean | 12.17 | 12.38 |
| metrics: full.all_scored.MAPE_product_months | 3,793 | 3,752 |
| metrics: full.all_scored.MAPE_products | 295 | 279 |
| metrics: full.all_scored.MASE | 0.8684 | 0.8513 |
| metrics: full.all_scored.MASE_mean | 1.00 | 1.03 |
| metrics: full.all_scored.MASE_mean_without_sku | 1.00 | 1.03 |
| metrics: full.all_scored.MASE_mean_without_sku_products | 193 | 186 |
| metrics: full.all_scored.MASE_product_months | 3,250 | 3,194 |
| metrics: full.all_scored.MASE_products | 193 | 186 |
| metrics: full.all_scored.MASE_share_below_1 | 0.5907 | 0.5806 |
| metrics: full.all_scored.R2 | 0.2558 | 0.2444 |
| metrics: full.all_scored.R2_mean | 0.1558 | 0.2325 |
| metrics: full.all_scored.R2_mean_without_sku | 0.2464 | 0.2325 |
| metrics: full.all_scored.R2_mean_without_sku_products | 278 | 260 |
| metrics: full.all_scored.R2_product_months | 4,325 | 4,214 |
| metrics: full.all_scored.R2_products | 279 | 260 |
| metrics: full.all_scored.R2_share_above_0 | 0.7348 | 0.7423 |
| metrics: full.all_scored.RMSE | 11,785.79 | 11,799.93 |
| metrics: full.all_scored.RMSE_product_months | 4,370 | 4,260 |
| metrics: full.all_scored.RMSE_products | 310 | 291 |
| metrics: full.all_scored.WAPE | 0.2887 | 0.2821 |
| metrics: full.all_scored.WAPE_product_months | 4,370 | 4,260 |
| metrics: full.all_scored.WAPE_products | 310 | 291 |
| metrics: full.all_scored.mean_actual_pieces | 13,928.10 | 14,400.82 |
| metrics: full.all_scored.product_months | 4,370 | 4,260 |
| metrics: full.all_scored.products | 310 | 291 |
| metrics: full.forecastable.MAE | 4,108.94 | 4,185.75 |
| metrics: full.forecastable.MAE_product_months | 3,168 | 3,288 |
| metrics: full.forecastable.MAE_products | 217 | 214 |
| metrics: full.forecastable.MAPE | 0.3662 | 0.3437 |
| metrics: full.forecastable.MAPE_mean | 0.7912 | 0.8163 |
| metrics: full.forecastable.MAPE_product_months | 2,977 | 3,096 |
| metrics: full.forecastable.MAPE_products | 217 | 214 |
| metrics: full.forecastable.MASE | 0.9434 | 0.9263 |
| metrics: full.forecastable.MASE_mean | 1.09 | 1.10 |
| metrics: full.forecastable.MASE_mean_without_sku | 1.09 | 1.10 |
| metrics: full.forecastable.MASE_mean_without_sku_products | 128 | 135 |
| metrics: full.forecastable.MASE_product_months | 2,365 | 2,514 |
| metrics: full.forecastable.MASE_products | 128 | 135 |
| metrics: full.forecastable.MASE_share_below_1 | 0.5547 | 0.5481 |
| metrics: full.forecastable.R2 | 0.1764 | 0.1593 |
| metrics: full.forecastable.R2_mean | 0.0062 | 0.1515 |
| metrics: full.forecastable.R2_mean_without_sku | 0.1366 | 0.1515 |
| metrics: full.forecastable.R2_mean_without_sku_products | 192 | 189 |
| metrics: full.forecastable.R2_product_months | 3,135 | 3,252 |
| metrics: full.forecastable.R2_products | 193 | 189 |
| metrics: full.forecastable.R2_share_above_0 | 0.6839 | 0.6984 |
| metrics: full.forecastable.RMSE | 12,515.58 | 12,286.46 |
| metrics: full.forecastable.RMSE_product_months | 3,168 | 3,288 |
| metrics: full.forecastable.RMSE_products | 217 | 214 |
| metrics: full.forecastable.WAPE | 0.2690 | 0.2645 |
| metrics: full.forecastable.WAPE_product_months | 3,168 | 3,288 |
| metrics: full.forecastable.WAPE_products | 217 | 214 |
| metrics: full.forecastable.mean_actual_pieces | 15,277.05 | 15,827.92 |
| metrics: full.forecastable.product_months | 3,168 | 3,288 |
| metrics: full.forecastable.products | 217 | 214 |
| metrics: full.order_plan.MAE | 4,169.36 | 4,356.65 |
| metrics: full.order_plan.MAE_product_months | 1,796 | 1,876 |
| metrics: full.order_plan.MAE_products | 96 | 92 |
| metrics: full.order_plan.MAPE | 0.2896 | 0.2883 |
| metrics: full.order_plan.MAPE_mean | 0.3453 | 0.3306 |
| metrics: full.order_plan.MAPE_product_months | 1,789 | 1,869 |
| metrics: full.order_plan.MAPE_products | 96 | 92 |
| metrics: full.order_plan.MASE | 0.8217 | 0.7642 |
| metrics: full.order_plan.MASE_mean | 0.8932 | 0.8422 |
| metrics: full.order_plan.MASE_mean_without_sku | 0.8932 | 0.8422 |
| metrics: full.order_plan.MASE_mean_without_sku_products | 64 | 66 |
| metrics: full.order_plan.MASE_product_months | 1,468 | 1,560 |
| metrics: full.order_plan.MASE_products | 64 | 66 |
| metrics: full.order_plan.MASE_share_below_1 | 0.6719 | 0.6818 |
| metrics: full.order_plan.R2 | 0.1856 | 0.1773 |
| metrics: full.order_plan.R2_mean | 0.1449 | 0.1423 |
| metrics: full.order_plan.R2_mean_without_sku | 0.1449 | 0.1423 |
| metrics: full.order_plan.R2_mean_without_sku_products | 92 | 90 |
| metrics: full.order_plan.R2_product_months | 1,791 | 1,872 |
| metrics: full.order_plan.R2_products | 92 | 90 |
| metrics: full.order_plan.R2_share_above_0 | 0.7283 | 0.7333 |
| metrics: full.order_plan.RMSE | 12,475.90 | 12,196.98 |
| metrics: full.order_plan.RMSE_product_months | 1,796 | 1,876 |
| metrics: full.order_plan.RMSE_products | 96 | 92 |
| metrics: full.order_plan.WAPE | 0.2752 | 0.2673 |
| metrics: full.order_plan.WAPE_product_months | 1,796 | 1,876 |
| metrics: full.order_plan.WAPE_products | 96 | 92 |
| metrics: full.order_plan.mean_actual_pieces | 15,147.57 | 16,297.80 |
| metrics: full.order_plan.product_months | 1,796 | 1,876 |
| metrics: full.order_plan.products | 96 | 92 |
| headline_wape.as_served.median_product_wape_served | 0.3855 | 0.3791 |
| headline_wape.as_served.pooled_wape_pcs_served | 0.3012 | 0.2944 |
| headline_wape.as_served.product_months | 4,370 | 4,260 |
| headline_wape.as_served.products | 310 | 291 |
| headline_wape.as_served.surplus_share_of_miss_pesos | 0.5640 | 0.5543 |
| headline_wape.as_served.surplus_share_of_miss_pieces | 0.5699 | 0.5550 |
| headline_wape.as_served.total_wape_pesos_served | 0.1002 | 0.1001 |
| headline_wape.as_served_calendar.median_product_wape_served | 0.3637 | 0.3605 |
| headline_wape.as_served_calendar.pooled_wape_pcs_served | 0.2887 | 0.2821 |
| headline_wape.as_served_calendar.product_months | 4,370 | 4,260 |
| headline_wape.as_served_calendar.products | 310 | 291 |
| headline_wape.as_served_calendar.surplus_share_of_miss_pesos | 0.5295 | 0.5201 |
| headline_wape.as_served_calendar.surplus_share_of_miss_pieces | 0.5344 | 0.5201 |
| headline_wape.as_served_calendar.total_wape_pesos_served | 0.0870 | 0.0823 |

MAPE with the stock-limited months set apart (the error card's variant; R2 moves the 2024-01..2025-08 window):

| Window | Before | R2 only | After (R1 + R2) | Months set apart before / R2 only / after |
|---|---:|---:|---:|---|
| 2025-03_2026-02 | 31.79% | 31.79% | 30.64% | 152 / 152 / 156 |
| 2025-09_2026-02 | 33.80% | 33.80% | 34.37% | 109 / 109 / 105 |
| 2024-01_2025-08 | 33.79% | 34.30% | 33.39% | 348 / 304 / 309 |

| MAPE, no month set apart | Before | After |
|---|---:|---:|
| 2025-03_2026-02 | 32.42% (179 products) | 32.04% (176 products) |
| 2025-09_2026-02 | 33.65% (164 products) | 34.37% (163 products) |
| 2024-01_2025-08 | 36.62% (217 products) | 34.37% (214 products) |

## 5. Error decomposition (Figure p; the text around it)

| Figure | Before | After |
|---|---:|---:|
| tier A.absorbed_pesos | 64,062,674 | 64,301,227 |
| tier A.absorbed_pieces | 5,083,650 | 5,102,635 |
| tier A.beyond_pesos | 43,767,343 | 44,356,954 |
| tier A.beyond_pieces | 3,096,724 | 3,200,539 |
| tier A.exceedance_rate | 0.1950 | 0.1984 |
| tier A.exceeds_safety_stock_months | 852 | 845 |
| tier A.over_pesos | 121,368,986 | 117,754,157 |
| tier A.over_pieces | 9,389,241 | 9,000,427 |
| tier A.product_months | 4,370 | 4,260 |
| tier A.total_error_pieces | 17,569,614 | 17,303,601 |
| tier B.absorbed_pesos | 10,441,205 | 10,708,697 |
| tier B.absorbed_pieces | 336,196 | 349,565 |
| tier B.beyond_pesos | 9,200,798 | 9,340,582 |
| tier B.beyond_pieces | 270,179 | 278,043 |
| tier B.exceedance_rate | 0.1834 | 0.1883 |
| tier B.exceeds_safety_stock_months | 952 | 965 |
| tier B.over_pesos | 20,222,382 | 20,456,380 |
| tier B.over_pieces | 677,050 | 681,710 |
| tier B.product_months | 5,192 | 5,124 |
| tier B.total_error_pieces | 1,283,425 | 1,309,318 |
| tier C.absorbed_pesos | 6,552,272 | 6,598,598 |
| tier C.absorbed_pieces | 159,363 | 155,207 |
| tier C.beyond_pesos | 7,727,168 | 7,751,529 |
| tier C.beyond_pieces | 170,200 | 165,790 |
| tier C.exceedance_rate | 0.1546 | 0.1567 |
| tier C.exceeds_safety_stock_months | 1,807 | 1,820 |
| tier C.over_pesos | 13,464,959 | 13,411,786 |
| tier C.over_pieces | 387,492 | 379,173 |
| tier C.product_months | 11,688 | 11,614 |
| tier C.total_error_pieces | 717,054 | 700,170 |

## 6. Chapter 4 code figures (docs/CHAPTER4_CODE_FIGURES.json)

| Figure | What | Before | After |
|---|---|---:|---:|
| category_gap_pesos | The difference, PHP | 1,542,525 | 1,529,097 |
| category_sum_pesos | Unilever sales March 2025 to February 2026, sum over categories (each row floored at 0, as GET /category-trends), PHP | 392,655,664 | 392,642,236 |
| count_2mar_over_6apr | The planned products of the current March 2026 plan: stock at the 2 March 2026 count over the 6 April count, times | 2.90 | 3 |
| critical_absent_order_pieces | ...the order they carry, pieces | 16,560 | 11,472 |
| critical_absent_products | Critical: products absent from the count, read as 0 | 3 | 2 |
| critical_counted_order_pieces | ...the order they carry, pieces | 42,272 | 39,616 |
| critical_counted_products | Critical (the current March 2026 plan, count of 2 March 2026): products in the count below safety stock | 12 | 10 |
| critical_counted_stock_pieces | ...the stock they hold, pieces | 3,198 | 3,089 |
| critical_total_order_pieces | Critical: total order, pieces | 58,832 | 51,088 |
| requirement_at_6apr_million_pieces | Requirement for those products at the 6 April stock level, million pieces | 1.40 | 1.41 |
| seasonality_132_expected_by_chance_one_sided | ...expected by chance on the label's own test, one-sided, 2.5% **Cause: the chain now also rebuilds the method-single ABC with the merged history (the 132 cohort is read from it), not a change in the merge itself.** | 1.80 | 1.95 |
| seasonality_132_expected_by_chance_two_sided | ...expected by chance on a two-sided 5% test, which is NOT the label's **Cause: the chain now also rebuilds the method-single ABC with the merged history (the 132 cohort is read from it), not a change in the merge itself.** | 3.60 | 3.90 |
| seasonality_132_products | Seasonality: the 132-product cohort (Tier A as of 2026-02, method single) **Cause: the chain now also rebuilds the method-single ABC with the merged history (the 132 cohort is read from it), not a change in the merge itself.** | 132 | 131 |
| seasonality_132_significant | ...above the bound at lag 12, what the 'Repeats yearly' label counts **Cause: the chain now also rebuilds the method-single ABC with the merged history (the 132 cohort is read from it), not a change in the merge itself.** | 3 | 4 |
| seasonality_132_testable | ...with 24 or more months, so testable **Cause: the chain now also rebuilds the method-single ABC with the merged history (the 132 cohort is read from it), not a change in the merge itself.** | 72 | 78 |
| seasonality_189_expected_by_chance_one_sided | ...expected by chance on the label's own test, one-sided, 2.5% | 2.75 | 2.73 |
| seasonality_189_expected_by_chance_two_sided | ...expected by chance on a two-sided 5% test, which is NOT the label's | 5.50 | 5.45 |
| seasonality_189_products | Seasonality: the current cohort (Tier A as of 2026-02, method t12m_new) | 189 | 177 |
| seasonality_189_significant | ...above the bound at lag 12, what the 'Repeats yearly' label counts | 5 | 6 |
| seasonality_189_testable | ...with 24 or more months, so testable | 110 | 109 |
| single_delivery_requirement_before_case_rounding_pieces | The same before case-pack rounding, against the live plan's 319,944 before rounding (not adopted; 326,491 on lp_run 10, before the merged re-codes) | 210,825 | 196,895 |
| single_delivery_requirement_pieces | Sensitivity: requirement under one delivery a month, whole case packs, against the live plan's 330,212 (not adopted) | 213,062 | 199,484 |

## 7. Every manuscript statement whose computed value moves (scripts/manuscript_figures.py checks)

The 'Chapter states' column is the value in the chapter text the check compares with. Where it already differed from live before this change, the check is on record in docs/MANUSCRIPT_HELD_CHECKS.json.

| Where (basis) | Statement | Chapter states | Before | After |
|---|---|---:|---:|---:|
| Table 4.2.15 | k: products with a MASE | 175 | 175 | 167 |
| Table 4.2.15 (the manuscript's value) | k: MASE below 1 | 109 | 115 | 108 |
| Table 4.2.18 | h: 2025-03 actual | 2,778,221 | 2,778,221 | 2,800,677 |
| Table 4.2.18 | h: 2025-03 forecast | 2,603,372 | 2,344,756 | 2,350,008 |
| Table 4.2.18 | h: 2025-04 actual | 2,414,740 | 2,414,740 | 2,423,110 |
| Table 4.2.18 | h: 2025-04 forecast | 2,381,632 | 2,414,843 | 2,473,634 |
| Table 4.2.18 | h: 2025-05 actual | 2,716,507 | 2,716,507 | 2,726,403 |
| Table 4.2.18 | h: 2025-05 forecast | 2,626,451 | 2,520,159 | 2,575,251 |
| Table 4.2.18 | h: 2025-06 actual | 2,410,537 | 2,410,537 | 2,457,488 |
| Table 4.2.18 | h: 2025-06 forecast | 2,694,583 | 2,622,788 | 2,576,077 |
| Table 4.2.18 | h: 2025-07 actual | 1,810,204 | 1,810,204 | 1,896,096 |
| Table 4.2.18 | h: 2025-07 forecast | 2,365,326 | 2,288,874 | 2,295,454 |
| Table 4.2.18 | h: 2025-08 actual | 2,020,695 | 2,020,695 | 2,176,978 |
| Table 4.2.18 | h: 2025-08 forecast | 2,125,154 | 1,946,008 | 1,995,470 |
| Table 4.2.18 | h: 2025-09 actual | 1,858,820 | 1,858,820 | 1,931,448 |
| Table 4.2.18 | h: 2025-09 forecast | 2,341,533 | 2,040,539 | 2,128,005 |
| Table 4.2.18 | h: 2025-10 actual | 1,998,704 | 1,998,704 | 1,996,620 |
| Table 4.2.18 | h: 2025-10 forecast | 1,988,739 | 1,947,698 | 1,928,386 |
| Table 4.2.18 | h: 2025-11 actual | 1,887,211 | 1,887,211 | 1,895,628 |
| Table 4.2.18 | h: 2025-11 forecast | 2,082,199 | 2,039,632 | 1,999,098 |
| Table 4.2.18 | h: 2025-12 actual | 1,257,232 | 1,257,232 | 1,277,867 |
| Table 4.2.18 | h: 2025-12 forecast | 1,810,379 | 1,215,264 | 1,220,844 |
| Table 4.2.18 | h: 2026-01 actual | 2,263,527 | 2,263,527 | 2,300,092 |
| Table 4.2.18 | h: 2026-01 forecast | 2,274,480 | 2,156,233 | 2,201,697 |
| Table 4.2.18 | h: 2026-02 actual | 1,601,138 | 1,601,138 | 1,610,730 |
| Table 4.2.18 | h: 2026-02 forecast | 1,887,478 | 1,824,625 | 1,834,154 |
| Table 4.2.18 | i: 2025-03 WAPE (%) | 20.30 | 21.60 | 22.50 |
| Table 4.2.18 | i: 2025-04 WAPE (%) | 22.10 | 21.60 | 22 |
| Table 4.2.18 | i: 2025-05 WAPE (%) | 22 | 23.30 | 21.90 |
| Table 4.2.18 | i: 2025-06 WAPE (%) | 37.10 | 37.20 | 34.10 |
| Table 4.2.18 | i: 2025-07 WAPE (%) | 46.90 | 40.50 | 38.30 |
| Table 4.2.18 | i: 2025-08 WAPE (%) | 41.40 | 32.60 | 28.50 |
| Table 4.2.18 | i: 2025-09 WAPE (%) | 40 | 26.40 | 26.90 |
| Table 4.2.18 | i: 2025-10 WAPE (%) | 41.70 | 40.10 | 38.80 |
| Table 4.2.18 | i: 2025-11 WAPE (%) | 32.40 | 32.70 | 32.50 |
| Table 4.2.18 | i: 2025-12 WAPE (%) | 58.30 | 44.60 | 43.80 |
| Table 4.2.18 | i: 2026-01 WAPE (%) | 46.40 | 43.60 | 42.50 |
| Table 4.2.18 | i: 2026-02 WAPE (%) | 35.20 | 32 | 31.10 |
| Table 4.2.18 | j: 2025-03 shortage | 3,851,955 | 5,483,966 | 5,571,622 |
| Table 4.2.18 | j: 2025-03 surplus | 3,376,570 | 1,993,512 | 2,037,519 |
| Table 4.2.18 | j: 2025-04 shortage | 4,944,467 | 4,588,932 | 4,348,634 |
| Table 4.2.18 | j: 2025-04 surplus | 2,486,130 | 2,712,093 | 2,941,565 |
| Table 4.2.18 | j: 2025-05 shortage | 3,752,116 | 4,493,995 | 4,208,486 |
| Table 4.2.18 | j: 2025-05 surplus | 2,911,738 | 2,533,132 | 2,589,140 |
| Table 4.2.18 | j: 2025-06 shortage | 4,403,057 | 4,775,670 | 4,904,864 |
| Table 4.2.18 | j: 2025-06 surplus | 5,365,124 | 5,266,140 | 4,676,321 |
| Table 4.2.18 | j: 2025-07 shortage | 1,509,676 | 1,303,087 | 1,495,384 |
| Table 4.2.18 | j: 2025-07 surplus | 7,375,371 | 6,877,137 | 6,605,466 |
| Table 4.2.18 | j: 2025-08 shortage | 4,247,026 | 4,525,159 | 4,612,450 |
| Table 4.2.18 | j: 2025-08 surplus | 3,848,422 | 2,706,117 | 2,352,168 |
| Table 4.2.18 | j: 2025-09 shortage | 5,056,550 | 5,674,144 | 5,714,780 |
| Table 4.2.18 | j: 2025-09 surplus | 5,252,297 | 3,342,069 | 3,391,856 |
| Table 4.2.18 | j: 2025-10 shortage | 7,385,082 | 6,893,667 | 6,893,966 |
| Table 4.2.18 | j: 2025-10 surplus | 4,291,229 | 4,133,863 | 3,969,021 |
| Table 4.2.18 | j: 2025-11 shortage | 3,907,377 | 4,297,630 | 4,418,455 |
| Table 4.2.18 | j: 2025-11 surplus | 4,944,624 | 5,163,238 | 4,993,378 |
| Table 4.2.18 | j: 2025-12 shortage | 1,931,876 | 4,556,321 | 4,596,794 |
| Table 4.2.18 | j: 2025-12 surplus | 9,967,556 | 4,595,887 | 4,560,457 |
| Table 4.2.18 | j: 2026-01 shortage | 4,485,523 | 4,778,130 | 4,939,696 |
| Table 4.2.18 | j: 2026-01 surplus | 7,527,223 | 5,951,972 | 5,498,263 |
| Table 4.2.18 | j: 2026-02 shortage | 2,481,131 | 2,091,739 | 2,150,972 |
| Table 4.2.18 | j: 2026-02 surplus | 6,421,262 | 5,393,558 | 4,926,938 |
| Table 4.2.2 | a: 2025-03 products sold | 674 | 674 | 668 |
| Table 4.2.2 | a: 2025-04 products sold | 665 | 665 | 662 |
| Table 4.2.2 | a: 2025-05 products sold | 732 | 732 | 731 |
| Table 4.2.2 | a: 2025-06 products sold | 708 | 708 | 703 |
| Table 4.2.2 | a: 2025-07 products sold | 708 | 708 | 692 |
| Table 4.2.2 | a: 2025-08 products sold | 716 | 716 | 704 |
| Table 4.2.2 | a: 2025-09 products sold | 774 | 774 | 763 |
| Table 4.2.2 | a: 2025-10 products sold | 768 | 768 | 759 |
| Table 4.2.2 | a: 2025-11 products sold | 754 | 754 | 745 |
| Table 4.2.2 | a: 2025-12 products sold | 687 | 687 | 679 |
| Table 4.2.2 | a: 2026-01 products sold | 770 | 770 | 762 |
| Table 4.2.2 | a: 2026-02 products sold | 779 | 779 | 773 |
| Table 4.2.22 | o: products holding less than the rule | 56 | 48 | 46 |
| Table 4.2.22 | o: target stock, plan (pieces) | 1,005,661 | 888,137 | 885,786 |
| Table 4.2.22 | o: target stock, rule (pieces) | 840,092 | 791,209 | 792,629 |
| Table 4.2.22 | o: target vs rule (%) | 19.70 | 12.30 | 11.80 |
| Table 4.2.4 | c: COOKING AIDS sales (PHP) | 97,376,426 | 97,376,426 | 97,376,250 |
| Table 4.2.4 | c: FABRIC CLEANING sales (PHP) | 79,765,275 | 79,765,275 | 79,764,971 |
| Table 4.2.4 | c: FABRIC ENHANCERS sales (PHP) | 14,277,793 | 14,277,793 | 14,271,209 |
| Table 4.2.4 | c: HAIR CARE sales (PHP) | 90,239,263 | 90,239,263 | 90,232,898 |
| Table 4.2.5 | d: Class A products | 189 | 189 | 177 |
| Table 4.2.5 | d: Class A share of revenue (%) | 81 | 81 | 80.70 |
| Table 4.2.5 | d: Class B products | 230 | 230 | 226 |
| Table 4.2.5 | d: Class B share of revenue (%) | 14 | 14 | 14.30 |
| Table 4.2.5 | d: Class C products | 672 | 672 | 665 |
| Table 4.2.5 | d: products ranked | 1,091 | 1,091 | 1,068 |
| Table 4.2.7 | e: Class A F | 165 | 165 | 159 |
| Table 4.2.7 | e: Class A N | 5 | 5 | 3 |
| Table 4.2.7 | e: Class A S | 19 | 19 | 15 |
| Table 4.2.7 | e: Class B F | 190 | 190 | 194 |
| Table 4.2.7 | e: Class B N | 16 | 16 | 13 |
| Table 4.2.7 | e: Class B S | 24 | 24 | 19 |
| Table 4.2.7 | e: Class C F | 265 | 265 | 266 |
| Table 4.2.7 | e: Class C N | 100 | 100 | 92 |
| Tier B, B-a | m: CRITICAL forecast | 29,053.78 | 29,053.78 | 26,857.76 |
| Tier B, B-a | m: CRITICAL order pieces | 58,832 | 58,832 | 51,088 |
| Tier B, B-a | m: CRITICAL ordering | 15 | 15 | 12 |
| Tier B, B-a | m: CRITICAL products | 15 | 15 | 12 |
| Tier B, B-a | m: CRITICAL safety stock | 22,000.87 | 22,000.87 | 17,187.62 |
| Tier B, B-a | m: PLANNED forecast | 1,087,677 | 1,087,677 | 1,090,314 |
| Tier B, B-a | m: PLANNED order pieces | 238,052 | 238,052 | 237,776 |
| Tier B, B-a | m: PLANNED products | 95 | 95 | 91 |
| Tier B, B-a | m: PLANNED safety stock | 434,064 | 434,064 | 434,940 |
| Tier B, B-a | m: URGENT forecast | 30,051.35 | 30,051.35 | 31,668.39 |
| Tier B, B-a | m: URGENT order pieces | 33,328 | 33,328 | 35,004 |
| Tier B, B-a | m: URGENT safety stock | 10,094.07 | 10,094.07 | 10,923.47 |
| Tier B, B-b | n: CONDIMENTS products / ordering / pieces | (11, 3, 7296) | (11, 3, 7296) | (11, 3, 7440) |
| Tier B, B-b | n: COOKING AIDS products / ordering / pieces | (19, 12, 32364) | (19, 12, 32364) | (19, 11, 27252) |
| Tier B, B-b | n: DEODORANTS & FRAGRANCES products / ordering / pieces | (14, 11, 50256) | (14, 11, 50256) | (14, 11, 49872) |
| Tier B, B-b | n: FABRIC CLEANING products / ordering / pieces | (25, 12, 72368) | (25, 12, 72368) | (22, 11, 76512) |
| Tier B, B-b | n: FABRIC ENHANCERS products / ordering / pieces | (8, 5, 36600) | (8, 5, 36600) | (7, 6, 27240) |
| Tier B, B-b | n: HAIR CARE products / ordering / pieces | (30, 19, 130116) | (30, 19, 130116) | (27, 17, 134352) |
| Tier B, B-b | n: ORAL CARE products / ordering / pieces | (4, 1, 876) | (4, 1, 876) | (4, 1, 864) |
| edit list item 9 | m: forecast (pieces) | 1,146,783 | 1,146,783 | 1,148,840 |
| edit list item 9 | m: safety stock (pieces) | 466,159 | 466,159 | 463,051 |
| manuscript as published 2026-10-24 (live and the pin moved since) | p: months beyond safety stock | 749 | 852 | 845 |
| manuscript as published 2026-10-24 (live and the pin moved since) | p: over / absorbed / beyond as published | (12242746, 4847983, 2669295) | (9389241, 5083650, 3096724) | (9000427, 5102635, 3200539) |
| manuscript as published 2026-10-24 (live and the pin moved since) | p: pesos beyond safety stock | 38,187,551 | 43,767,343 | 44,356,954 |
| manuscript as published 2026-10-24 (live and the pin moved since) | q: pesos beyond safety stock | 38,187,551 | 43,767,343 | 44,356,954 |
| pinned JSON | p: absorbed_pieces total | 5,083,650 | 5,083,650 | 5,102,635 |
| pinned JSON | p: beyond_pieces total | 3,096,724 | 3,096,724 | 3,200,539 |
| pinned JSON | p: over_pieces total | 9,389,241 | 9,389,241 | 9,000,427 |
| pinned JSON | p: product-months | 4,370 | 4,370 | 4,260 |
| plan invariant | m: order pieces | 330,212 | 330,212 | 323,868 |
| plan invariant | m: rows ordering > 0 | 64 | 64 | 61 |
| plan invariant / STATE.md | m: plan rows | 115 | 115 | 108 |
| rule_read_as_average | o: the other reading's average vs rule (%), source note only | -22.60 | -24.70 | -25.70 |
| rule_read_as_average | o: the other reading's peak vs rule (%), source note only | -2.20 | -4 | -4.90 |
| rule_read_as_peak | o: average stock, plan (PHP) | 7,496,532 | 6,675,571 | 6,655,630 |
| rule_read_as_peak | o: average stock, rule (PHP) | 8,066,830 | 7,384,586 | 7,463,190 |
| rule_read_as_peak | o: average vs rule (%) | -7.10 | -9.60 | -10.80 |
| rule_read_as_peak | o: peak stock, plan (PHP) | 11,045,937 | 9,924,781 | 9,939,424 |
| rule_read_as_peak | o: peak stock, rule (PHP) | 9,680,196 | 8,861,503 | 8,955,828 |
| rule_read_as_peak | o: peak vs rule (%) | 14.10 | 12 | 11 |
| §4.2.1.1.4 prose | d: top 20% count | 219 | 219 | 214 |
| §4.2.1.1.4 prose | d: top 20% share (%) | 84.40 | 84.40 | 84.80 |
| §4.2.2.1.3 (the manuscript's value) | k: median MASE | 0.8270 | 0.7550 | 0.7560 |

## 8. Partial stock counts (R2): notes for the chapter

- **May 2025** (on record since 2026-10): Table 4.2.2 and Figure 4.2.3 already carry it as a partial count (products holding 34.4% of the month's sales pesos are not in it, against 2-6% in a typical month).
- **March 2024 and April 2024** (new, Yuan's R2): partial counts, 17.8% and 20.7% of the month's sales pesos missing from the count. They take the same note in Table 4.2.2 and Figure 4.2.3 as May 2025. In the analytics they are now treated the same way: a product missing from those counts is unknown, not 0 on hand, so it is not set apart as stock-limited (section 4's table: the 2024-01..2025-08 window's months set apart fall from 348 to 304).

## 9. Phase 2b: Holm, band coverage, bootstrap intervals, scenarios (2026-12-03)

Re-run on the merged data: the prescriptive sweep re-run on an export of the merged check copy (its `_real` views, so the merged
codes are read as one product), local evidence local/recode_merge_2026-12-02/holm/ (sweep_m, compare_2b.json, holm4.md). Same code,
same pre-registered bars, same seeds; B = 10,000 product-bootstrap resamples for 125 candidates, 2,000 for 2 (f5 and 15d, which have
no 10,000 scorer). Populations moved with the merge: 108 planned products (was 115), 206 scored products in the card window (was 218).
Every interval is a 95% product bootstrap.

### 9.1 Holm over all 127 alternatives (Chapter 4 prescriptive evaluation; Figure v)

| Figure | Before | After |
|---|---:|---:|
| Alternatives tested | 127 | 127 |
| Pass H1 (a win that Holm keeps) | 0 | 0 |
| Pass H2 (a win at p <= 0.05/127 = 0.000394) | 0 | 0 |
| Holm rejections (either direction) | 70 | 71 |
| Nominal wins (WIN verdict, not kept by Holm) | 1 (2e (s,S) minimum order, p 0.0048) | 0 |
| Inert (identical to the served method) | 9 | 9 |

Rejected before only: 3a budgeted allocation (sigma from error), 4F F3 alpha=0.3. Rejected after only: greedy rationing at 20%/R21,
15c(ii) at 15%/R5 and at 25%/R21. 15d chose the served z 1.28 again (inert); the band family again fell back to the pre-registered
iv_grpconf (no method passes the interval bar on TEST; iv_grpconf is still the narrowest of the two that pass on TRAIN).

### 9.2 Plan vs SSM's 3-week rule, ex-VAT reading (Figure r)

| Figure | Before | After |
|---|---:|---:|
| Population: products / product-months, 12 months (Mar 2025-Feb 2026) | 92 / 985 | 94 / 1,015 |
| Population: products / product-months, held out (Sep 2025-Feb 2026) | 91 / 508 | 94 / 526 |
| Stock held, plan minus rule, %, 12 months | +3.2 [-1.5, +7.7] | +2.7 [-1.7, +7.3] |
| Stock held, plan minus rule, %, held out | +8.9 [+1.5, +17.5] | +9.1 [+1.9, +17.7] |
| Lost sales at cost, plan minus rule, %, 12 months | -39.9 [-58.3, -24.4] | -40.3 [-59.2, -23.9] |
| Lost sales at cost, plan minus rule, %, held out | -57.3 [-86.3, -34.1] | -56.5 [-82.0, -30.8] |
| Extra stock the rule needs for the plan's fill rate, PHP M/month, 12 months | 3.17 [0.76, 7.88] | 2.63 [0.68, 7.30] |
| Extra stock the rule needs for the plan's fill rate, PHP M/month, held out | 7.50 [0.53, 11.27] | 5.95 [0.02, 10.40] |

**Which figure the headline is, and whether "about equal stock" holds (2026-12-03).** The manuscript's "+3.2% stock (interval
crossing zero), -40% lost sales" is Figure r's 12-month window (Mar 2025-Feb 2026): +3.2 [-1.5, +7.7] -> +2.7 [-1.7, +7.3] stock,
-39.9 [-58.3, -24.4] -> -40.3 [-59.2, -23.9] lost sales. On that basis "about equal stock" still holds after the merge: the interval
still crosses zero. On the held-out months (Sep 2025-Feb 2026) Figure r was +8.9 [+1.5, +17.5] before and is +9.1 [+1.9, +17.7]
after: the plan holds significantly MORE stock there, before and after alike, so the merge changes neither reading. A sentence that
quotes the held-out window must not say "about equal stock".

### 9.3 Supply-shortage scenarios, review 5 days, held out (Figure t; lost sales at cost, PHP M over 6 months)

| Ceiling | Served LP lost, before -> after | Proportional rationing minus LP | Equal weeks of cover minus LP | Greedy lost-at-cost minus LP |
|---|---|---|---|---|
| 10% | 31.07 -> 34.22 | +27.1 [+12.9, +44.4] -> +27.2 [+13.4, +43.6] | +26.4 [+12.5, +43.1] -> +26.6 [+13.0, +42.5] | -4.0 [-7.3, -1.1] -> -4.5 [-7.7, -1.7] |
| 15% | 26.63 -> 30.14 | +27.3 [+13.8, +44.2] -> +26.5 [+13.3, +42.3] | +26.2 [+13.2, +42.5] -> +25.6 [+12.9, +41.0] | -4.4 [-8.0, -1.5] -> -4.9 [-8.2, -2.1] |
| 20% | 24.63 -> 27.74 | +25.1 [+12.6, +40.6] -> +24.1 [+12.2, +38.7] | +23.6 [+11.8, +38.2] -> +22.9 [+11.6, +36.6] | -4.8 [-8.5, -1.8] -> -5.0 [-8.5, -2.0] |
| 25% | 22.35 -> 25.30 | +23.1 [+11.4, +37.3] -> +21.8 [+10.7, +34.9] | +21.2 [+10.5, +34.4] -> +20.2 [+9.8, +32.5] | -4.7 [-8.8, -1.1] -> -5.1 [-9.1, -1.0] |

Unchanged in direction: the LP loses about half what the two naive rations lose; greedy loses less at cost but holds more stock
(the stock differences and the 21-day cells are in compare_2b.json). The served LP's own lost sales rise by PHP 2.9-3.5M; the held-out
population is also different (94 products, was 91). Which products entered or left it was not listed (settle: diff the two sweeps' bar populations).

### 9.4 Band coverage of the stated forecast range (Figure u; stored rule, share of months with the actual inside)

| Population, window | 50% before -> after | 80% before -> after | 90% before -> after | product-months, products before -> after |
|---|---|---|---|---|
| Planned, held out | 56.9 -> 59.2 | 79.7 -> 81.1 | 87.9 -> 88.9 | 580, 109 -> 576, 105 |
| Planned, 12 months | 53.2 -> 54.3 | 77.6 -> 78.3 | 86.7 -> 86.7 | 1,084, 111 -> 1,090, 106 |
| Scored, held out | 52.0 -> 52.0 | 76.0 -> 76.2 | 83.0 -> 83.4 | 995, 192 -> 965, 184 |
| Scored, 12 months | 49.5 -> 49.3 | 74.3 -> 74.8 | 82.5 -> 82.3 | 1,762, 200 -> 1,727, 191 |

The 90% band of the scored products, 12 months: 82.5% [80.8, 84.2] before, 82.3% [80.6, 84.0] after (fig10.out): still below 90.

**A wording to correct in the chapter pack (wrong before the merge too).** local/manuscript_pack_2026-11-29 (D-08) and the old Figure
v say the significant differences are "all in the losing direction". Greedy rationing's rejected cells (3 before, 4 after) lose LESS at
cost than the served LP and hold more stock; the bar scores that trade-off as no win, but on the primary measure it is the winning
direction. Write "71 differ significantly after Holm; none is a win under the bar". How many of the 71 are in the losing direction is
not computed (settle: tag each rejected row with the sign of its primary difference).

### 9.5 Figure s, intervals (it read the old sweep's intervals in Phase 2a)

| Population | Median MAPE [95%], products, before | After |
|---|---|---|
| All scored | 38.70% [34.03, 41.90], 218 | 37.30% [32.26, 40.37], 206 |
| Forecastable, hindsight rule | 32.42% [29.53, 36.69], 179 | 32.04% [28.20, 36.94], 176 |
| Forecastable, decided in advance (E4) | 36.75% [31.74, 40.27], 194 | 34.80% [29.76, 39.05], 187 |
| Order plan | 27.21% [24.13, 30.65], 100 | 27.43% [24.02, 30.55], 97 |

### 9.6 Plan products missing from the stock count, planned as 0 on hand (DATA-7, reports/AUDIT_360_2026-10-20.md)

A plan product absent from the 2 March 2026 count is read as 0 on hand (Unilever's count omits zero-stock items;
`mart.planning_mart.stock_not_in_count`). Measured 2026-12-03 on the plan's own rows (cycle 2026-03, the legacy accepted row 20292811
with no run left out), read only: before = live's backup full_backup_20261130T163346Z (lp_run 10), after = the merged check copy.
Evidence: local/recode_merge_2026-12-02/data7_before_after.txt.

| Figure | Before | After |
|---|---:|---:|
| Plan products not in the count | 8 of 115 | 5 of 108 |
| of which ordering more than 0 | 3 | 2 |
| of which flagged for review | 7 | 4 |
| Their order, pieces | 16,560 | 11,472 |
| Share of plan pieces | 5.0% | 3.5% |

The three that leave the list (64957373, 67834803, 64373260) are among the 13 March forecast rows the merge deletes (64373260 is one of the 38 merged old codes).
The 2026-10-20 audit's figures (6 of 107 products, 15%; 8 products, 16.8%) describe older plans and are not comparable.

## 10. Colour figures regenerated (reports/figures/colour)

Regenerated with `python reports/figures/colour/make_colour_figures.py` on the merged copy (2026-12-02). Footer source lines are the plain one-line form (records used, population, months); the two that count rows now take the count from the data (k: 167 products with a forecast score, was 175; p: 4,260 Tier A product-months, was 4,370).

| Image changed (PNG and SVG) | What moved |
|---|---|
| fig_c_sales_by_category | category totals (four categories shift slightly) |
| fig_d_abc_pareto | Class A/B/C counts (189 -> 177 Tier A as of 2026-02) |
| fig_e_fsn_by_abc | FSN by class |
| fig_h_forecast_vs_actual | monthly forecast and actual (Table 4.2.18) |
| fig_i_monthly_wape | monthly WAPE |
| fig_j_surplus_shortage | monthly surplus and shortage pesos |
| fig_k_mase_distribution | 167 products, 108 below 1 |
| fig_m_plan_by_urgency | the plan by urgency (Critical 15 -> 12) |
| fig_n_plan_by_category | the plan by category |
| fig_o_plan_vs_rule | plan vs 3-week rule |
| fig_p_error_decomposition | the error decomposition |
| fig_q_exposure_concentration | exposure concentration |
| fig_s_accuracy_by_population | the six metrics by population (docs/EVALUATION_METRICS.json) |

Unchanged images: a, b, f, g, l (their data does not move; their SVGs differed only in the date stamp and were kept as they were). **Phase 2b (2026-12-03):** r, s, t, u and v redrawn from the merged sweep (`make_colour_figures.py --new-only`, which now reads local/recode_merge_2026-12-02/holm/sweep_m and takes every population count on a chart or caption from the sweep's outputs instead of typing it); values in section 9. Figure v's note now reads "71 differ significantly after Holm; none is a win under the bar" (section 9.4). The greyscale chapter figures (reports/figures/*.png, `python -m scripts.manuscript_figures`) changed for the same letters except s: c, d, e, h, i, j, k, m, n, o, p, q.

## 11. Count

655 measured figures moved: 437 in Phase 2a (sections 2-6 and the full list in the local evidence) and 218 of the 224 values compared in Phase 2b (section 9: Figure r 22 of 22, Figure t 160 of 160, Figure u 34 of 36, Holm 2 of 6; local/recode_merge_2026-12-02/holm/compare_2b.json; each end of an interval counted). 139 of 265 manuscript statements' computed values moved (2a; the 2b figures are not among the 265 checked statements).

**437 (Phase 2a) against 439 (Phase 1).** The same comparison, with two more entries in Phase 1: `actuals_version.key` and `eval_source.actuals_version.key`. They are fingerprints of the actuals table (a hash and the identifier built from it), so they change whenever any actual changes; they are not figures and Phase 2a's comparison leaves them out. The other 437 are the same set in both.

## 12. DATA-7: products not in the opening stock count (Dated record (2026-12-03), Yuan's decision D-P1 batch)

For the manuscript, on the manuscript plan (cycle 2026-03, lp_run 11, 108 rows / 323,868 pieces): **5 of the 108 plan rows are not in the
opening stock count** (read as 0 on hand, as the LP reads them); **2 of them order** something, **11,472 pieces**, **3.5%** of the plan's
pieces (11,472 / 323,868 = 3.54%). Query: the plan rows of scripts/demo_session.PLAN_SQL joined to mart.planning_mart.stock_not_in_count,
on the local copy ssm_check (= live's manuscript plan; plan line of STATE.md), read only, 2026-12-03. No figure moved; the paper is not
edited here.
