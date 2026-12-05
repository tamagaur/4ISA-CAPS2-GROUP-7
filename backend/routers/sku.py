"""
backend.routers.sku — GET/POST/PATCH /sku

SKU master data management, backing SKUManagement.jsx. Requires
analytics/db/migrations/0002_add_sku_management_fields.sql to have been
applied (unit_price/lead_time_days/status/notes on Product_Dimension).

current_stock, reorder_point, and tier are read-only derived fields (stock
in pieces at each principal's own latest Inventory_Fact_Real snapshot, the
LP's current cycle, and the latest ABC_Classification period respectively) —
never written here.

Fixed 2026-09-17: the tier subquery had no ABC_Classification.method
filter, so once migration 0017's t3m rows landed in public every product
joined to two tier rows (one per method), duplicating list rows. Filtered
to one method: since migration 0044 each principal's Tier A basis
(analytics.params.abc_method_sql).
"""
from __future__ import annotations

from backend import recode_state

import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from analytics.params import abc_method_sql
from backend import audit
from backend.api_errors import ApiError
from backend.deps import TokenPayload, get_current_user, get_db
from backend.permissions import can_see_lp, require_permission
from backend.lp_cycle import PLAN_STATUS_SQL_BARE, current_cycle
from backend.data_notes import COVER_CAVEATS
from backend.principals import (
    PrincipalQuery,
    abc_period_params,
    abc_period_pred,
    latest_abc_periods,
    tier_a_periods,
    principal_clause,
)
from backend.schemas.sku import SKUCreate, SKUItem, SKUListResponse, SKUUpdate
from backend.stock_units import STOCK_AT_LATEST_SQL
from backend import planning_mart, response_cache
from backend.response_cache import cached

router = APIRouter(prefix="/sku", tags=["sku"])

# The day each principal's latest stock count was taken (2026-10-03). The
# warehouse file is filed under a month (_period) but counted on a day of its
# own: the Unilever stock the pages called "Mar 2026" was counted on 6 Apr
# 2026, Del Monte's "Dec 2025" on 1 Dec 2025. The Technical Adviser asked for
# every stock figure to say when it was counted, so this reads
# MAX(snapshot_date) from the SAME latest-snapshot-per-principal rows
# STOCK_AT_LATEST_SQL takes the stock from — one row per principal, joined
# on principal, so it can't name a different count than the figure beside
# it. Read-only; GET /abc joins it too.
#
# Del Monte is left out (audit FE-5, 2026-10-20): its stored snapshot_date is a 1st-of-month placeholder
# (DEC-12; mart.inventory_count already refuses it as `count date not loaded`), so MAX(snapshot_date) printed
# "counted Dec 1, 2025" beside a figure nobody counted on that day — and, on the demonstration path, beside
# stock that is generated. The page names the month instead.
STOCK_COUNT_DATE_SQL = """
    SELECT inv.principal, MAX(inv.snapshot_date) AS count_date
    FROM inventory_fact_real inv
    JOIN (
        SELECT principal, MAX(_period) AS latest_period
        FROM inventory_fact_real
        GROUP BY principal
    ) latest_inv ON latest_inv.principal = inv.principal AND inv._period = latest_inv.latest_period
    WHERE inv.principal <> 'delmonte'
    GROUP BY inv.principal
"""


# The MONTH of each principal's latest stock count (2026-10-21, audit NEW-FE-1): the same
# latest-_period-per-principal rule STOCK_AT_LATEST_SQL takes the stock from, so it names the count
# beside the figure. Every principal, Del Monte included: its count DAY is withheld above (a 1st-of-
# month placeholder), but the month is real, and without it the page put Unilever's "counted Apr 6,
# 2026" over Del Monte rows too, the only date it had.
STOCK_COUNT_PERIOD_SQL = """
    SELECT principal, MAX(_period) AS count_period
    FROM inventory_fact_real
    GROUP BY principal
"""


def stock_count_periods(rows) -> dict:
    """{principal: 'YYYY-MM' of its latest stock count} for the principals in the list."""
    return {r["principal"]: r.get("stock_count_period") for r in rows if r.get("stock_count_period") is not None}


def stock_count_dates(rows) -> dict:
    """{principal: count date} from rows carrying stock_count_date — one
    entry per principal present, so an 'all' list states both counts."""
    return {r["principal"]: r.get("stock_count_date") for r in rows if r.get("stock_count_date") is not None}

# Product_Dimension's own CHECK (migration 0030): a Unilever sku_code is
# exactly 8 digits. Checked here too so a bad code gets a 400 that says why,
# not a 500 from the constraint.
UNILEVER_SKU_CODE = re.compile(r"[0-9]{8}")

# Fields the request models carry but this route does not write. They used to be
# accepted and dropped, so a 200 meant nothing (QA 2026-10-24, finding 1). They
# are refused instead, with the reason, rather than persisted:
#   unit_price      not read by any model; the cost the plan uses is unit_cost
#                   (migration 0045), loaded from SSM's cost file, not typed here.
#   lead_time_days  feeds the expected-receipt dates (backend/expected_receipts.py);
#                   0045 loaded 3 days for every product from the 2026-09-28 SSM
#                   meeting, marked pending_confirmation. A hand edit would move
#                   receipt dates with no source and no revalidation.
#   status          nothing in forecasting or the LP reads it; the only writer is the
#                   gated scripts/clean_dead_skus.py, because disabling a product is a
#                   decision (nobody has approved one). A DISABLED label that changes
#                   no plan would mislead.
# notes is plain text nothing reads, so it IS persisted.
READ_ONLY_SKU_FIELDS = {
    "unit_price": "the plan's cost is unit_cost, loaded from SSM's cost file",
    "lead_time_days": "it sets expected-receipt dates and is loaded from SSM's lead times, pending their confirmation",
    "status": "disabling a product is a gated decision (scripts/clean_dead_skus.py), not a page edit",
}


def reject_read_only_fields(values: dict) -> None:
    """422 naming every read-only field the request set to a value."""
    refused = [k for k in READ_ONLY_SKU_FIELDS if values.get(k) is not None]
    if refused:
        why = "; ".join(f"{k}: {READ_ONLY_SKU_FIELDS[k]}" for k in refused)
        raise HTTPException(
            status_code=422,
            detail=f"Can't be set here ({', '.join(refused)}). {why}. Only product_name, pack_size, brand, notes and, on an "
                   "edit, category are saved.",
        )

# Category (2026-12-05). Only a category some Unilever product already has, or "Not yet categorised" (stored
# 'UNCLASSIFIED'): no free text, no new categories. A hand edit is not from a stock-on-hand file, so it stops saying so
# (category_path_source NULL). A later stock-on-hand slice load that lists the product still replaces it
# (scripts/run_canonical_load.run_category_brand_backfill); protecting a hand edit would need a migration.
UNCATEGORISED = "UNCLASSIFIED"
CATEGORY_LIST_SQL = """
    SELECT DISTINCT category_path FROM product_dimension
    WHERE principal = 'unilever' AND grain = 'sku' AND category_path IS NOT NULL
"""


def category_change(db: Session, before, new: str) -> tuple[dict, str] | None:
    """(columns to write, audit text) for a category edit, or None when nothing changes. 400 when it is not allowed."""
    if before["principal"] != "unilever":
        raise HTTPException(status_code=400, detail="A category can only be set on Unilever products; Del Monte's come from its sales data.")
    allowed = {r["category_path"] for r in db.execute(text(CATEGORY_LIST_SQL)).mappings().all()} | {UNCATEGORISED}
    if new not in allowed:
        raise HTTPException(status_code=400, detail="Choose one of the existing categories, or Not yet categorised.")
    old = before["category_path"] or UNCATEGORISED
    if new == old:
        return None
    name = lambda c: "Not yet categorised" if c == UNCATEGORISED else c  # noqa: E731
    source = "unclassified" if new == UNCATEGORISED else None
    return {"category_path": new, "category_path_source": source}, f"category: {name(old)} → {name(new)}"


# Stock is in PIECES (backend/stock_units.py), the unit reorder_point is in;
# stock_cases rides along because it is what the warehouse counts.
# reorder_point comes from the LP's current cycle only (backend/lp_cycle.py):
# the newest pending row from ANY cycle showed 179 superseded rows from runs
# as old as 2023-05 (2026-09-29).
_SELECT_ONE = f"""
    SELECT
        pd.product_key,
        COALESCE(pd.sku_code, pd.category_path) AS sku_id,
        pd.product_name,
        pd.principal,
        pd.category_path,
        pd.grain,
        pd.pack_size,
        pd.brand,
        pd.unit_price AS unit_price,
        pd.unit_cost AS unit_cost,
        pd.lead_time_days AS lead_time_days,
        pd.status AS status,
        pd.notes AS notes,
        inv.stock_pieces AS current_stock,
        inv.stock_cases AS current_stock_cases,
        rop.rop_i AS reorder_point,
        abc.tier AS tier,
        abc.classification_period AS tier_period,
        stock_count.count_date AS stock_count_date,
        stock_period.count_period AS stock_count_period
    FROM product_dimension pd
    LEFT JOIN ({STOCK_AT_LATEST_SQL}) inv ON inv.product_key = pd.product_key
    LEFT JOIN ({STOCK_COUNT_DATE_SQL}) stock_count ON stock_count.principal = pd.principal
    LEFT JOIN ({STOCK_COUNT_PERIOD_SQL}) stock_period ON stock_period.principal = pd.principal
    LEFT JOIN (
        SELECT product_key, rop_i
        FROM lp_recommendation
        WHERE {PLAN_STATUS_SQL_BARE} AND planning_cycle_date = :current_cycle
    ) rop ON rop.product_key = pd.product_key
    LEFT JOIN (
        SELECT DISTINCT ON (product_key)
               product_key, tier, classification_period
        FROM abc_classification
        WHERE {abc_method_sql()}
          AND (CAST(:abc_p_unilever AS TEXT) IS NULL AND CAST(:abc_p_delmonte AS TEXT) IS NULL
               OR {abc_period_pred("<=")})
        ORDER BY product_key, classification_period DESC
    ) abc ON abc.product_key = pd.product_key
"""
# The method pin is load-bearing in BOTH places above (migration 0017):
# several bases are live side by side, so without it this subquery
# returns one tier row per basis per product_key and the LEFT JOIN fans out —
# silently DUPLICATING every row in the SKU list. Pinned in the inner
# MAX() too, so the period resolved is one the basis actually has
# (analytics.params.abc_method_sql, migration 0044).
#
# LAST-KNOWN tier, not latest-period-only (2026-09-21). This used to
# require classification_period = the single resolved anchor, so a SKU that
# simply had no sales in that one month reported no category at all.
# Measured against live data: 710 of Unilever's 2,098 SKUs (33.8%) matched
# the 2026-02 anchor, while 1,531 (73.0%) carry a real classification in
# SOME period — the other 821 were shown as uncategorised despite having
# been ranked. DISTINCT ON ... ORDER BY classification_period DESC takes
# each product's most recent run instead, and still yields exactly one row
# per product_key, so the fan-out fix above is preserved. (The rop join needs
# no DISTINCT ON: (product_key, planning_cycle_date) is LP_Recommendation's
# upsert key, so one cycle holds at most one row per product.)
#
# classification_period comes back with it so callers can show HOW OLD a
# tier is: a last-known tier is only honest if its date travels with it.
# The anchor stays as an upper bound (NULL-safe — Del Monte has no
# abc_classification rows at all, so its anchor resolves to NULL) rather
# than being dropped, so this can never report a classification from a
# period later than the one the caller resolved.


def _to_item(r) -> SKUItem:
    return SKUItem(
        product_key=r["product_key"],
        sku_id=r["sku_id"] or "",
        product_name=r["product_name"],
        principal=r["principal"],
        category_path=r.get("category_path"),
        grain=r.get("grain"),
        pack_size=r.get("pack_size"),
        brand=r.get("brand"),
        unit_price=float(r["unit_price"]) if r.get("unit_price") is not None else None,
        unit_cost=float(r["unit_cost"]) if r.get("unit_cost") is not None else None,
        lead_time_days=r.get("lead_time_days"),
        status=r.get("status") or "ACTIVE",
        notes=r.get("notes"),
        current_stock=float(r["current_stock"]) if r.get("current_stock") is not None else None,
        current_stock_cases=(
            float(r["current_stock_cases"]) if r.get("current_stock_cases") is not None else None
        ),
        reorder_point=float(r["reorder_point"]) if r.get("reorder_point") is not None else None,
        tier=r.get("tier"),
        tier_period=r.get("tier_period"),
        stock_count_date=r.get("stock_count_date"),
        stock_count_period=r.get("stock_count_period"),
    )


def _one_row_params(db: Session, product_key: int) -> dict:
    """Bind params for a single-row _SELECT_ONE read by product_key.

    Scope is left unfiltered (None = all), which is exactly today's
    behaviour: the row is already pinned by product_key, so resolving its
    true principal would cost an extra lookup and change nothing. Not an
    oversight - the list endpoint is where scope matters.
    """
    return {
        "key": product_key,
        "current_cycle": current_cycle(db),
        **abc_period_params(latest_abc_periods(db, None)),
    }


@router.get("", response_model=SKUListResponse)
@cached("GET /sku")
def get_skus(
    status: str | None = Query(None, description="Filter to 'ACTIVE' or 'DISABLED'. Omit for both."),
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(
        require_permission("sku.view", "abc.view", "lp.view", "forecast.view")
    ),
) -> SKUListResponse:
    # Any one of the four pages that read it (was sign-in only, from Yuan's
    # permissions proposal): the ABC, Reorder and SKU Forecast pages read
    # product and brand names from here too, so each of their permissions
    # opens it, but someone with none of them no longer gets the whole
    # catalog with its stock and classes (2026-10-02). Its one LP figure,
    # reorder_point, still follows lp.view (below).
    # Both principals again (2026-09-17) — see backend/principals.py.
    # Unlike the ABC/forecast endpoints, Del Monte DOES have real rows
    # here (15,127 sku-grain + 182 category-grain product_dimension rows),
    # so ?principal=delmonte returns genuine data rather than an empty
    # list. Note the two principals differ in grain (DEC-03), so an
    # unfiltered 'all' list legitimately mixes SKU- and category-grain
    # rows — that's the real shape of the product master, not a defect.
    scope_sql, scope_params = principal_clause(principal, "pd.principal")
    query = _SELECT_ONE + " WHERE 1=1" + scope_sql
    # Anchors resolve under the SAME scope as the rows. Measured 2026-09-20:
    # unscoped they resolved to 2026-03 (Unilever's max), so every Del Monte
    # SKU reported current_stock NULL despite Del Monte inventory existing at
    # 2025-12. Stock now resolves per principal inside the query
    # (STOCK_AT_LATEST_SQL), which is what keeps it right under 'all' too.
    cycle = current_cycle(db, principal)
    params: dict = {
        "current_cycle": cycle,
        **abc_period_params(latest_abc_periods(db, principal)),
        **scope_params,
    }
    if status:
        query += " AND pd.status = :status"
        params["status"] = status
    query += " ORDER BY pd.product_name"

    rows = db.execute(text(query), params).mappings().all()
    # A merged re-code's OLD code is not listed (Yuan's R1, 2026-12-02): its sales and stock counts are counted under the new
    # code, which is listed and says "merged from <old code>". Only pairs the database has merged (backend/recode_state): the
    # file's pairs before the database's merge are still two products with their own histories.
    merged_old = {old for old, _new in recode_state.code_pairs_in_force(db)}
    rows = [r for r in rows if not (r["principal"] == "unilever" and str(r["sku_id"]) in merged_old)]
    items = [_to_item(r) for r in rows]
    lp_visible = can_see_lp(db, current_user)
    if not lp_visible:
        for item in items:
            item.reorder_point = None
    return SKUListResponse(
        items=items,
        count=len(items),
        stock_count_dates=stock_count_dates(rows),
        stock_count_periods=stock_count_periods(rows),
        location_caveat=" · ".join(COVER_CAVEATS[p] for p in sorted({r["principal"] for r in rows}) if p in COVER_CAVEATS) or None,
        # The cycle the target stock comes from ("Mar 2026 plan"); an LP
        # fact, so it follows lp.view like reorder_point.
        planning_cycle_date=cycle if lp_visible else None,
        # Anchor None = the latest run, per principal.
        tier_a_periods=tier_a_periods(latest_abc_periods(db, principal)),
    )


@router.post("", response_model=SKUItem, status_code=201)
def create_sku(
    payload: SKUCreate,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("sku.edit")),
) -> SKUItem:
    # Unilever-only (2026-09): hard-reject anything else rather than
    # silently coercing — a client believing a non-Unilever SKU was
    # created when it wasn't is worse than a clear 400. See
    # backend/routers/dashboard.py's module docstring for the full
    # reasoning.
    if payload.principal != "unilever":
        raise HTTPException(status_code=400, detail="principal must be 'unilever'")
    reject_read_only_fields(payload.model_dump(exclude_unset=True))
    if not UNILEVER_SKU_CODE.fullmatch(payload.sku_code):
        raise HTTPException(status_code=400, detail="SKU code must be exactly 8 digits (e.g. 20071069)")

    existing = db.execute(
        text("SELECT 1 FROM product_dimension WHERE principal = 'unilever' AND sku_code = :sku_code"),
        {"sku_code": payload.sku_code},
    ).first()
    if existing is not None:
        raise HTTPException(status_code=409, detail=f"SKU {payload.sku_code} already exists for unilever")

    row = db.execute(
        text("""
            INSERT INTO product_dimension
                (principal, grain, sku_code, product_name, pack_size, brand, notes)
            VALUES
                ('unilever', 'sku', :sku_code, :product_name, :pack_size, :brand, :notes)
            RETURNING product_key
        """),
        {
            "sku_code": payload.sku_code,
            "product_name": payload.product_name,
            "pack_size": payload.pack_size,
            "brand": payload.brand,
            "notes": payload.notes,
        },
    ).mappings().first()
    audit.record(db, "Add SKU", f"Added SKU {payload.sku_code} ({payload.product_name})", actor=current_user)
    db.commit()
    response_cache.invalidate()

    result = db.execute(
        text(_SELECT_ONE + " WHERE pd.product_key = :key"),
        {
            "key": row["product_key"],
            "current_cycle": current_cycle(db, "unilever"),
            **abc_period_params(latest_abc_periods(db, "unilever")),
        },
    ).mappings().first()
    return _to_item(result)


PACK_SIZE_ADMIN_ONLY = ("Only an admin can change a pack size: stock in pieces is cases × the pack size on file, so a "
                        "change rewrites every past count in pieces too.")


@router.patch("/{product_key}", response_model=SKUItem)
def update_sku(
    product_key: int,
    payload: SKUUpdate,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("sku.edit")),
) -> SKUItem:
    if payload.status is not None and payload.status not in ("ACTIVE", "DISABLED"):
        raise HTTPException(status_code=400, detail="status must be 'ACTIVE' or 'DISABLED'")
    reject_read_only_fields(payload.model_dump(exclude_unset=True))

    _UPDATABLE_COLUMNS = {"product_name", "pack_size", "brand", "notes"}
    fields = {
        k: v for k, v in payload.model_dump(exclude_unset=True).items()
        if k in _UPDATABLE_COLUMNS and v is not None
    }
    if not fields and payload.category is None:
        # Nothing to update in DB — just return current state
        row = db.execute(
            text(_SELECT_ONE + " WHERE pd.product_key = :key"), _one_row_params(db, product_key)
        ).mappings().first()
        if row is None:
            raise HTTPException(status_code=404, detail="SKU not found")
        return _to_item(row)

    before = db.execute(
        text("SELECT product_name, pack_size, brand, notes, grain, principal, category_path FROM product_dimension "
             "WHERE product_key = :key"),
        {"key": product_key},
    ).mappings().first()
    if before is None:
        raise HTTPException(status_code=404, detail="SKU not found")
    # Audit BE-12 (2026-12-05): stock in pieces is cases x the pack size on file (backend/stock_units.py), so changing a
    # pack size rewrites every past count in pieces. sku.edit can be granted to a staff account; this one field takes an admin.
    # The edit form never sends it (SKUManagement.jsx handleSaveSKU), so this guards the API itself.
    if ("pack_size" in fields and str(fields["pack_size"]) != str(before["pack_size"])
            and current_user.role != "admin"):
        db.rollback()
        raise ApiError(403, PACK_SIZE_ADMIN_ONLY, code="admin_required")
    if before["grain"] != "sku":
        # POST is Unilever-only; a Del Monte category row (DEC-03) comes from the sales data, not from a hand edit.
        db.rollback()
        raise HTTPException(status_code=400, detail="Only SKU rows can be edited here; Del Monte categories come from the sales data.")
    # Only what actually changed goes in the audit entry; the edit form sends
    # every field whether or not it was touched.
    changes = [f"{key}: {before[key]} → {value}" for key, value in fields.items() if before[key] != value]
    if payload.category is not None:
        moved = category_change(db, before, payload.category)
        if moved:
            fields.update(moved[0])
            changes.append(moved[1])
    changes = ", ".join(changes)
    if not fields:
        row = db.execute(text(_SELECT_ONE + " WHERE pd.product_key = :key"), _one_row_params(db, product_key)).mappings().first()
        return _to_item(row)
    set_clause = ", ".join(f"{key} = :{key}" for key in fields)
    fields["key"] = product_key
    updated = db.execute(
        text(
            f"UPDATE product_dimension SET {set_clause} WHERE product_key = :key "
            "RETURNING COALESCE(sku_code, category_path) AS sku_id"
        ),
        fields,
    ).mappings().first()
    if updated is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="SKU not found")
    if changes:
        audit.record(db, "Edit SKU", f"SKU {updated['sku_id']}: {changes}", actor=current_user)
        # The Reorder page reads the product's name and pack size (and the stock in pieces
        # worked out from it) from the planning mart, migration 0046.
        planning_mart.refresh(db, "Edit SKU")
    db.commit()
    response_cache.invalidate()

    row = db.execute(
        text(_SELECT_ONE + " WHERE pd.product_key = :key"), _one_row_params(db, product_key)
    ).mappings().first()
    return _to_item(row)
