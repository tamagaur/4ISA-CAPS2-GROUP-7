# Dashboard fixes, 2026-12-02: what changed and what is left for Audrey

Dated record (2026-12-02, Kelvin's run-through of Yuan's decisions D1-D5 on top of the Dashboard audit of the same day).
Figures as of 2026-12-02, read on the local copy of live (restored from full_backup_20261130T163346Z); nothing was read from or
written to live. Starting commit fdd6fa1 (thea-dashboardedits = kelvin-be). No visual redesign: chart types, line style, layout,
section order, card designs and colours are unchanged; what changed is which month, value, rule and wording each card shows.

## Yuan's decisions applied
- D1, the latest month: every headline uses the range's last month, capped at the latest month with sales (Feb 2026 for Unilever).
  A flagged stock count in that month is the headline, shown with its flag, plus one line for the last unflagged month in the range.
  The "a flagged count is never the headline" rule is gone (backend/data_notes.py and the page text).
- D2, SSM's 3-week rule, two labelled definitions in one shared function each (backend/three_week_rule.py, mirrored in
  frontend/src/utils/threeWeekRule.js): (a) a past month, 3 x that month's pieces sold / (days in the month / 7), "3 weeks of
  that month's sales"; (b) the plan and What to order, 3 x forecast / (365.25 / 12 / 7), "3 weeks of forecast demand". A month
  with no sales has no rule value ("no sales recorded"), never 0. The LP's own constraint (analytics/optimization/lp.py) is the
  optimiser and was not touched.
- D3, plan cards: More than needed, Could run out and To order read the plan's own count (2 Mar 2026), are priced at it, do not
  follow the range, and say "Mar 2026 plan · fixed". Could run out is the same 15 products on Summary and What to order.
- D4, spoilage categories: food = Condiments, Cooking Aids, Dressings, Scratch Cooking Aids, Mini Meals, Other Foods, Other
  Nutrition; longer shelf life = Home & Hygiene and every personal-care and fabric category; Unclassified (or any unlisted
  category) = "unknown", shown separately.
- D5, re-coded products: not paired. 101 candidates (38 HIGH, 63 MEDIUM) are in docs/RECODE_CANDIDATES.md and
  backend/recode_candidates.py for Yuan to confirm; until then they are flagged, never treated as drops.

## What changed, card by card (Audrey: the frontend files are yours; each change is content, not design)
Summary tiles (Dashboard.jsx)
- Pieces sold and Stock on hand read the same month. Stock shows the flagged Feb 2026 count (3,800,930 pcs) with its flag and
  "Last unflagged month, Jan 2026: -0.1% overall, yet +662k above the rule and -668k below".
- The stock verdict compares the headline month with the month before on both sides of the rule.
- Plan tiles say "Mar 2026 plan · fixed"; each tile names its product set (all sold / all counted / plan products).
- Tile text wraps inside the tile at 1366, 1536 and 1920 px (ui/cardParts.css: the stacked foot no longer wraps into a second
  column past the card's edge).
- A line under the tiles: "Pieces = the selling unit SSM records; sizes differ by product."
Pieces sold and stock on hand, by month (DashboardPieces.jsx, backend/dashboard_pieces.py)
- The rule is definition (a) and is labelled so; March 2026 (a count, no sales) shows "n/s: no sales recorded" instead of
  "+1668k / -0.0k", and the rule line no longer drops to 0.
- One line names why above - below differs from stock - rule (e.g. Feb 2026: 77 counted products outside this set, 10,881 pcs).
- Partial counts (Mar 2024, Apr 2024, May 2025: the count misses 17.8%, 20.7%, 34.4% of the month's sales pesos) are labelled.
How far off is each product?
- The bar colour follows the same baseline as the gap: no negative gap is blue any more. "NEED" is "Required on hand (forecast +
  target)". Each toggle states its baseline in one line. All 115 plan products are listed ("See all 115"), so all 15 could-run-out
  products are reachable. The product set is named.
How fast is stock moving?
- The headline month (flagged or not, with the last unflagged month); turnover to two decimals plus days of stock; "No stock
  count for <month>" only when the previous count is truly missing (the count before the range is now served).
Money tied up / Stock with no sale / Could the extra stock spoil?
- Tied up is priced at the plan's count (all 46 products priced). Stock with no sale reads the headline month's count, says when
  it is flagged, and its "Others" row gives real pieces. Spoilage: "Shelf life assumed from category", "longer shelf life", no
  Taglish quote, D4 groups, an "Unknown shelf life" line, sorted by value at risk, and the formula it really uses.
Sales & stock
- Lede: the range's last month (not "the highest month shown"), that month's own count with its flag, and the last unflagged count.
- The chart title states each series' price basis; partial counts are named under it; weeks of cover uses definition (a).
Top products
- ABC stock bar reads the headline month's count and says when it is flagged or partial. The class pop-up compares equal periods.
- Changes in the top sellers: candidates are tagged "Possible code change" and left out of the biggest-change headline (the
  headline says how many); Price/pc shows "n/a" with a reason where a side has no sale or returns at or above sales; names wrap
  and the columns fit at 1366 and 1536.
Forecast
- The card always shows the Mar 2026 forecast; for a range that does not reach Feb 2026 the actual sales beside it are the same
  number of months ending there, and the card says so. "What moves the forecast" always starts from Feb 2026's sales. The worked
  example shows the factor so the numbers multiply out (x 1.04986, not x 1.05).
What to order
- "Could run out (below safety stock): 15 of 115 plan products" replaces "Top sellers below safety stock 49 of 102"; Below target
  stock says how many are below safety stock. The policy card is labelled "3 weeks of forecast demand". The order table's column
  is "Target stock (pieces)" (it never held forecast + target).
SKU Forecast
- "Company-wide miss" is "Miss on the company total" (all products added up, not the product-level WAPE); the plan list says
  "pcs forecast next month (not the order)"; a candidate old code says "Stopped selling - possible code change to <new code>"
  instead of "Stock may have run out"; "adviser sign-off pending" is off every screen (also the Reference Guide).

## Left for Audrey (not changed here: each needs a design or layout decision)
- Smoothed lines (Recharts type="monotone") still draw values between counts that were never counted, e.g. the hump through the
  flagged Feb 2026 count; the code comments at Charts.jsx that say "straight" are still wrong.
- Tab repetition: the five tiles repeat on Summary, Sales & stock and Top products; the Summary's pesos view is the Sales & stock
  chart; 330,212 / 64 appears three times.
- "At a glance" placement at the bottom of Summary.
- The real Mar 2026 stock count (counted 6 Apr 2026) is drawn inside the "NOT YET HAPPENED" shading on Sales & stock.
- Product names in Money tied up and Stock with no sale are cut to a few letters at 1366 px (the full name is the hover title).
- The flagged-count banner at the top of the page now shows whenever the headline month is Feb 2026 (D1); its placement is yours.

## Left for Yuan (decisions)
- Confirm or reject each re-code pair (backend/recode_candidates.py). Stopped codes still in the March plan and re-codes scored as
  forecast misses are reported in docs/RECODE_CANDIDATES.md and NOT changed (that would move a manuscript accuracy figure).
- "Changes in the top sellers" compares overlapping windows when the range is longer than 12 months (same months a year apart).
- Whether a product side with no sales row counts as 0 pieces in that card (63 products are not drawn in the pieces view).
- Beverages has no D4 group (none is in a count today); it would read "unknown".

## Verification (2026-12-02, local copy only)
- Control grid, the audit's every combination again plus SKU Forecast: 211 combinations, 205 PASS, 6 FAIL. Of the audit's 37 FAILs,
  31 now pass; the 6 still failing are all the overlapping-windows item left for Yuan above; no FAIL is new. Evidence:
  local/dashboard_fix_2026-12-02/GRID.md, BEFORE_AFTER.md, shots/ (git-ignored).
- Recomputation (own SQL, local/dashboard_fix_2026-12-02/recompute.py): stock 3,800,930 pcs / P46.6M at the Feb 2026 count; Jan 2026
  -0.1% overall, +662k / -668k; Feb 2026 +187%, +2,536k / -71.3k, 77 products outside the set holding 10,881 pcs (above - below +
  outside = stock - rule exactly); cover 8.6 weeks, turnover 0.64, 44 days; more than needed 46 / 569,505 pcs / P4.19M; could run
  out 15 / 18,803 pcs / 3 not counted; idle 83 products / P1.42M, Others 78 products / 6,327 pcs. Each equals the screen.
- scripts/check.sh --full on the local copy: every check passes once the pytest totals were re-pinned for the 8 new tests (3,083 to
  3,091 collected); the pinned figures, the six evaluation metrics and the manuscript statements are unchanged; no connection left
  the machine. The March 2026 plan is still 115 rows / 330,212 pieces.
- Month load: three of the changed files are in the load's import closure, so it was re-rehearsed: every step exact, attestation
  rewritten (docs/MONTH_LOAD_REHEARSAL.json).
