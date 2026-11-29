# Summary page API, version 2 (2026-11-30, for the Summary rebuild)

Dated record (2026-11-30, written for Audrey's Summary rebuild; the examples were read that day from a local restore of the live database,
backup `full_backup_20261117T083516Z`, at the live plan of 115 rows / 330,212 pieces, LP run 10). Code: `backend/summary_v2.py`,
`backend/routers/summary_v2.py`; tests: `tests/backend/test_summary_v2.py`.

Two new routes. Nothing existing changed: every route the deployed frontend calls answers as before.

| Route | What it answers | Permission |
|---|---|---|
| `GET /summary/v2/comparison` | A range's sales and stock against the previous period of equal length and the same months a year earlier, with the change against each | `dashboard.view` |
| `GET /summary/v2/stock-lines` | Per month: stock on hand, SSM's 3-week rule in pieces, the DSD target stock | `dashboard.view` (the target needs `lp.view` as well; without it the target is null with `needs_lp_view`) |

## How every number is shaped

Every number is an object, so the page never shows a bare number:

```json
{"value": 1766710.0, "unit": "pieces", "period": "Feb 2026", "reason": null}
```

- `unit` is `pieces` or `PHP`. A `PHP` value also carries `price_basis` (for example "selling price, VAT-inclusive" for Unilever sales,
  "at last purchase price, an estimate" for stock).
- `period` is the month or range the value covers, in words. A stock value names its count ("count of Feb 2026, taken 2026-03-02").
- Each row carries `population` ("779 Unilever products on sale in Feb 2026", "the 115 products in the Mar 2026 order plan (LP run 10)").
- `value: null` always comes with a `reason` code (table at the end). **A missing value is never 0.** A 0 is a real zero, and it carries its reason
  too (`no_sale`, `not_in_count`).
- A change is `{"absolute", "pct", "unit", "reason"}`. `pct` is one decimal. It is null when either side is null (`comparison_missing`) or the
  base is 0 (`base_is_zero`).
- Both routes return the `reasons` table (code to sentence) in every answer. The examples below leave it out.

## GET /summary/v2/comparison

| Parameter | Values | Default |
|---|---|---|
| `start`, `end` | `YYYY-MM`. Any months, at most 60. A single month is a valid range | `end` = the principal's latest month of real sales; `start` = 11 months before `end` |
| `principal` | `unilever`, `delmonte`, `all` | `unilever` |
| `unit` | `pieces`, `pesos` | `pieces`. Del Monte and `all` answer in pesos only, and say so (`unit_note`, `pieces_available: false`) |
| `level` | `total`, `category`, `product` | `total`. `all` allows `total` only (422 `summary_level_needs_one_principal`). Del Monte's `product` is answered at category level |
| `sku`, `category` | Filter to one product or one category | none |
| `limit` | Product level only: the top N products by the range's own value | all |

**The three periods.** For the range `start..end` of N months, `previous_period` is the N months just before it and `year_earlier` is the same months
one year earlier. One month is compared with the month before and with the same month last year.

**Metrics.**
- `sales`: the sum over the period, real rows only. Unilever: pieces sold, or pesos as recorded (VAT-inclusive). Del Monte: pesos by category.
- `stock_on_hand_at_period_end`: the stock count of each period's last month (that count is taken at the start of the next month; its date is in `period`).
- `stock_change_within_range`: the range's first stock count against its last. This is the figure the current Summary card prints as "stock value
  up 56.2% from Sep 2025 to Feb 2026" (Unilever, pesos at cost, ₱29,825,670 to ₱46,576,779). Ask for `start=2025-09&end=2026-02&unit=pesos` to get
  that pair. The 2026-02 count is the one flagged as unusually high, pending SSM's confirmation.

**Rules for missing data.**
- Unilever: a period wholly outside the months with sales is `outside_data`; partly outside is `partly_outside_data`. A total over part of a
  period would undercount, so it is null.
- Inside the data, a product that sold nothing is `0` with `no_sale`. Before its first sale or after its last it is null, `outside_product_lifespan`.
  A product with no value in any of the three periods is left out of the product list.
- Stock: a month with no count is `no_stock_count`. A product absent from a count that was taken is `0` with `not_in_count` (Unilever's count lists
  no zero-stock item).
- Del Monte: a period containing a month in which no category reported is `not_collected`. A category missing in a collected month is `category_absent`.
- `all`: a combined value exists only when both principals have one (`combined_needs_both`). Each principal's own figures are under `by_principal`.

### Example: one month (Unilever, pieces)
`/summary/v2/comparison?start=2026-02&end=2026-02`
```json
{
 "route": "GET /summary/v2/comparison",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2026-02",
  "end": "2026-02",
  "label": "Feb 2026",
  "months": 1
 },
 "previous_period": {
  "start": "2026-01",
  "end": "2026-01",
  "label": "Jan 2026",
  "months": 1
 },
 "year_earlier": {
  "start": "2025-02",
  "end": "2025-02",
  "label": "Feb 2025",
  "months": 1
 },
 "unit": "pieces",
 "limit": null,
 "data_span": {
  "sales": {
   "first": "2023-01",
   "last": "2026-02",
   "months": 38
  },
  "stock_counts": {
   "first": "2023-01",
   "last": "2026-03",
   "months": 39
  }
 },
 "product_level": {
  "available": true
 },
 "metrics": [
  {
   "metric": "sales",
   "what": "Sales over the period (pieces sold), real rows only",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever products",
     "population": "779 Unilever products on sale in Feb 2026",
     "current": {
      "value": 1766710.0,
      "unit": "pieces",
      "period": "Feb 2026",
      "reason": null
     },
     "previous_period": {
      "value": 2565570.0,
      "unit": "pieces",
      "period": "Jan 2026",
      "reason": null
     },
     "year_earlier": {
      "value": 2607347.0,
      "unit": "pieces",
      "period": "Feb 2025",
      "reason": null
     },
     "change_vs_previous_period": {
      "absolute": -798860.0,
      "pct": -31.1,
      "unit": "pieces",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": -840637.0,
      "pct": -32.2,
      "unit": "pieces",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_on_hand_at_period_end",
   "what": "Stock on hand at the count of each period's last month",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "current": {
      "value": 3800930.0,
      "unit": "pieces",
      "period": "count of Feb 2026, taken 2026-03-02",
      "reason": null
     },
     "previous_period": {
      "value": 1735540.0,
      "unit": "pieces",
      "period": "count of Jan 2026, taken 2026-02-03",
      "reason": null
     },
     "year_earlier": {
      "value": 1837772.0,
      "unit": "pieces",
      "period": "count of Feb 2025, taken 2025-03-01",
      "reason": null
     },
     "change_vs_previous_period": {
      "absolute": 2065390.0,
      "pct": 119.0,
      "unit": "pieces",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": 1963158.0,
      "pct": 106.8,
      "unit": "pieces",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_change_within_range",
   "what": "Stock at the range's first count against its last count (the Sales & stock card's 'stock value up/down X% from <first> to <last>')",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "first": {
      "value": null,
      "unit": "pieces",
      "period": null,
      "reason": "fewer_than_two_counts"
     },
     "last": {
      "value": null,
      "unit": "pieces",
      "period": null,
      "reason": "fewer_than_two_counts"
     },
     "change": {
      "absolute": null,
      "pct": null,
      "unit": "pieces",
      "reason": "comparison_missing"
     }
    }
   ]
  }
 ]
}
```

### Example: three months (Unilever, pesos)
`/summary/v2/comparison?start=2025-12&end=2026-02&unit=pesos`
```json
{
 "route": "GET /summary/v2/comparison",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2025-12",
  "end": "2026-02",
  "label": "Dec 2025 – Feb 2026",
  "months": 3
 },
 "previous_period": {
  "start": "2025-09",
  "end": "2025-11",
  "label": "Sep 2025 – Nov 2025",
  "months": 3
 },
 "year_earlier": {
  "start": "2024-12",
  "end": "2025-02",
  "label": "Dec 2024 – Feb 2025",
  "months": 3
 },
 "unit": "PHP",
 "limit": null,
 "data_span": {
  "sales": {
   "first": "2023-01",
   "last": "2026-02",
   "months": 38
  },
  "stock_counts": {
   "first": "2023-01",
   "last": "2026-03",
   "months": 39
  }
 },
 "product_level": {
  "available": true
 },
 "metrics": [
  {
   "metric": "sales",
   "what": "Sales over the period (pesos), real rows only",
   "unit": "PHP",
   "price_basis": "selling price, VAT-inclusive",
   "rows": [
    {
     "key": "total",
     "label": "All Unilever products",
     "population": "904 Unilever products on sale in Dec 2025 – Feb 2026",
     "current": {
      "value": 84252040.26,
      "unit": "PHP",
      "period": "Dec 2025 – Feb 2026",
      "reason": null,
      "price_basis": "selling price, VAT-inclusive"
     },
     "previous_period": {
      "value": 104362134.24,
      "unit": "PHP",
      "period": "Sep 2025 – Nov 2025",
      "reason": null,
      "price_basis": "selling price, VAT-inclusive"
     },
     "year_earlier": {
      "value": 91531914.38,
      "unit": "PHP",
      "period": "Dec 2024 – Feb 2025",
      "reason": null,
      "price_basis": "selling price, VAT-inclusive"
     },
     "change_vs_previous_period": {
      "absolute": -20110093.98,
      "pct": -19.3,
      "unit": "PHP",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": -7279874.12,
      "pct": -8.0,
      "unit": "PHP",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_on_hand_at_period_end",
   "what": "Stock on hand at the count of each period's last month",
   "unit": "PHP",
   "price_basis": "at last purchase price, an estimate",
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "current": {
      "value": 46576778.51,
      "unit": "PHP",
      "period": "count of Feb 2026, taken 2026-03-02",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "previous_period": {
      "value": 29965753.8,
      "unit": "PHP",
      "period": "count of Nov 2025, taken 2025-12-01",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "year_earlier": {
      "value": 22699873.09,
      "unit": "PHP",
      "period": "count of Feb 2025, taken 2025-03-01",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "change_vs_previous_period": {
      "absolute": 16611024.71,
      "pct": 55.4,
      "unit": "PHP",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": 23876905.42,
      "pct": 105.2,
      "unit": "PHP",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_change_within_range",
   "what": "Stock at the range's first count against its last count (the Sales & stock card's 'stock value up/down X% from <first> to <last>')",
   "unit": "PHP",
   "price_basis": "at last purchase price, an estimate",
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "first": {
      "value": 36277133.89,
      "unit": "PHP",
      "period": "count of Dec 2025, taken 2026-01-01",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "last": {
      "value": 46576778.51,
      "unit": "PHP",
      "period": "count of Feb 2026, taken 2026-03-02",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "change": {
      "absolute": 10299644.62,
      "pct": 28.4,
      "unit": "PHP",
      "reason": null
     }
    }
   ]
  }
 ]
}
```

### Example: twelve months (Unilever, pieces)
`/summary/v2/comparison?start=2025-03&end=2026-02`
```json
{
 "route": "GET /summary/v2/comparison",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2025-03",
  "end": "2026-02",
  "label": "Mar 2025 – Feb 2026",
  "months": 12
 },
 "previous_period": {
  "start": "2024-03",
  "end": "2025-02",
  "label": "Mar 2024 – Feb 2025",
  "months": 12
 },
 "year_earlier": {
  "start": "2024-03",
  "end": "2025-02",
  "label": "Mar 2024 – Feb 2025",
  "months": 12
 },
 "unit": "pieces",
 "limit": null,
 "data_span": {
  "sales": {
   "first": "2023-01",
   "last": "2026-02",
   "months": 38
  },
  "stock_counts": {
   "first": "2023-01",
   "last": "2026-03",
   "months": 39
  }
 },
 "product_level": {
  "available": true
 },
 "metrics": [
  {
   "metric": "sales",
   "what": "Sales over the period (pieces sold), real rows only",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever products",
     "population": "1172 Unilever products on sale in Mar 2025 – Feb 2026",
     "current": {
      "value": 28081480.0,
      "unit": "pieces",
      "period": "Mar 2025 – Feb 2026",
      "reason": null
     },
     "previous_period": {
      "value": 33170155.0,
      "unit": "pieces",
      "period": "Mar 2024 – Feb 2025",
      "reason": null
     },
     "year_earlier": {
      "value": 33170155.0,
      "unit": "pieces",
      "period": "Mar 2024 – Feb 2025",
      "reason": null
     },
     "change_vs_previous_period": {
      "absolute": -5088675.0,
      "pct": -15.3,
      "unit": "pieces",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": -5088675.0,
      "pct": -15.3,
      "unit": "pieces",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_on_hand_at_period_end",
   "what": "Stock on hand at the count of each period's last month",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "current": {
      "value": 3800930.0,
      "unit": "pieces",
      "period": "count of Feb 2026, taken 2026-03-02",
      "reason": null
     },
     "previous_period": {
      "value": 1837772.0,
      "unit": "pieces",
      "period": "count of Feb 2025, taken 2025-03-01",
      "reason": null
     },
     "year_earlier": {
      "value": 1837772.0,
      "unit": "pieces",
      "period": "count of Feb 2025, taken 2025-03-01",
      "reason": null
     },
     "change_vs_previous_period": {
      "absolute": 1963158.0,
      "pct": 106.8,
      "unit": "pieces",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": 1963158.0,
      "pct": 106.8,
      "unit": "pieces",
      "reason": null
     }
    }
   ]
  },
  {
   "metric": "stock_change_within_range",
   "what": "Stock at the range's first count against its last count (the Sales & stock card's 'stock value up/down X% from <first> to <last>')",
   "unit": "pieces",
   "price_basis": null,
   "rows": [
    {
     "key": "total",
     "label": "All Unilever stock",
     "population": "Unilever products in the stock count",
     "first": {
      "value": 1640807.0,
      "unit": "pieces",
      "period": "count of Mar 2025, taken 2025-04-01",
      "reason": null
     },
     "last": {
      "value": 3800930.0,
      "unit": "pieces",
      "period": "count of Feb 2026, taken 2026-03-02",
      "reason": null
     },
     "change": {
      "absolute": 2160123.0,
      "pct": 131.7,
      "unit": "pieces",
      "reason": null
     }
    }
   ]
  }
 ]
}
```

### Example: Del Monte, three months with uncollected months inside
`/summary/v2/comparison?principal=delmonte&start=2025-10&end=2025-12`
```json
{
 "route": "GET /summary/v2/comparison",
 "principal": "delmonte",
 "level": "total",
 "range": {
  "start": "2025-10",
  "end": "2025-12",
  "label": "Oct 2025 – Dec 2025",
  "months": 3
 },
 "previous_period": {
  "start": "2025-07",
  "end": "2025-09",
  "label": "Jul 2025 – Sep 2025",
  "months": 3
 },
 "year_earlier": {
  "start": "2024-10",
  "end": "2024-12",
  "label": "Oct 2024 – Dec 2024",
  "months": 3
 },
 "unit": "PHP",
 "unit_requested": "pieces",
 "unit_note": "Del Monte is served in pesos only: pieces were asked for, and none exist",
 "pieces_available": false,
 "pieces_reason": "no_pieces_delmonte",
 "product_level": {
  "available": false,
  "reason": "no_pieces_delmonte"
 },
 "data_span": {
  "sales": {
   "first": "2023-01",
   "last": "2025-12",
   "months": 17
  },
  "stock_counts": {
   "first": "2023-01",
   "last": "2025-12",
   "months": 17
  }
 },
 "metrics": [
  {
   "metric": "sales",
   "what": "Sales over the period, pesos by category",
   "unit": "PHP",
   "price_basis": "selling price, VAT-inclusive (recorded with tax) / selling price, ex-VAT",
   "rows": [
    {
     "key": "total",
     "label": "All Del Monte categories",
     "population": "every Del Monte category that reported in the period",
     "current": {
      "value": null,
      "unit": "PHP",
      "period": "Oct 2025 – Dec 2025",
      "reason": "not_collected",
      "price_basis": "selling price, VAT-inclusive (recorded with tax) / selling price, ex-VAT"
     },
     "previous_period": {
      "value": null,
      "unit": "PHP",
      "period": "Jul 2025 – Sep 2025",
      "reason": "not_collected",
      "price_basis": "selling price, VAT-inclusive (recorded with tax) / selling price, ex-VAT"
     },
     "year_earlier": {
      "value": null,
      "unit": "PHP",
      "period": "Oct 2024 – Dec 2024",
      "reason": "not_collected",
      "price_basis": "selling price, VAT-inclusive (recorded with tax) / selling price, ex-VAT"
     },
     "change_vs_previous_period": {
      "absolute": null,
      "pct": null,
      "unit": "PHP",
      "reason": "comparison_missing"
     },
     "change_vs_year_earlier": {
      "absolute": null,
      "pct": null,
      "unit": "PHP",
      "reason": "comparison_missing"
     }
    }
   ]
  },
  {
   "metric": "stock_on_hand_at_period_end",
   "what": "Stock on hand at the count of each period's last month",
   "unit": "PHP",
   "price_basis": "at last purchase price, an estimate",
   "rows": [
    {
     "key": "total",
     "label": "All Del Monte stock",
     "population": "Del Monte products in the stock count",
     "current": {
      "value": 6683837.26,
      "unit": "PHP",
      "period": "count of Dec 2025",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "previous_period": {
      "value": 11092274.13,
      "unit": "PHP",
      "period": "count of Sep 2025",
      "reason": null,
      "price_basis": "at last purchase price, an estimate"
     },
     "year_earlier": {
      "value": null,
      "unit": "PHP",
      "period": "count of Dec 2024",
      "reason": "no_stock_count",
      "price_basis": "at last purchase price, an estimate"
     },
     "change_vs_previous_period": {
      "absolute": -4408436.87,
      "pct": -39.7,
      "unit": "PHP",
      "reason": null
     },
     "change_vs_year_earlier": {
      "absolute": null,
      "pct": null,
      "unit": "PHP",
      "reason": "comparison_missing"
     }
    }
   ]
  }
 ]
}
```

## GET /summary/v2/stock-lines

| Parameter | Values | Default |
|---|---|---|
| `start`, `end` | `YYYY-MM`, at most 60 months; each month is a **planning month** | as above |
| `principal` | `unilever`, `delmonte` | `unilever` |
| `level` | `total`, `category`, `product` (one series each) | `total` |
| `sku`, `category` | Filter | none |

**Population.** The products of the newest stored order plan (live: the 115 products of the Mar 2026 plan, LP run 10). All three lines are summed over
the same products, so they can be drawn on one chart. Each month value says how many products had a value (`products_with_value`) and whether that is
all of them (`complete`). A partial total lists the reasons it is partial in `missing_reasons`.

**The three lines, per planning month m.**
- Stock on hand: Stock on hand at the month's opening: the count taken at the start of the month (stored as the previous month's count; its count date is given), cases x pack size + loose pieces.
- SSM's rule: SSM's rule in pieces = 3 weeks of the month's forecast demand: 3 x forecast pieces / 4.3482 weeks per month (365.25 / 12 / 7). The same definition as the policy comparison (GET /policy-comparison, backend/routers/policy_comparison.py) and the pieces reading of the Section 4.2.3.1.5 backtest. The forecast is the order plan's for a month the plan holds, otherwise the as-served backtest's stored forecast for that month.
- DSD target: DSD target stock = the order plan's target (order-up-to) level per product, as stored with the plan (mart.planning_mart.target_stock = lp_recommendation.rop_i): the weekly forecast x (review + lead days) / 5 + safety stock.

**Which months have a target.** Only the cycles the order plan holds: today **Mar 2026 only**, from the live plan (its rule is 791,209 pieces and its
target 888,137 pieces, the policy comparison's pair). Past months answer `target_stock: null` with `not_stored_for_this_month`. The backtest's
month-by-month plan (the Section 4.2.3.1.5 run) exists only in script output (git-ignored `local/prescriptive_sweep_2026-11-25/`), not in the database.
Serving it would take a new table (product x month: forecast, safety stock, target, order, the run label), loaded from that output by a numbered
migration plus a loader, under the database rules. No forecast is computed inside a request. Past months' **rule** values exist: they use the
as-served backtest forecast already stored in `mart.accuracy_mart` (run 21 on live; the route names the run in `backtest_forecast_run` and in each
month's `rule.forecast_source`).

**Del Monte.** Stock is served in pesos at total level (its count has no category). The rule and the target are null with
`no_product_forecast_delmonte`, and `product_level_pieces: false`.

### Example: one month (the live plan's month)
`/summary/v2/stock-lines?start=2026-03&end=2026-03`
```json
{
 "route": "GET /summary/v2/stock-lines",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2026-03",
  "end": "2026-03",
  "label": "Mar 2026",
  "months": 1
 },
 "unit": "pieces",
 "population": "the 115 products in the Mar 2026 order plan (LP run 10)",
 "population_cycle": "2026-03",
 "lp_run_key": 10,
 "backtest_forecast_run": 21,
 "months_with_stored_plan": [
  "2026-03"
 ],
 "past_targets_note": "Target stock is stored only for the cycles the order plan holds (2026-03 in this range). The backtest's monthly plan exists in script output only (not in the database): a past month answers null with not_stored_for_this_month.",
 "series": [
  {
   "key": "total",
   "label": "Planned Unilever products",
   "months": [
    {
     "month": "2026-03",
     "label": "Mar 2026",
     "count_period": "2026-02",
     "count_date": "2026-03-02",
     "products": 115,
     "stock_on_hand": {
      "value": 2277933.0,
      "unit": "pieces",
      "period": "count of Feb 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 791209.36,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "forecast_source": [
       "order plan of Mar 2026 (LP run 10)"
      ]
     },
     "target_stock": {
      "value": 888136.94,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "source": "order plan of Mar 2026"
     }
    }
   ]
  }
 ]
}
```

### Example: three months
`/summary/v2/stock-lines?start=2026-01&end=2026-03`
```json
{
 "route": "GET /summary/v2/stock-lines",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2026-01",
  "end": "2026-03",
  "label": "Jan 2026 – Mar 2026",
  "months": 3
 },
 "unit": "pieces",
 "population": "the 115 products in the Mar 2026 order plan (LP run 10)",
 "population_cycle": "2026-03",
 "lp_run_key": 10,
 "backtest_forecast_run": 21,
 "months_with_stored_plan": [
  "2026-03"
 ],
 "past_targets_note": "Target stock is stored only for the cycles the order plan holds (2026-03 in this range). The backtest's monthly plan exists in script output only (not in the database): a past month answers null with not_stored_for_this_month.",
 "series": [
  {
   "key": "total",
   "label": "Planned Unilever products",
   "months": [
    {
     "month": "2026-01",
     "label": "Jan 2026",
     "count_period": "2025-12",
     "count_date": "2026-01-01",
     "products": 115,
     "stock_on_hand": {
      "value": 2093774.0,
      "unit": "pieces",
      "period": "count of Dec 2025",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 777990.89,
      "unit": "pieces",
      "period": "Jan 2026",
      "reason": null,
      "products_with_value": 110,
      "complete": false,
      "missing_reasons": [
       "no_stored_forecast"
      ],
      "forecast_source": [
       "as-served backtest, forecast run 21"
      ]
     },
     "target_stock": {
      "value": null,
      "unit": "pieces",
      "period": "Jan 2026",
      "reason": "not_stored_for_this_month",
      "products_with_value": 0,
      "complete": false,
      "source": null
     }
    },
    {
     "month": "2026-02",
     "label": "Feb 2026",
     "count_period": "2026-01",
     "count_date": "2026-02-03",
     "products": 115,
     "stock_on_hand": {
      "value": 620403.0,
      "unit": "pieces",
      "period": "count of Jan 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 728241.93,
      "unit": "pieces",
      "period": "Feb 2026",
      "reason": null,
      "products_with_value": 112,
      "complete": false,
      "missing_reasons": [
       "no_stored_forecast"
      ],
      "forecast_source": [
       "as-served backtest, forecast run 21"
      ]
     },
     "target_stock": {
      "value": null,
      "unit": "pieces",
      "period": "Feb 2026",
      "reason": "not_stored_for_this_month",
      "products_with_value": 0,
      "complete": false,
      "source": null
     }
    },
    {
     "month": "2026-03",
     "label": "Mar 2026",
     "count_period": "2026-02",
     "count_date": "2026-03-02",
     "products": 115,
     "stock_on_hand": {
      "value": 2277933.0,
      "unit": "pieces",
      "period": "count of Feb 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 791209.36,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "forecast_source": [
       "order plan of Mar 2026 (LP run 10)"
      ]
     },
     "target_stock": {
      "value": 888136.94,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "source": "order plan of Mar 2026"
     }
    }
   ]
  }
 ]
}
```

### Example: twelve months (first and last month shown)
`/summary/v2/stock-lines?start=2025-04&end=2026-03`
```json
{
 "route": "GET /summary/v2/stock-lines",
 "principal": "unilever",
 "level": "total",
 "range": {
  "start": "2025-04",
  "end": "2026-03",
  "label": "Apr 2025 – Mar 2026",
  "months": 12
 },
 "unit": "pieces",
 "population": "the 115 products in the Mar 2026 order plan (LP run 10)",
 "population_cycle": "2026-03",
 "lp_run_key": 10,
 "backtest_forecast_run": 21,
 "months_with_stored_plan": [
  "2026-03"
 ],
 "past_targets_note": "Target stock is stored only for the cycles the order plan holds (2026-03 in this range). The backtest's monthly plan exists in script output only (not in the database): a past month answers null with not_stored_for_this_month.",
 "series": [
  {
   "key": "total",
   "label": "Planned Unilever products",
   "months": [
    {
     "month": "2025-04",
     "label": "Apr 2025",
     "count_period": "2025-03",
     "count_date": "2025-04-01",
     "products": 115,
     "stock_on_hand": {
      "value": 1144279.0,
      "unit": "pieces",
      "period": "count of Mar 2025",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 928442.4,
      "unit": "pieces",
      "period": "Apr 2025",
      "reason": null,
      "products_with_value": 86,
      "complete": false,
      "missing_reasons": [
       "no_stored_forecast"
      ],
      "forecast_source": [
       "as-served backtest, forecast run 21"
      ]
     },
     "target_stock": {
      "value": null,
      "unit": "pieces",
      "period": "Apr 2025",
      "reason": "not_stored_for_this_month",
      "products_with_value": 0,
      "complete": false,
      "source": null
     }
    },
    {
     "...": "10 more months, same shape"
    },
    {
     "month": "2026-03",
     "label": "Mar 2026",
     "count_period": "2026-02",
     "count_date": "2026-03-02",
     "products": 115,
     "stock_on_hand": {
      "value": 2277933.0,
      "unit": "pieces",
      "period": "count of Feb 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true
     },
     "rule": {
      "value": 791209.36,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "forecast_source": [
       "order plan of Mar 2026 (LP run 10)"
      ]
     },
     "target_stock": {
      "value": 888136.94,
      "unit": "pieces",
      "period": "Mar 2026",
      "reason": null,
      "products_with_value": 115,
      "complete": true,
      "source": "order plan of Mar 2026"
     }
    }
   ]
  }
 ]
}
```

## Errors

| Status, code | When |
|---|---|
| 422 `summary_bad_range` | `start` is after `end` |
| 422 `summary_range_too_long` | More than 60 months |
| 422 `summary_level_needs_one_principal` | `principal=all` with `level` other than `total` |
| 409 `summary_no_data` | No `end` given, and the principal has no month of real sales |
| 422 (FastAPI list) | A malformed parameter, e.g. `start=2025-13` |
| 403 `missing_permission` | No `dashboard.view` |

## Null reasons

| Code | Meaning |
|---|---|
| `outside_data` | The whole period lies outside the months that have data. |
| `partly_outside_data` | Part of the period lies outside the months that have data, so a total would be incomplete. |
| `not_collected` | Del Monte: no category reported sales in at least one month of the period (a collection gap, not a zero). |
| `category_absent` | Del Monte: this category reported nothing in at least one collected month of the period. |
| `outside_product_lifespan` | The product was not on sale in this period (before its first or after its last recorded sale). |
| `no_sale` | A real zero: the product sold nothing in this period, inside its own selling life. |
| `blank_capture` | Every sales row of this product in the period has a blank quantity: excluded, never read as zero. |
| `no_stock_count` | No stock count exists for this month. |
| `not_in_count` | A real zero: the count was taken and this product was not in it (Unilever's count lists no zero-stock item). |
| `fewer_than_two_counts` | The range holds fewer than two stock counts, so there is no change inside it (use the previous-period comparison). |
| `no_pack_size` | The product has no pack size on file, so its cases cannot be turned into pieces. |
| `base_is_zero` | The comparison value is zero, so a percentage change is undefined. |
| `comparison_missing` | One side of the comparison is null, so there is no change to report. |
| `no_stored_forecast` | No forecast is stored for this product and month (not in the order plan, nor in the as-served backtest). |
| `not_stored_for_this_month` | No order plan is stored for this month: the target stock exists only for the cycles the live plan holds. |
| `needs_lp_view` | Target stock is an order-plan figure: it needs the permission to view reorder recommendations. |
| `no_pieces_delmonte` | Del Monte has no product-level pieces in any source: its sales are recorded in pesos by category. |
| `no_product_forecast_delmonte` | Del Monte has no per-product forecast, so neither the 3-week rule in pieces nor a target stock exists. |
| `stock_not_by_category_delmonte` | Del Monte's stock count has no category, so stock cannot be split by category. |
| `combined_needs_both` | The combined figure needs both principals to have a value for this period. |

## Speed (measured locally, 2026-11-30, TestClient against a local Postgres; not measured on Render)

| Request | Time | Size before gzip |
|---|---|---|
| comparison, 12 months, product level, pieces | 0.17 s | 2.0 MB (about 1,300 product rows plus about 1,060 stock rows) |
| comparison, 12 months, product level, pesos | 0.70 s | 2.5 MB |
| stock-lines, 13 months, product level (115 series) | 0.11 s | 0.8 MB |
| stock-lines, 13 months, category level | 0.09 s | 64 KB |
| any total-level request | 0.04 to 0.5 s | 4 to 8 KB |

Responses are gzip-compressed (`backend/main.py`). For a product table, ask with `limit` (for example 50), or filter by `category`.
