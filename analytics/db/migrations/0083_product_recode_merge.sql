-- 0083_product_recode_merge.sql - merged re-codes (Yuan's decision R1, 2026-12-02): an old Unilever product code's sales and stock
-- counts are counted under the code that replaced it, by every reader, from one table that one file fills.
--
-- product_recode       one row per merged pair (old product -> new product). EMPTY when created. scripts/recode_pairs_sync.py makes it
--                      equal to analytics/recode_pairs_confirmed.csv (the single source, analytics/recode_pairs.py), and nothing else
--                      writes it. Deleting a row un-merges that pair everywhere (then the chain is re-run: scripts/apply_recode_merge.py).
-- unilever_sku_demand_fact_real   the old product's rows carry the new product's key and code. A month both codes sold is ONE row:
--                      quantity_sold, net_amount and gsv added (SUM: a blank capture beside a value counts as nothing, both blank stays
--                      blank), the other columns taken from the new code's row when it has one. Rows of every other product are as before.
--                      The top-level WHERE stays exactly "WHERE is_demo = false" (analytics/demo_session.REAL_ONLY widens that text
--                      during a month load), so the merge sits inside the subquery and groups labelled rows apart from real ones.
-- inventory_fact_real  the same for stock counts, one row per (new product, snapshot_date, region): cases, loose pieces, valuation, cost,
--                      blocked and PO quantities added. Only pairs of two Unilever products are accepted (the trigger below), so Del
--                      Monte's rows read exactly as before.
-- mart.refresh()       sales_mart and inventory_mart remap the old product the same way (from 0050's body, two FROM clauses changed),
--                      and its p_partial_counts default is analytics.params.POSSIBLY_PARTIAL_COUNTS since R2 (2024-03, 2024-04, 2025-05),
--                      and accuracy_mart leaves a merged pair's old product out (a stored run's forecast for it would score against 0).
-- mart.refresh_error_decomposition()   gains p_run_labels: the as-served backtest runs it scores are the ones named (analytics/marts
--                      passes the three calendar-adjusted runs of the pair set in force, analytics/run_labels.py), so taking a pair out
--                      and re-running gives back exactly the decomposition of before. NULL keeps 0077's rule (newest matching run).
--
-- With product_recode empty every view and mart returns exactly what it returned before (the subqueries over the pairs return nothing).
-- Additive: 1 table created (0 rows), 2 views and mart.refresh replaced with the same columns and signature, the decomposition
-- function re-created with one more (defaulted) argument. No data row written or changed.
-- Row-level security on, no policy, as 0081 does for every table.
--
-- Rollback: CREATE OR REPLACE VIEW unilever_sku_demand_fact_real AS SELECT demand_key, product_key, sku_code, calendar_month, region,
--           quantity_sold, net_amount, _src_file, _src_sheet, is_demo, gsv FROM unilever_sku_demand_fact WHERE is_demo = false.
--           CREATE OR REPLACE VIEW inventory_fact_real AS SELECT (its 24 columns in table order) FROM inventory_fact WHERE is_demo = false.
--           mart.refresh from 0050's body. DROP FUNCTION mart.refresh_error_decomposition(text, numeric, integer, text, text[])
--           and 0077's CREATE OR REPLACE FUNCTION of it. DROP TABLE product_recode. DROP FUNCTION product_recode_check().
--           DELETE FROM schema_migrations WHERE filename = '0083_product_recode_merge.sql'.
-- (No semicolons in comments: scripts/run_canonical_load splits statements on them.)

CREATE TABLE IF NOT EXISTS product_recode (
    old_product_key  BIGINT PRIMARY KEY REFERENCES product_dimension (product_key),
    new_product_key  BIGINT NOT NULL UNIQUE REFERENCES product_dimension (product_key),
    old_sku_code     TEXT NOT NULL,
    new_sku_code     TEXT NOT NULL,
    pairs_file       TEXT NOT NULL,
    synced_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT product_recode_not_self CHECK (old_product_key <> new_product_key)
);
COMMENT ON TABLE product_recode IS
    'Merged re-codes (R1, Yuan 2026-12-02): old product -> new product. Written only by scripts/recode_pairs_sync.py from analytics/recode_pairs_confirmed.csv. Not confirmed by SSM.';

-- A pair must be two Unilever SKU products, and a product is on one side of one pair at most (no chain A -> B -> C).
CREATE OR REPLACE FUNCTION product_recode_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM product_dimension
        WHERE product_key IN (NEW.old_product_key, NEW.new_product_key) AND principal = 'unilever' AND grain = 'sku') <> 2 THEN
        RAISE EXCEPTION 'product_recode: % and % must both be Unilever SKU products', NEW.old_product_key, NEW.new_product_key;
    END IF;
    IF EXISTS (SELECT 1 FROM product_recode r
               WHERE r.old_product_key <> NEW.old_product_key
                 AND (r.new_product_key = NEW.old_product_key OR r.old_product_key = NEW.new_product_key)) THEN
        RAISE EXCEPTION 'product_recode: a product is merged at most once and never chained (% -> %)', NEW.old_product_key, NEW.new_product_key;
    END IF;
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS product_recode_check ON product_recode;
CREATE TRIGGER product_recode_check BEFORE INSERT OR UPDATE ON product_recode FOR EACH ROW EXECUTE FUNCTION product_recode_check();
REVOKE EXECUTE ON FUNCTION product_recode_check() FROM PUBLIC;
ALTER TABLE product_recode ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE VIEW unilever_sku_demand_fact_real AS
SELECT demand_key, product_key, sku_code, calendar_month, region, quantity_sold, net_amount, _src_file, _src_sheet, is_demo, gsv
FROM (
    SELECT f.demand_key, f.product_key, f.sku_code, f.calendar_month, f.region, f.quantity_sold, f.net_amount,
           f._src_file, f._src_sheet, f.is_demo, f.gsv
    FROM unilever_sku_demand_fact f
    WHERE NOT EXISTS (SELECT 1 FROM product_recode r WHERE f.product_key IN (r.old_product_key, r.new_product_key))
    UNION ALL
    SELECT (array_agg(m.demand_key ORDER BY m.from_old, m.demand_key))[1],
           m.merged_key, m.merged_sku, m.calendar_month,
           (array_agg(m.region ORDER BY m.from_old, m.demand_key))[1],
           SUM(m.quantity_sold)::numeric(14,2), SUM(m.net_amount)::numeric(14,2),
           (array_agg(m._src_file ORDER BY m.from_old, m.demand_key))[1],
           (array_agg(m._src_sheet ORDER BY m.from_old, m.demand_key))[1],
           m.is_demo, SUM(m.gsv)::numeric(14,2)
    FROM (SELECT f.*, r.new_product_key AS merged_key, r.new_sku_code AS merged_sku, f.product_key = r.old_product_key AS from_old
          FROM unilever_sku_demand_fact f
          JOIN product_recode r ON f.product_key IN (r.old_product_key, r.new_product_key)) m
    GROUP BY m.merged_key, m.merged_sku, m.calendar_month, m.is_demo, CASE WHEN m.is_demo THEN m._src_file END
) merged
WHERE is_demo = false;

CREATE OR REPLACE VIEW inventory_fact_real AS
SELECT inventory_key, product_key, sku_code, snapshot_date, principal, region, quantity_on_hand, _src_file, _src_sheet, is_demo, _period,
       quantity_pieces, valuation, cost, unit_cost_per_case, blocked_qty_cases, blocked_qty_pieces, stock_status, days_offset,
       demand_period, valuation_source, fill_source, po_qty_cases, po_qty_pieces
FROM (
    SELECT f.inventory_key, f.product_key, f.sku_code, f.snapshot_date, f.principal, f.region, f.quantity_on_hand, f._src_file,
           f._src_sheet, f.is_demo, f._period, f.quantity_pieces, f.valuation, f.cost, f.unit_cost_per_case, f.blocked_qty_cases,
           f.blocked_qty_pieces, f.stock_status, f.days_offset, f.demand_period, f.valuation_source, f.fill_source,
           f.po_qty_cases, f.po_qty_pieces
    FROM inventory_fact f
    WHERE NOT EXISTS (SELECT 1 FROM product_recode r WHERE f.product_key IN (r.old_product_key, r.new_product_key))
    UNION ALL
    SELECT (array_agg(m.inventory_key ORDER BY m.from_old, m.inventory_key))[1],
           m.merged_key, m.merged_sku, m.snapshot_date,
           (array_agg(m.principal ORDER BY m.from_old, m.inventory_key))[1],
           m.region, SUM(m.quantity_on_hand)::numeric(14,2),
           (array_agg(m._src_file ORDER BY m.from_old, m.inventory_key))[1],
           (array_agg(m._src_sheet ORDER BY m.from_old, m.inventory_key))[1],
           m.is_demo,
           (array_agg(m._period ORDER BY m.from_old, m.inventory_key))[1],
           SUM(m.quantity_pieces)::numeric(14,2), SUM(m.valuation)::numeric(14,2), SUM(m.cost)::numeric(14,2),
           (array_agg(m.unit_cost_per_case ORDER BY m.from_old, m.inventory_key))[1],
           SUM(m.blocked_qty_cases), SUM(m.blocked_qty_pieces),
           (array_agg(m.stock_status ORDER BY m.from_old, m.inventory_key))[1],
           (array_agg(m.days_offset ORDER BY m.from_old, m.inventory_key))[1],
           (array_agg(m.demand_period ORDER BY m.from_old, m.inventory_key))[1],
           (array_agg(m.valuation_source ORDER BY m.from_old, m.inventory_key))[1],
           (array_agg(m.fill_source ORDER BY m.from_old, m.inventory_key))[1],
           SUM(m.po_qty_cases), SUM(m.po_qty_pieces)
    FROM (SELECT f.*, r.new_product_key AS merged_key, r.new_sku_code AS merged_sku, f.product_key = r.old_product_key AS from_old
          FROM inventory_fact f
          JOIN product_recode r ON f.product_key IN (r.old_product_key, r.new_product_key)) m
    GROUP BY m.merged_key, m.merged_sku, m.snapshot_date, m.region, m.is_demo, CASE WHEN m.is_demo THEN m.fill_source END
) merged
WHERE is_demo = false;

CREATE OR REPLACE FUNCTION mart.refresh(
    p_trigger text DEFAULT 'manual',
    p_idle_months integer DEFAULT 6,
    p_partial_counts text[] DEFAULT ARRAY['2024-03', '2024-04', '2025-05'],
    p_low_weeks numeric DEFAULT 1.0,
    p_avg_months integer DEFAULT 12,
    p_avg_min_months integer DEFAULT 3
) RETURNS jsonb LANGUAGE plpgsql SET search_path = mart, public AS $$
DECLARE
    t0 timestamptz := clock_timestamp();
    v_counts jsonb;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('mart.refresh'));

    -- sales_mart --------------------------------------------------------------
    DELETE FROM mart.sales_mart;

    INSERT INTO mart.sales_mart
    SELECT 'unilever', 'product', d.product_key, pd.category_path,
           d.period, mart.data_kind(d.is_demo, d.fill_source), mart.source_tag(d.is_demo, d.fill_source),
           true,
           (d.is_demo AND d.period < (SELECT MIN(calendar_month) FROM unilever_sku_demand_fact WHERE is_demo = false)),
           d.pieces, d.pieces_null_rows, true, d.pesos, 'vat_inclusive', d.gsv, d.source_rows
    FROM (
        -- 0083: a merged re-code's old product counts under its new product (product_recode). A merged month with a
        -- quantity on either side is not a blank capture (the merged quantity is the sum of what was captured).
        SELECT COALESCE(rc.new_product_key, f.product_key) AS product_key, f.calendar_month AS period, f.is_demo, f.fill_source,
               SUM(f.quantity_sold) AS pieces,
               (CASE WHEN bool_or(rc.old_product_key IS NOT NULL) THEN (COUNT(f.quantity_sold) = 0)::int
                     ELSE COUNT(*) - COUNT(f.quantity_sold) END)::int AS pieces_null_rows,
               SUM(f.net_amount) AS pesos, SUM(f.gsv) AS gsv, COUNT(*)::int AS source_rows
        FROM unilever_sku_demand_fact f
        LEFT JOIN product_recode rc ON rc.old_product_key = f.product_key
        GROUP BY COALESCE(rc.new_product_key, f.product_key), f.calendar_month, f.is_demo, f.fill_source
    ) d
    LEFT JOIN product_dimension pd ON pd.product_key = d.product_key;

    INSERT INTO mart.sales_mart
    SELECT 'delmonte', 'category', s.product_key, COALESCE(pd.category_path, s.category_path),
           s.period, mart.data_kind(s.is_demo, s.fill_source), mart.source_tag(s.is_demo, s.fill_source),
           true, false,
           s.pieces, s.pieces_null_rows, false, s.pesos,
           CASE WHEN s.tax_inclusive THEN 'vat_inclusive_recorded_with_tax' ELSE 'ex_vat' END, NULL, s.source_rows
    FROM (
        SELECT product_key, _period AS period, is_demo, fill_source, MIN(category_path) AS category_path,
               SUM(quantity) AS pieces, (COUNT(*) - COUNT(quantity))::int AS pieces_null_rows,
               SUM(net_amount) AS pesos, bool_or(COALESCE(net_amount_tax_inclusive, false)) AS tax_inclusive,
               COUNT(*)::int AS source_rows
        FROM sellout_fact
        GROUP BY product_key, _period, is_demo, fill_source
    ) s
    LEFT JOIN product_dimension pd ON pd.product_key = s.product_key;

    INSERT INTO mart.sales_mart
    SELECT f.principal, 'product', f.product_key, COALESCE(pd.category_path, f.category_path),
           f.period, mart.data_kind(f.is_demo, f.fill_source), mart.source_tag(f.is_demo, f.fill_source),
           false, false,
           f.pieces, f.pieces_null_rows, false, f.pesos,
           CASE WHEN f.period IN (SELECT _period FROM sellout_fact WHERE is_demo = false AND net_amount_tax_inclusive)
                THEN 'vat_inclusive_recorded_with_tax' ELSE 'ex_vat' END,
           NULL, f.source_rows
    FROM (
        SELECT principal, product_key, _period AS period, is_demo, fill_source, MIN(category_path) AS category_path,
               SUM(quantity) AS pieces, (COUNT(*) - COUNT(quantity))::int AS pieces_null_rows,
               SUM(net_amount) AS pesos, COUNT(*)::int AS source_rows
        FROM sku_demand_fill
        GROUP BY principal, product_key, _period, is_demo, fill_source
    ) f
    LEFT JOIN product_dimension pd ON pd.product_key = f.product_key;
    ANALYZE mart.sales_mart;

    -- sales_month (NEW 2026-10-11, 0050): the same GROUP BY 0041's view ran per request,
    -- now stored once per refresh -- SNAPSHOT_SQL's column list is unchanged.
    DELETE FROM mart.sales_month;

    INSERT INTO mart.sales_month
    SELECT principal, period, data_kind,
           SUM(pesos) AS pesos, SUM(pieces) AS pieces,
           COUNT(DISTINCT product_key) AS products,
           bool_and(pieces_unit_confirmed) AS pieces_unit_confirmed,
           bool_or(pesos_basis = 'vat_inclusive_recorded_with_tax') AS any_recorded_with_tax,
           bool_or(preview_placeholder) AS preview_placeholder,
           SUM(source_rows) AS source_rows
    FROM mart.sales_mart
    WHERE in_principal_total
    GROUP BY principal, period, data_kind;

    -- flow_month --------------------------------------------------------------
    DELETE FROM mart.flow_month;

    -- Purchases on the sales line's tax basis: Del Monte's Net Amount includes VAT
    -- (tax_amount / net_amount = 12/112), its sell-out does not.
    INSERT INTO mart.flow_month
    SELECT principal, _period, 'purchases', mart.data_kind(is_demo, fill_source), mart.source_tag(is_demo, fill_source),
           SUM(CASE WHEN principal = 'delmonte' THEN net_amount - COALESCE(tax_amount, 0) ELSE net_amount END),
           SUM(units_received), NULL,
           CASE WHEN principal = 'delmonte' THEN 'ex_vat' ELSE 'vat_inclusive' END,
           COUNT(*)::int, 0, NULL
    FROM purchase_fact
    GROUP BY principal, _period, is_demo, fill_source;

    INSERT INTO mart.flow_month
    SELECT principal, _period, 'estimated_receipts', mart.data_kind(is_demo, fill_source), mart.source_tag(is_demo, fill_source),
           SUM(receipt_value), SUM(receipt_pieces), NULL, 'last_purchase_price',
           COUNT(*)::int, (COUNT(*) FILTER (WHERE flag = 'negative_balance'))::int, COUNT(DISTINCT product_key)::int
    FROM derived_receipt_fact
    GROUP BY principal, _period, is_demo, fill_source;

    INSERT INTO mart.flow_month
    SELECT principal, _period, 'returns', mart.data_kind(is_demo, fill_source), mart.source_tag(is_demo, fill_source),
           SUM(net_amount), SUM(quantity_pieces), SUM(quantity_cases), 'net_amount_as_recorded',
           COUNT(*)::int, 0, NULL
    FROM salesreturn_fact
    GROUP BY principal, _period, is_demo, fill_source;

    -- inventory_mart ----------------------------------------------------------
    DELETE FROM mart.inventory_mart;

    INSERT INTO mart.inventory_mart
    WITH base AS (
        SELECT i.principal, i.product_key, i._period AS period,
               mart.data_kind(i.is_demo, i.fill_source) AS data_kind,
               mart.source_tag(i.is_demo, i.fill_source) AS source_tag,
               MIN(i.snapshot_date) AS first_date, MAX(i.snapshot_date) AS last_date,
               MIN(i.demand_period) AS demand_period,
               SUM(i.quantity_on_hand) AS cases, SUM(i.quantity_pieces) AS loose_pieces,
               SUM(COALESCE(i.valuation, i.quantity_on_hand * i.unit_cost_per_case)) AS pesos,
               bool_or(i.stock_status = 'Active') AS any_active,
               bool_or(i.stock_status = 'Inactive') AS any_inactive,
               COUNT(*)::int AS source_rows
        -- 0083: a merged re-code's old product's count rows count under its new product (product_recode).
        FROM (SELECT f.principal, COALESCE(rc.new_product_key, f.product_key) AS product_key, f._period, f.is_demo, f.fill_source,
                     f.snapshot_date, f.demand_period, f.quantity_on_hand, f.quantity_pieces, f.valuation,
                     f.unit_cost_per_case, f.stock_status
              FROM inventory_fact f
              LEFT JOIN product_recode rc ON rc.old_product_key = f.product_key) i
        GROUP BY i.principal, i.product_key, i._period, mart.data_kind(i.is_demo, i.fill_source),
                 mart.source_tag(i.is_demo, i.fill_source)
    ),
    -- The day a count was taken: Unilever's SSIS file states it (one snapshot_date per
    -- count); Del Monte's stored date is a 1st-of-month placeholder (DEC-12), never shown.
    count_day AS (
        SELECT principal, period, source_tag, MIN(first_date) AS first_date, MAX(last_date) AS last_date
        FROM base GROUP BY principal, period, source_tag
    ),
    seq AS (
        SELECT principal, period, source_tag,
               LAG(period) OVER (PARTITION BY principal, source_tag ORDER BY period) AS prev_period
        FROM count_day
    ),
    sized AS (
        SELECT b.*,
               CASE WHEN b.principal = 'unilever' AND pd.pack_size ~ '^[0-9]+(\.[0-9]+)?$' AND pd.pack_size::numeric > 0
                    THEN pd.pack_size::numeric END AS pack_size,
               CASE WHEN cd.first_date = cd.last_date AND b.principal = 'unilever' THEN cd.last_date END AS count_date
        FROM base b
        JOIN count_day cd USING (principal, period, source_tag)
        LEFT JOIN product_dimension pd ON pd.product_key = b.product_key
    ),
    priced AS (
        SELECT s.*,
               CASE WHEN s.pack_size IS NOT NULL THEN s.cases * s.pack_size + COALESCE(s.loose_pieces, 0) END AS pieces,
               CASE WHEN s.pack_size IS NULL THEN 'no_pack_size' END AS pieces_flag
        FROM sized s
    ),
    lagged AS (
        SELECT p.*,
               LAG(p.period) OVER w AS row_prev_period,
               LAG(p.pieces) OVER w AS row_prev_pieces,
               LAG(p.pesos) OVER w AS row_prev_pesos
        FROM priced p
        WINDOW w AS (PARTITION BY p.product_key, p.source_tag ORDER BY p.period)
    )
    SELECT l.principal, l.product_key, l.period, l.count_date, l.demand_period, l.data_kind, l.source_tag,
           l.cases, l.loose_pieces, l.pack_size, l.pieces, l.pieces_flag, l.pesos,
           l.any_active, l.any_inactive,
           q.prev_period,
           CASE WHEN q.prev_period IS NULL THEN NULL ELSE l.row_prev_period IS NOT DISTINCT FROM q.prev_period END,
           CASE WHEN l.row_prev_period = q.prev_period THEN l.row_prev_pieces END,
           CASE WHEN l.row_prev_period = q.prev_period THEN l.row_prev_pesos END,
           l.source_rows
    FROM lagged l
    JOIN seq q USING (principal, period, source_tag);
    ANALYZE mart.inventory_mart;

    -- inventory_count (NEW 2026-10-11, 0050): the same GROUP BY 0041's view ran per request.
    DELETE FROM mart.inventory_count;

    INSERT INTO mart.inventory_count
    SELECT principal, period, data_kind,
           MIN(count_date) AS first_count_date, MAX(count_date) AS count_date,
           CASE WHEN principal <> 'unilever'
                THEN 'count date not loaded (DEC-12): the stored date is a 1st-of-month placeholder' END AS count_date_note,
           'last_purchase_price' AS pesos_basis,
           SUM(pesos) AS pesos, SUM(pieces) AS pieces, SUM(cases) AS cases,
           COUNT(*) AS products,
           COUNT(*) FILTER (WHERE pieces_flag = 'no_pack_size') AS products_no_pack_size,
           SUM(source_rows) AS source_rows
    FROM mart.inventory_mart
    GROUP BY principal, period, data_kind;

    -- idle_stock (real counts x real sales, Unilever: Del Monte has no product-level real sales)
    DELETE FROM mart.idle_stock;

    INSERT INTO mart.idle_stock
    WITH sales_months AS (
        SELECT DISTINCT period FROM mart.sales_mart
        WHERE principal = 'unilever' AND level = 'product' AND data_kind = 'real'
    ),
    counts AS (
        SELECT DISTINCT period FROM mart.inventory_mart WHERE principal = 'unilever' AND data_kind = 'real'
    ),
    win AS (
        SELECT c.period AS count_period,
               (SELECT MAX(sm.period) FROM sales_months sm WHERE sm.period <= c.period) AS window_end
        FROM counts c
    ),
    full_win AS (
        SELECT w.count_period, w.window_end, mart.month_add(w.window_end, 1 - p_idle_months) AS window_start
        FROM win w
        WHERE w.window_end IS NOT NULL
          AND (SELECT COUNT(*) FROM sales_months sm
               WHERE sm.period BETWEEN mart.month_add(w.window_end, 1 - p_idle_months) AND w.window_end) = p_idle_months
    ),
    idle AS (
        SELECT w.count_period, w.window_start, w.window_end, i.*
        FROM full_win w
        JOIN mart.inventory_mart i ON i.principal = 'unilever' AND i.data_kind = 'real' AND i.period = w.count_period
        WHERE NOT EXISTS (
            SELECT 1 FROM mart.sales_mart s
            WHERE s.level = 'product' AND s.product_key = i.product_key AND s.data_kind = 'real'
              AND s.period BETWEEN w.window_start AND w.window_end AND s.pieces > 0
        )
    )
    SELECT 'unilever', d.count_period, d.count_date, d.product_key,
           d.pesos, d.pieces, d.cases, ls.last_sale, ls.last_sale IS NULL,
           d.window_start, d.window_end, p_idle_months
    FROM idle d
    LEFT JOIN LATERAL (
        SELECT MAX(s.period) AS last_sale FROM mart.sales_mart s
        WHERE s.level = 'product' AND s.product_key = d.product_key AND s.data_kind = 'real'
          AND s.period <= d.window_end AND s.pieces > 0
    ) ls ON true;

    -- accuracy_mart -----------------------------------------------------------
    DELETE FROM mart.accuracy_mart;

    INSERT INTO mart.accuracy_mart (
        run_id, forecast_source, run_label, cohort, principal, product_key, category_path, month,
        forecast_pieces, actual_pieces, ma3_pieces, miss_pieces, abs_miss_pieces, direction, run_length,
        price_per_piece, miss_pesos, abs_miss_pesos, surplus_pesos, shortage_pesos,
        opening_count_period, opening_pieces, closing_pieces, possibly_stock_limited, method, bin, status,
        avg_monthly_pieces, stock_limited_reason, count_possibly_partial)
    WITH bounds AS (
        SELECT MIN(period) AS first_month, MAX(period) AS last_month FROM mart.sales_mart
        WHERE principal = 'unilever' AND level = 'product' AND data_kind = 'real'
    ),
    real_counts AS (
        SELECT DISTINCT period FROM mart.inventory_mart WHERE principal = 'unilever' AND data_kind = 'real'
    ),
    v AS (
        SELECT r.run_id, r.kind, r.label, r.cohort, fv.product_key, fv.month, fv.forecast_pieces, fv.ma3_pieces,
               fv.method, fv.bin, fv.status,
               pd.principal, pd.category_path,
               -- Actual: real sales only. No row in a covered month = nothing sold (the
               -- series the router fits fills those with 0); a blank quantity = missing,
               -- never 0 (2026-10-03 blank-quantity decision); after the last real
               -- month = not known yet.
               CASE WHEN fv.month > b.last_month OR fv.month < b.first_month THEN NULL
                    WHEN rs.product_key IS NULL THEN 0
                    WHEN rs.pieces_null_rows > 0 THEN NULL
                    ELSE rs.pieces END AS actual_pieces,
               CASE WHEN fv.month > b.last_month OR fv.month < b.first_month THEN NULL
                    WHEN rs.product_key IS NULL THEN 0
                    WHEN rs.pieces_null_rows > 0 THEN NULL
                    ELSE rs.pesos END AS actual_pesos,
               mart.month_add(fv.month, -1) AS opening_period,
               oc.period IS NOT NULL AS opening_counted, oi.pieces AS opening_row_pieces, oi.product_key IS NOT NULL AS opening_listed,
               cc.period IS NOT NULL AS closing_counted, ci.pieces AS closing_row_pieces, ci.product_key IS NOT NULL AS closing_listed
        FROM mart.forecast_run r
        JOIN mart.forecast_run_value fv ON fv.run_id = r.run_id
        LEFT JOIN product_dimension pd ON pd.product_key = fv.product_key
        CROSS JOIN bounds b
        LEFT JOIN mart.sales_mart rs ON rs.level = 'product' AND rs.product_key = fv.product_key
              AND rs.period = fv.month AND rs.source_tag = 'real'
        LEFT JOIN real_counts oc ON oc.period = mart.month_add(fv.month, -1)
        LEFT JOIN mart.inventory_mart oi ON oi.principal = 'unilever' AND oi.data_kind = 'real'
              AND oi.period = mart.month_add(fv.month, -1) AND oi.product_key = fv.product_key
        LEFT JOIN real_counts cc ON cc.period = fv.month
        LEFT JOIN mart.inventory_mart ci ON ci.principal = 'unilever' AND ci.data_kind = 'real'
              AND ci.period = fv.month AND ci.product_key = fv.product_key
        -- 0083: a merged re-code's OLD product is not scored: its sales now count under the new product, so a stored run's
        -- forecast for it would be scored against 0 (runs written before the merge, e.g. 20-23).
        WHERE NOT EXISTS (SELECT 1 FROM product_recode rc WHERE rc.old_product_key = fv.product_key)
    ),
    -- The yardstick of kelvin/surplus-bias-experiment 3226cc4 README Part 0.1: the product's
    -- mean monthly pieces over the p_avg_months months BEFORE the month, counted from its
    -- first sale (a month without a row = 0; a blank quantity = 0, as the forecast runner
    -- reads it), at least p_avg_min_months months; one week = that mean x 12 / 52. The month
    -- itself is left out, so a stockout cannot lower its own yardstick.
    first_sale AS (
        SELECT product_key, MIN(period) AS first_month FROM mart.sales_mart
        WHERE principal = 'unilever' AND level = 'product' AND data_kind = 'real' AND pieces > 0
        GROUP BY product_key
    ),
    yard AS (
        SELECT k.product_key, k.month, w.n_months,
               CASE WHEN w.n_months >= p_avg_min_months THEN
                   (SELECT COALESCE(SUM(COALESCE(s.pieces, 0)), 0) FROM mart.sales_mart s
                    WHERE s.level = 'product' AND s.product_key = k.product_key AND s.source_tag = 'real'
                      AND s.period >= mart.month_add(k.month, -w.n_months) AND s.period < k.month) / w.n_months
               END AS avg_monthly_pieces
        FROM (SELECT DISTINCT product_key, month FROM mart.forecast_run_value) k
        LEFT JOIN first_sale fs ON fs.product_key = k.product_key
        CROSS JOIN LATERAL (
            SELECT CASE WHEN fs.first_month IS NULL THEN 0
                        ELSE LEAST(p_avg_months, GREATEST(0,
                             (substr(k.month, 1, 4)::int * 12 + substr(k.month, 6, 2)::int)
                             - (substr(fs.first_month, 1, 4)::int * 12 + substr(fs.first_month, 6, 2)::int)))
                   END AS n_months
        ) w
    ),
    stock AS (
        -- Part 0.1: missing from a count that was taken = 0 on hand (Unilever files omit zero
        -- rows, backend/stock_status.py), every real count as recorded; a month with no real
        -- count = unknown. A count on record as possibly partial is flagged, not dropped.
        SELECT v.*,
               CASE WHEN NOT opening_counted THEN NULL WHEN opening_listed THEN opening_row_pieces
                    ELSE 0 END AS opening_pieces,
               CASE WHEN NOT closing_counted THEN NULL WHEN closing_listed THEN closing_row_pieces
                    ELSE 0 END AS closing_pieces,
               (opening_counted AND opening_period = ANY(p_partial_counts))
                   OR (closing_counted AND month = ANY(p_partial_counts)) AS count_possibly_partial,
               forecast_pieces - actual_pieces AS miss_pieces,
               CASE WHEN forecast_pieces IS NULL OR actual_pieces IS NULL THEN NULL
                    WHEN forecast_pieces > actual_pieces THEN 'over'
                    WHEN forecast_pieces < actual_pieces THEN 'under'
                    ELSE 'exact' END AS direction
        FROM v
    ),
    runs AS (
        SELECT run_id, product_key, month,
               ROW_NUMBER() OVER (PARTITION BY run_id, product_key ORDER BY month)
               - ROW_NUMBER() OVER (PARTITION BY run_id, product_key, direction ORDER BY month) AS grp,
               direction
        FROM stock WHERE direction IS NOT NULL
    ),
    run_len AS (
        SELECT run_id, product_key, month,
               CASE WHEN direction = 'exact' THEN 0
                    ELSE ROW_NUMBER() OVER (PARTITION BY run_id, product_key, direction, grp ORDER BY month)::int END AS run_length
        FROM runs
    ),
    -- One selling price per product per run: its real pesos / pieces over the run's scored
    -- months (VAT-inclusive, "Total Sales Amt Inc. Tax"), the basis of the 2026-10-03
    -- forecast-error reports. NULL when either sum is not positive.
    price AS (
        SELECT run_id, product_key,
               CASE WHEN SUM(actual_pesos) > 0 AND SUM(actual_pieces) > 0
                    THEN SUM(actual_pesos) / SUM(actual_pieces) END AS price_per_piece
        FROM stock
        WHERE actual_pieces IS NOT NULL AND forecast_pieces IS NOT NULL
        GROUP BY run_id, product_key
    )
    , labelled AS (
        SELECT s.*, y.avg_monthly_pieces,
               CASE WHEN y.avg_monthly_pieces > 0 THEN y.avg_monthly_pieces * 12 / 52 END AS week_pieces
        FROM stock s
        LEFT JOIN yard y ON y.product_key = s.product_key AND y.month = s.month
    )
    SELECT s.run_id, s.kind, s.label, s.cohort, COALESCE(s.principal, 'unilever'), s.product_key,
           s.category_path, s.month,
           s.forecast_pieces, s.actual_pieces, s.ma3_pieces, s.miss_pieces, abs(s.miss_pieces), s.direction,
           rl.run_length, p.price_per_piece,
           s.miss_pieces * p.price_per_piece, abs(s.miss_pieces) * p.price_per_piece,
           GREATEST(s.miss_pieces, 0) * p.price_per_piece, GREATEST(-s.miss_pieces, 0) * p.price_per_piece,
           s.opening_period, s.opening_pieces, s.closing_pieces,
           -- Possibly stock-limited (3226cc4 Part 0.1), whatever the forecast's direction: the
           -- opening or closing count is 0, or below p_low_weeks weeks of average sales.
           -- Unknown when neither count exists, or when both are positive and there is no
           -- yardstick (under p_avg_min_months months of history, or an average of 0).
           CASE WHEN s.opening_pieces IS NULL AND s.closing_pieces IS NULL THEN NULL
                WHEN s.opening_pieces <= 0 OR s.closing_pieces <= 0 THEN true
                WHEN s.week_pieces IS NOT NULL
                     AND ((s.opening_pieces > 0 AND s.opening_pieces < p_low_weeks * s.week_pieces)
                          OR (s.closing_pieces > 0 AND s.closing_pieces < p_low_weeks * s.week_pieces)) THEN true
                WHEN s.week_pieces IS NOT NULL THEN false
                ELSE NULL END,
           s.method, s.bin, s.status,
           s.avg_monthly_pieces,
           NULLIF(concat_ws('; ',
               CASE WHEN s.opening_pieces <= 0 THEN 'opening zero' END,
               CASE WHEN s.closing_pieces <= 0 THEN 'closing zero' END,
               CASE WHEN s.opening_pieces > 0 AND s.opening_pieces < p_low_weeks * s.week_pieces
                    THEN 'opening < ' || (p_low_weeks::float8)::text || ' wk' END,
               CASE WHEN s.closing_pieces > 0 AND s.closing_pieces < p_low_weeks * s.week_pieces
                    THEN 'closing < ' || (p_low_weeks::float8)::text || ' wk' END), ''),
           s.count_possibly_partial
    FROM labelled s
    LEFT JOIN run_len rl ON rl.run_id = s.run_id AND rl.product_key = s.product_key AND rl.month = s.month
    LEFT JOIN price p ON p.run_id = s.run_id AND p.product_key = s.product_key;

    SELECT jsonb_build_object(
        'sales_mart', (SELECT COUNT(*) FROM mart.sales_mart),
        'sales_month', (SELECT COUNT(*) FROM mart.sales_month),
        'flow_month', (SELECT COUNT(*) FROM mart.flow_month),
        'inventory_mart', (SELECT COUNT(*) FROM mart.inventory_mart),
        'inventory_count', (SELECT COUNT(*) FROM mart.inventory_count),
        'idle_stock', (SELECT COUNT(*) FROM mart.idle_stock),
        'accuracy_mart', (SELECT COUNT(*) FROM mart.accuracy_mart),
        'forecast_runs', (SELECT COUNT(*) FROM mart.forecast_run)
    ) INTO v_counts;

    INSERT INTO mart.refresh_log (trigger, duration_ms, row_counts, params)
    VALUES (p_trigger, (EXTRACT(EPOCH FROM clock_timestamp() - t0) * 1000)::int, v_counts,
            jsonb_build_object('idle_months', p_idle_months, 'partial_counts', to_jsonb(p_partial_counts),
                               'low_weeks', p_low_weeks, 'avg_months', p_avg_months,
                               'avg_min_months', p_avg_min_months));
    RETURN v_counts;
END
$$;

-- mart.refresh_error_decomposition gains p_run_labels (0083): the backtest runs it scores are the ones the caller names
-- (analytics/marts.decomposition_params: the three calendar-adjusted runs of the pair set in force). Body otherwise 0077's.
DROP FUNCTION IF EXISTS mart.refresh_error_decomposition(text, numeric, integer, text);
CREATE FUNCTION mart.refresh_error_decomposition(
    p_trigger text DEFAULT 'manual',
    p_service_z numeric DEFAULT 1.28,
    p_protect_days integer DEFAULT 8,
    p_tier_a_basis text DEFAULT 't12m_new',
    p_run_labels text[] DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SET search_path = mart, public AS $$
DECLARE
    v_rows integer;
    v_agg integer;
BEGIN
    -- The full refresh's lock: never interleaves with one (re-entrant inside it).
    PERFORM pg_advisory_xact_lock(hashtext('mart.refresh'));

    DELETE FROM mart.error_decomposition;
    DELETE FROM mart.error_decomposition_row;

    INSERT INTO mart.error_decomposition_row (
        principal, tier, product_key, month, forecast_run_id, forecast_source, forecast_pieces, actual_pieces,
        price_per_piece, safety_stock_pieces, safety_stock_stored_pieces, safety_stock_rebuilt_pieces, ss_method,
        over_pieces, under_pieces, absorbed_pieces, beyond_pieces, exceeds_safety_stock,
        over_pesos, under_pesos, absorbed_pesos, beyond_pesos, safety_stock_level_factor)
    WITH real_sales AS (
        SELECT product_key, period, pieces, pieces_null_rows, pesos
        FROM mart.sales_mart
        WHERE principal = 'unilever' AND level = 'product' AND source_tag = 'real'
    ),
    bounds AS (
        SELECT MIN(period) AS first_period, MAX(period) AS last_period FROM real_sales
    ),
    firsts AS (
        SELECT product_key, MIN(period) AS first_period FROM real_sales GROUP BY product_key
    ),
    -- weekdays per calendar month (pandas bdate_range: Monday to Friday, no holidays)
    bdays AS (
        SELECT to_char(m, 'YYYY-MM') AS period,
               (SELECT COUNT(*) FROM generate_series(m::date, (m + interval '1 month - 1 day')::date, interval '1 day') d
                WHERE extract(isodow FROM d) < 6)::numeric AS bd
        FROM bounds b,
             generate_series(to_date(b.first_period, 'YYYY-MM'), to_date(b.last_period, 'YYYY-MM'), interval '1 month') m
    ),
    -- run_baseline_forecast.build_series: from the product's first row to the latest month; no row =
    -- 0; blank = unknown (NULL); a net-negative month = 0.
    grid AS (
        SELECT f.product_key, to_char(g, 'YYYY-MM') AS period,
               CASE WHEN r.product_key IS NULL THEN 0::numeric
                    WHEN r.pieces_null_rows > 0 THEN NULL
                    ELSE GREATEST(r.pieces, 0) END AS q
        FROM firsts f
        CROSS JOIN bounds b
        CROSS JOIN LATERAL generate_series(to_date(f.first_period, 'YYYY-MM'), to_date(b.last_period, 'YYYY-MM'), interval '1 month') g
        LEFT JOIN real_sales r ON r.product_key = f.product_key AND r.period = to_char(g, 'YYYY-MM')
    ),
    -- history strictly BEFORE each month: count, sum, sum of squares, mean business days (observed months)
    hist AS (
        SELECT g.product_key, g.period, g.q,
               COUNT(g.q) OVER w AS n,
               SUM(g.q) OVER w AS s1,
               SUM(g.q * g.q) OVER w AS s2,
               AVG(CASE WHEN g.q IS NOT NULL THEN b.bd END) OVER w AS bd_avg
        FROM grid g JOIN bdays b ON b.period = g.period
        WINDOW w AS (PARTITION BY g.product_key ORDER BY g.period ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
    ),
    rebuilt AS (
        SELECT product_key, period, q,
               CASE WHEN n >= 2 THEN
                   p_service_z * sqrt(GREATEST((s2 - s1 * s1 / n) / (n - 1), 0)) / sqrt(bd_avg) * sqrt(p_protect_days::numeric)
               END AS ss,
               -- run_lp.level_factor's mean: positive quantity over the observed months of the same history (NULL = no level)
               CASE WHEN n >= 1 AND s1 > 0 THEN s1 / n END AS level_mean
        FROM hist
    ),
    fc_backtest AS (
        SELECT fv.product_key, fv.month, fv.forecast_pieces, r.run_id, 'backtest_as_served'::text AS src, 1 AS pri,
               fv.treatment
        FROM mart.forecast_run r JOIN mart.forecast_run_value fv ON fv.run_id = r.run_id
        WHERE r.kind = 'backtest_recreated' AND r.label ~ '^(COUNTERFACTUAL \(never served[^)]*\) - )?as-served backtest .*calendar-adjusted$'
          -- 0083: only the runs of the merged re-codes in force (analytics/run_labels.decomposition_labels), so an older run's
          -- product-months never mix in after the pairs change. NULL = every matching run, newest first (0064-0077).
          AND (p_run_labels IS NULL OR r.label = ANY(p_run_labels))
    ),
    fc_live AS (
        SELECT DISTINCT ON (fv.product_key, fv.month)
               fv.product_key, fv.month, fv.forecast_pieces, r.run_id, 'stored_run'::text AS src, 2 AS pri,
               COALESCE(fv.treatment, fr.model_params ->> 'treatment') AS treatment
        FROM mart.forecast_run r JOIN mart.forecast_run_value fv ON fv.run_id = r.run_id
        LEFT JOIN forecast_result fr ON fr.product_key = fv.product_key AND to_char(fr.forecast_date, 'YYYY-MM') = fv.month
        WHERE r.kind = 'stored_run'
        ORDER BY fv.product_key, fv.month, r.run_id DESC
    ),
    fc AS (
        SELECT DISTINCT ON (product_key, month) *
        FROM (SELECT * FROM fc_backtest UNION ALL SELECT * FROM fc_live) u
        ORDER BY product_key, month, pri, run_id DESC
    ),
    scored AS (
        SELECT fc.product_key, fc.month, fc.forecast_pieces, fc.run_id, fc.src, ac.tier,
               rb.q AS actual, lv.factor AS level_factor,
               rb.ss * COALESCE(lv.factor, 1) AS ss_rebuilt, lp.ss_i AS ss_stored
        FROM fc
        JOIN rebuilt rb ON rb.product_key = fc.product_key AND rb.period = fc.month AND rb.q IS NOT NULL
        JOIN abc_classification ac ON ac.principal = 'unilever' AND ac.method = p_tier_a_basis
             AND ac.product_key = fc.product_key AND ac.classification_period = mart.month_add(fc.month, -1)
        -- SAFETY_STOCK_FOLLOWS_LEVEL = 'treated': a zero forecast, or a succession / fading treatment
        CROSS JOIN LATERAL (
            SELECT CASE WHEN rb.ss IS NOT NULL AND (fc.forecast_pieces = 0 OR fc.treatment IN ('succession', 'fading'))
                        THEN CASE WHEN rb.level_mean IS NULL THEN 1::numeric
                                  ELSE LEAST(1::numeric, GREATEST(0::numeric, fc.forecast_pieces / rb.level_mean)) END
                   END AS factor
        ) lv
        LEFT JOIN (SELECT l.product_key, l.planning_cycle_date, l.ss_i
                   FROM lp_recommendation l JOIN lp_run lr ON lr.run_key = l.lp_run_key) lp
               ON lp.product_key = fc.product_key AND to_char(lp.planning_cycle_date, 'YYYY-MM') = fc.month
    ),
    px AS (
        SELECT s.product_key, s.tier,
               CASE WHEN COALESCE(SUM(r.pieces), 0) > 0 AND COALESCE(SUM(r.pesos), 0) > 0
                    THEN SUM(r.pesos) / SUM(r.pieces) END AS price
        FROM scored s
        JOIN real_sales r ON r.product_key = s.product_key AND r.period = s.month
        GROUP BY s.product_key, s.tier
    ),
    calc AS (
        SELECT s.*, px.price,
               COALESCE(s.ss_stored, s.ss_rebuilt) AS ss,
               GREATEST(s.forecast_pieces - s.actual, 0) AS over_p,
               GREATEST(s.actual - s.forecast_pieces, 0) AS under_p
        FROM scored s LEFT JOIN px ON px.product_key = s.product_key AND px.tier = s.tier
    )
    SELECT 'unilever', tier, product_key, month, run_id, src, forecast_pieces, actual, price,
           ss, ss_stored, ss_rebuilt,
           CASE WHEN ss_stored IS NOT NULL THEN 'stored_lp' WHEN ss_rebuilt IS NOT NULL THEN 'rebuilt' ELSE 'none' END,
           over_p, under_p,
           CASE WHEN ss IS NOT NULL THEN LEAST(under_p, ss) END,
           CASE WHEN ss IS NOT NULL THEN GREATEST(under_p - ss, 0) END,
           CASE WHEN ss IS NOT NULL THEN under_p > ss END,
           over_p * price, under_p * price,
           CASE WHEN ss IS NOT NULL THEN LEAST(under_p, ss) * price END,
           CASE WHEN ss IS NOT NULL THEN GREATEST(under_p - ss, 0) * price END,
           CASE WHEN ss_stored IS NULL THEN level_factor END
    FROM calc;
    GET DIAGNOSTICS v_rows = ROW_COUNT;

    INSERT INTO mart.error_decomposition
    SELECT principal, tier, period, product_months, product_months_with_ss, ss_stored_rows, ss_rebuilt_rows,
           CASE WHEN ss_stored_rows > 0 AND ss_rebuilt_rows > 0 THEN 'mixed'
                WHEN ss_stored_rows > 0 THEN 'stored_lp'
                WHEN ss_rebuilt_rows > 0 THEN 'rebuilt' ELSE 'none' END,
           exceed_product_months,
           exceed_product_months::numeric / NULLIF(product_months_with_ss, 0),
           actual_pieces, over_pieces + absorbed_pieces + beyond_pieces + under_no_ss_pieces,
           over_pieces, absorbed_pieces, beyond_pieces, under_no_ss_pieces,
           over_pieces / NULLIF(over_pieces + absorbed_pieces + beyond_pieces + under_no_ss_pieces, 0),
           absorbed_pieces / NULLIF(over_pieces + absorbed_pieces + beyond_pieces + under_no_ss_pieces, 0),
           beyond_pieces / NULLIF(over_pieces + absorbed_pieces + beyond_pieces + under_no_ss_pieces, 0),
           over_pieces / NULLIF(actual_pieces, 0), absorbed_pieces / NULLIF(actual_pieces, 0), beyond_pieces / NULLIF(actual_pieces, 0),
           priced_product_months, actual_pesos, over_pesos + absorbed_pesos + beyond_pesos + under_no_ss_pesos,
           over_pesos, absorbed_pesos, beyond_pesos, under_no_ss_pesos,
           over_pesos / NULLIF(over_pesos + absorbed_pesos + beyond_pesos + under_no_ss_pesos, 0),
           absorbed_pesos / NULLIF(over_pesos + absorbed_pesos + beyond_pesos + under_no_ss_pesos, 0),
           beyond_pesos / NULLIF(over_pesos + absorbed_pesos + beyond_pesos + under_no_ss_pesos, 0),
           over_pesos / NULLIF(actual_pesos, 0), absorbed_pesos / NULLIF(actual_pesos, 0), beyond_pesos / NULLIF(actual_pesos, 0),
           now()
    FROM (
        SELECT principal, COALESCE(tier, 'all') AS tier, month AS period,
               COUNT(*)::int AS product_months,
               COUNT(safety_stock_pieces)::int AS product_months_with_ss,
               COUNT(*) FILTER (WHERE ss_method = 'stored_lp')::int AS ss_stored_rows,
               COUNT(*) FILTER (WHERE ss_method = 'rebuilt')::int AS ss_rebuilt_rows,
               COUNT(*) FILTER (WHERE exceeds_safety_stock)::int AS exceed_product_months,
               SUM(actual_pieces) AS actual_pieces,
               SUM(over_pieces) AS over_pieces,
               COALESCE(SUM(absorbed_pieces), 0) AS absorbed_pieces,
               COALESCE(SUM(beyond_pieces), 0) AS beyond_pieces,
               COALESCE(SUM(under_pieces) FILTER (WHERE safety_stock_pieces IS NULL), 0) AS under_no_ss_pieces,
               COUNT(price_per_piece)::int AS priced_product_months,
               COALESCE(SUM(actual_pieces * price_per_piece), 0) AS actual_pesos,
               COALESCE(SUM(over_pesos), 0) AS over_pesos,
               COALESCE(SUM(absorbed_pesos), 0) AS absorbed_pesos,
               COALESCE(SUM(beyond_pesos), 0) AS beyond_pesos,
               COALESCE(SUM(under_pesos) FILTER (WHERE safety_stock_pieces IS NULL), 0) AS under_no_ss_pesos
        FROM mart.error_decomposition_row
        GROUP BY GROUPING SETS ((principal, tier, month), (principal, month))
    ) a;
    GET DIAGNOSTICS v_agg = ROW_COUNT;

    RETURN jsonb_build_object('error_decomposition_row', v_rows, 'error_decomposition', v_agg,
                              'level_factor_rows', (SELECT COUNT(*) FROM mart.error_decomposition_row
                                                    WHERE safety_stock_level_factor IS NOT NULL));
END;
$$;
REVOKE EXECUTE ON FUNCTION mart.refresh_error_decomposition(text, numeric, integer, text, text[]) FROM PUBLIC;
