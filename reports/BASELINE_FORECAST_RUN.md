# Baseline Forecast Run - Unilever Category A (MA3 / Naive / SBA)

- ABC period used: `2026-02`  (latest real demand month: `2026-02`)
- Methods: naive, ma3 (window=3), sba (alpha=0.1, tuned=False)
- Holdout fraction: 0.2  ·  MASE gate: 1.0  ·  eligibility: months_with_sales >= 3
- Report-only run (no `--write`).

## Counts

| total Tier A | ok | insufficient_data | dead_sku | LP-fallback (ins+dead) |
|---|---|---|---|---|
| 177 | 167 | 7 | 3 | 10 |

## Aggregate accuracy (status='ok', own valid subset per method)

| metric | naive | ma3 | sba |
|---|---|---|---|
| MASE median | 1.109 | 1.069 | 1.038 |
| MASE mean | 1.252 | 1.167 | 1.216 |
| MASE<1.0 % | 43.114 | 44.910 | 46.108 |
| MAPE median | 0.565 | 0.524 | 0.498 |
| MAPE<20% % | 8.537 | 9.756 | 6.098 |
| MAE median | 1008.250 | 868.238 | 1036.096 |
| RMSE median | 1149.854 | 975.404 | 1242.870 |
| outright wins (oracle) | 65 | 47 | 55 |

## Pass rates (MASE<1.0)

| selection | pass | rate |
|---|---|---|
| oracle (upper bound) | 105/167 | 62.9% |
| rule (deployable) | 78/167 | 46.7% |
| plain MA3 alone | 75/167 | 44.9% |

## rule_method mapping

Derived from the full 1,807-SKU catalog (1,096 evaluable, all tiers), applied to Tier A only.

| class | -> method |
|---|---|
| smooth | sba |
| erratic | sba |
| intermittent | naive |
| lumpy | naive |
| unclassifiable | naive |

### Full-catalog class x method win counts (evidence)

| class (n) | naive | ma3 | sba | croston | tsb |
|---|---|---|---|---|---|
| smooth (263) | 50 | 68 | 112 | 25 | 8 |
| erratic (39) | 2 | 14 | 16 | 1 | 6 |
| intermittent (426) | 204 | 81 | 88 | 40 | 13 |
| lumpy (358) | 152 | 72 | 80 | 18 | 36 |

MA3 is never the #1 method in any single class, so a class-conditional rule never selects it.

