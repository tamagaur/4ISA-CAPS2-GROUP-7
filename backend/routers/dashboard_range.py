"""
backend.routers.dashboard_range — the detail behind GET /dashboard's range cards, read from
the `mart` schema (migration 0041, backend/marts.py).

    GET /dashboard/pareto         every product ranked on the range: rank, class, revenue,
                                  share, cumulative share; the product list per class
    GET /dashboard/yoy            per product, the range's real sales against the same months
                                  a year earlier
    GET /dashboard/accuracy       forecast vs actual per product or category, with the signed
                                  miss in pieces and pesos; two labelled headline figures,
                                  company_total and typical_product_weighted
    GET /dashboard/error-decomposition[/product/{sku}|/aggregate|/concentration]  the forecast miss split into
                                  over, absorbed by safety stock and beyond it
    GET /dashboard/class-changes  products that entered or left Class A between two ranges,
                                  with their revenue change
    GET /dashboard/idle-stock     products in the count at the range's end with no sale in the
                                  6 sales months up to it
    GET /dashboard/stock-detail   every product in the count at the range's end: stock value,
                                  weekly sales, weeks of cover, pesos above SSM's 3-week rule
    GET /dashboard/count-quality the headline month's Unilever count against the one before it, and implied receipts
    GET /dashboard/stock-bridge  month-selectable Unilever stock waterfalls and top SKU changes
    GET /dashboard/product-sales  product x month sales, real and filled, each labelled (Del
                                  Monte's product split, DEC-31, is served here: hole H4)
    GET /dashboard/forecast-runs  the forecast history the accuracy figures come from

Every endpoint takes the same range as GET /dashboard: `period` (the picker's end month) and
`start_period` (its start); without a start, the 12 months ending at `period`; without
`period`, ending at the scope's latest month of real sales. Real rows only, except where a
row says data_kind / estimated. Nothing here except the four /error-decomposition routes is derived from
LP_Recommendation. Those read the stored safety stock (ss_i), so they need lp.view as well as dashboard.view.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from analytics.classification.abc import TIER_A_CUTOFF, TIER_B_CUTOFF, pareto_check
from analytics.params import DEAD_SKU_MONTHS, REVIEW_OVER_RUN_MONTHS
from backend import batch, marts
from backend.count_quality import stock_count_quality
from backend.stock_bridge import find_product as find_bridge_product
from backend.stock_bridge import stock_bridge as build_stock_bridge
from backend.data_mode import PREVIEW, get_data_mode, preview_block
from backend.periods import PERIOD_PATTERN
from backend.deps import TokenPayload, get_db
from backend.permissions import require_permission
from backend.principals import PrincipalQuery, normalize_principal
from backend import recode_candidates, recode_state, three_week_rule
from backend.data_notes import unusual_stock_snapshots
from backend.response_cache import cached
from backend.routers.dashboard import (
    _entry_test, _forecast_counts_query, _last_12_periods, _latest_sales_period, _month_range, _resolve_sales_anchor,
)
from backend.series_gaps import gap_note

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

# A year-over-year prior window that lies wholly before the principal's first real month (frontend/src/components/ClassProductsModal.jsx labels it).
BEFORE_DATA_BEGAN = "before_data_began"

PERIOD = PERIOD_PATTERN
PeriodQuery = Query(None, pattern=PERIOD, description="'YYYY-MM': the range's end month.")
StartQuery = Query(None, pattern=PERIOD, description="'YYYY-MM': the range's first month.")


@router.get("/count-quality", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/count-quality")
def get_stock_count_quality(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
) -> dict:
    """The read-only count check behind the Dashboard's Stock on hand card: the headline month's count (D1, the card's
    own) against the count before it, and the estimated receipts over the picked range (2026-12-04: it followed no
    range before and always compared Jan with Feb 2026)."""
    scope = normalize_principal(principal) or "all"
    if scope != "unilever":
        return stock_count_quality(db, scope)
    start, end = resolve_range(db, period, start_period, scope)
    return stock_count_quality(db, scope, headline_month(db, scope, end), start)


@router.get("/stock-bridge", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/stock-bridge")
def get_stock_bridge(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    mode: str = Depends(get_data_mode),
    db: Session = Depends(get_db),
    sku: str | None = Query(None, max_length=40, description="One Unilever product: the bridge is that product's alone. "
                                                            "Omit for the whole stock."),
) -> dict:
    """Monthly Unilever stock bridges, with receipts inferred when no SKU receipt source exists.
    One month: send the same 'YYYY-MM' as period and start_period."""
    scope = normalize_principal(principal) or "all"
    if scope != "unilever":
        return {"available": False, "reason": "The stock bridge is available for Unilever only."}
    start, end = resolve_range(db, period, start_period, scope)
    if sku is None:
        return build_stock_bridge(db, start, end, mode)
    product = find_bridge_product(db, sku)
    if product is None:
        raise HTTPException(status_code=404, detail=f"No Unilever product found for '{sku}'")
    return build_stock_bridge(db, start, end, mode, product=product)


def resolve_range(db: Session, period: str | None, start_period: str | None, scope: str) -> tuple[str, str]:
    """(start, end) exactly as GET /dashboard resolves its window."""
    if start_period is not None and period is not None and start_period > period:
        # YYYY-MM compares in calendar order. An inverted pair used to be answered with a different window (QA 2026-10-24, 9).
        raise HTTPException(status_code=422, detail=f"start_period ({start_period}) is after period ({period}).")
    periods = (
        _month_range(start_period, _resolve_sales_anchor(db, period, scope))
        if start_period is not None
        else _last_12_periods(db, period, scope)
    )
    return periods[0], periods[-1]


def _principals(scope: str) -> list[str]:
    return ["unilever", "delmonte"] if scope == "all" else [scope]


def headline_month(db: Session, scope: str, end: str) -> str:
    """The month every headline reads (Yuan, D1, 2026-12-02): the range's last month, capped at the scope's latest
    month with sales (GET /dashboard's own `current_period`)."""
    latest = _latest_sales_period(db, scope)
    return min(end, latest) if latest else end


@router.get("/pareto")
@cached("GET /dashboard/pareto")
def get_range_pareto(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    mode: str = Depends(get_data_mode),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """Each principal ranked against its own revenue: Unilever by SKU, Del Monte by product
    category (DEC-03), with the ABC run's rules applied to the range: a month where returns
    exceeded sales counts as 0, so ranked_revenue can sit above net_sales."""
    scope = normalize_principal(principal) or "all"
    start, end = resolve_range(db, period, start_period, scope)
    out = []
    for who in _principals(scope):
        rows = marts.pareto(db, start, end, who, mode)
        total = sum(r["revenue"] for r in rows)
        classes = []
        for tier in ("A", "B", "C"):
            members = [r for r in rows if r["class"] == tier]
            revenue = sum(r["revenue"] for r in members)
            classes.append({
                "tier": tier, "count": len(members), "revenue": round(revenue, 2),
                "share": round(revenue / total, 6) if total > 0 else None,
                "products": [{k: r[k] for k in ("rank", "product_key", "sku_id", "product_name", "category_path",
                                                 "revenue", "pieces", "share", "cumulative_share",
                                                 "months_with_sales")} for r in members],
            })
        out.append({
            "principal": who,
            "grain": "category" if who == "delmonte" else "sku",
            "ranked_count": len(rows),
            "ranked_revenue": round(total, 2),
            "net_sales": marts.net_sales_total(db, start, end, who, mode),
            "pesos_basis": marts.PESOS_BASIS_LABEL["ex_vat" if who == "delmonte" else "vat_inclusive"],
            "pareto_check": pareto_check([r["share"] for r in rows], [r["cumulative_share"] for r in rows]),
            "classes": classes,
            "blocked_reason": None if rows else marts.pareto_blocked_reason(db, start, end, who, mode),
        })
    # The label names the months that hold sales (UI sweep F2, 2026-12-03: cal. 2026 read "Jan 2026 - Dec 2026" while the same
    # range on /class-changes and /yoy ends at Mar 2026). The ranking is unchanged: no month after the last with sales adds a row.
    shown_end = headline_month(db, scope, end)
    shown_end = shown_end if start <= shown_end <= end else end
    payload = {"start_period": start, "end_period": shown_end, "requested_end_period": end, "label": marts.range_label(start, shown_end),
               "cutoffs": {"A": TIER_A_CUTOFF, "B": TIER_B_CUTOFF}, "principals": out}
    if mode == PREVIEW:
        payload["data_mode"] = preview_block(db)
    return payload


@router.get("/yoy")
@cached("GET /dashboard/yoy")
def get_range_yoy(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """Per product (Del Monte: category), real sales over the range against the same months
    a year earlier. A side with no real month is null, never 0; months / prior_months say
    how many months each side has."""
    scope = normalize_principal(principal) or "all"
    start, asked_end = resolve_range(db, period, start_period, scope)
    # Equal periods (Yuan, 2026-12-02; the same rule as /class-changes): a range that runs past the scope's last month
    # of sales ends at that month, and the earlier side is the same months a year before, so two months are never set
    # against twelve.
    end = headline_month(db, scope, asked_end)
    end = end if end >= start else asked_end
    prior_start, prior_end = marts.month_add(start, -12), marts.month_add(end, -12)
    out = []
    firsts = {r["principal"]: r["first"] for r in batch.rows(db, marts.REAL_COVERAGE_SQL) if r["first"]}
    for who in _principals(scope):
        rows = marts.product_yoy(db, start, end, who)
        if who in firsts and prior_end < firsts[who]:
            # The whole earlier window predates SSM's records: a null prior is "no earlier data", not "new" (the page read
            # `outside_product_lifespan` as "new" for every product on the quick range '2023'; scenario audit 2026-11-18).
            rows = [{**r, "prior_pesos_reason": BEFORE_DATA_BEGAN} if r.get("prior_pesos") is None else r for r in rows]
        cur = [r["pesos"] for r in rows if r["pesos"] is not None]
        prev = [r["prior_pesos"] for r in rows if r["prior_pesos"] is not None]
        out.append({
            "principal": who,
            "grain": "category" if who == "delmonte" else "sku",
            "pesos": round(sum(cur), 2) if cur else None,
            "prior_pesos": round(sum(prev), 2) if prev else None,
            "pesos_basis": marts.PESOS_BASIS_LABEL["ex_vat" if who == "delmonte" else "vat_inclusive"],
            "rows": rows,
        })
    payload = {"start_period": start, "end_period": end, "requested_end_period": asked_end,
               "label": marts.range_label(start, end), "prior_start_period": prior_start, "prior_end_period": prior_end,
               "prior_label": marts.range_label(prior_start, prior_end), "principals": out}
    note = gap_note(v for block in out for r in block["rows"] for k, v in r.items() if k.endswith("_reason"))
    if note:
        payload["gap_note"] = note
    return payload


def _price_per_piece(pesos: float | None, pieces: float | None) -> float | None:
    """Pesos over pieces, only when both are positive: a side with no sale, or with returns at or above sales (net
    pieces or pesos at or below 0), has no meaningful price (2026-12-02: the -103.6% price change was a returns-only
    side). Never a price made up from a 0 or a negative."""
    return round(pesos / pieces, 4) if pesos is not None and pieces is not None and pesos > 0 and pieces > 0 else None


def _price_reason(pesos: float | None, pieces: float | None) -> str | None:
    """Why a side has no price per piece, in the card's words; None when it has one."""
    if pesos is None or pieces is None:
        return "no sales recorded"
    if pieces <= 0 or pesos <= 0:
        return "returns at or above sales (net pieces or pesos at or below 0)"
    return None


def _recode_flag(sku_code: str | None, in_force=None) -> dict | None:
    """A possible code change (backend/recode_candidates, Yuan's D5): an unconfirmed candidate pair this product is in. A MERGED
    pair (Yuan's R1, analytics/recode_pairs.py) is not a possible change: its old code's history is counted under the new code, so
    the row is a real entry or exit; it carries merged=True and "merged from <old code>" (the old code itself has no history left
    under its own code, so it does not appear). in_force: the pairs the database has merged (backend/recode_state)."""
    merged = recode_candidates.merged_pair(sku_code, in_force)
    later = recode_candidates.as_old_code(sku_code, in_force) if merged and merged["role"] == "new" else None
    if later:
        # The new code of a merged pair that may itself have been re-coded since (top-seller review, 2026-12-03: VITAKERATIN 288X24ML
        # -> 288X22ML): the unconfirmed later change is what explains the row, so it is flagged; the merge is kept in merged_from.
        return {**later, "role": "old", "text": (f"replaced by a new size, {later['new_code']}" if later["kind"] == "new_size"
                                                 else f"possible code change to {later['new_code']}"), "merged_from": merged["old_code"]}
    if merged:
        text = (f"merged from {merged['old_code']}" if merged["role"] == "new" else f"merged into {merged['new_code']}")
        return {**merged, "merged": True, "text": text}
    old = recode_candidates.as_old_code(sku_code, in_force)
    if old:
        return {**old, "role": "old", "text": (f"replaced by a new size, {old['new_code']}" if old["kind"] == "new_size"
                                               else f"possible code change to {old['new_code']}")}
    new = recode_candidates.as_new_code(sku_code, in_force)
    if new:
        return {**new, "role": "new", "text": (f"a new size of {new['old_code']}" if new["kind"] == "new_size"
                                               else f"possible code change from {new['old_code']}")}
    return None


NOT_COLLECTED_TEXT = "no data: sales were not collected for every month of this period"
NO_SALE_TEXT = "no sales recorded (0 pieces: the data for these months was collected)"


def _window_collected(db: Session, principal: str, start: str, end: str) -> bool:
    """Whether the principal has real sales rows in EVERY month of start..end (Yuan's D7, 2026-12-02): only then is a
    product's missing sales row a sale of 0 pieces. A month nobody reported (a collection gap, e.g. Del Monte's) leaves
    the side unknown. Read only, through marts.PRINCIPAL_MONTHS_SQL."""
    row = batch.first(db, marts.PRINCIPAL_MONTHS_SQL, {"principal": principal, "start": start, "end": end})
    return bool(row) and int(row["months"] or 0) >= len(_month_range(start, end))


def _with_pieces(block: dict, yoy_rows: list[dict], collected=None) -> None:
    """Each changed product's pieces beside its pesos (2026-11-30, adviser B1/B2: "price or quantity?"), from
    marts.product_yoy over the same two windows (read only; marts is in the month-load closure). Adds pieces,
    compare_pieces, change_pieces, price_per_piece, compare_price_per_piece and change_price_pct. Pesos for the price
    come from the same product_yoy row, so price and pieces share one source.
    A side with NO sales row (Yuan's D7, 2026-12-02): 0 pieces when that side's months were all collected
    (`collected(side)` -> bool, asked only when needed), with pieces_note NO_SALE_TEXT; otherwise None with
    NOT_COLLECTED_TEXT, shown as "no data", never 0. A side with rows whose pieces are blank stays None (a blank
    capture, not a sale of 0). A 0-piece side still has no price."""
    by_key = {int(r["product_key"]): r for r in yoy_rows}
    known: dict[str, bool] = {}

    def side_collected(side: str) -> bool:
        if side not in known:
            known[side] = bool(collected(side)) if collected else False
        return known[side]

    def side(r: dict, pieces_key: str, months_key: str, which: str) -> tuple[float | None, str | None]:
        pieces = r.get(pieces_key)
        if not r or pieces is not None or int(r.get(months_key) or 0) > 0:
            return pieces, None
        return (0.0, NO_SALE_TEXT) if side_collected(which) else (None, NOT_COLLECTED_TEXT)

    for item in [*block.get("entered", []), *block.get("left", [])]:
        r = by_key.get(int(item["product_key"])) or {}
        now, now_note = side(r, "pieces", "months", "now")
        before, before_note = side(r, "prior_pieces", "prior_months", "compare")
        price, compare_price = _price_per_piece(r.get("pesos"), now), _price_per_piece(r.get("prior_pesos"), before)
        price_why = "no data (not collected)" if now_note == NOT_COLLECTED_TEXT else _price_reason(r.get("pesos"), now)
        compare_why = ("no data (not collected)" if before_note == NOT_COLLECTED_TEXT
                       else _price_reason(r.get("prior_pesos"), before))
        item.update({
            "pieces": now, "compare_pieces": before,
            "pieces_note": now_note, "compare_pieces_note": before_note,
            "change_pieces": round(now - before, 2) if now is not None and before is not None else None,
            "price_per_piece": price, "compare_price_per_piece": compare_price,
            "change_price_pct": round((price - compare_price) / compare_price * 100, 1) if price and compare_price else None,
            "change_price_reason": None if price and compare_price else (
                f"n/a: {'this period' if price_why else 'a year earlier'}: {price_why or compare_why}"),
        })
    block["pieces_basis"] = ("net pieces sold (sales minus returns), the same months a year apart; a product with no "
                             "sales row counts as 0 pieces only where that period's data was collected, otherwise "
                             "no data")


# Yuan's D6 (2026-12-02): "Changes in the top sellers" compares at most 12 months with the same months a year earlier.
MAX_COMPARE_MONTHS = 12


@router.get("/class-changes")
@cached("GET /dashboard/class-changes")
def get_class_changes(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    compare_period: str | None = Query(None, pattern=PERIOD, description="'YYYY-MM': the earlier range's end month. "
                                       "Default: the same months a year before the range."),
    compare_start_period: str | None = Query(None, pattern=PERIOD, description="'YYYY-MM': the earlier range's first "
                                             "month. Default: as many months as the range, ending at compare_period."),
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """Products that entered or left Class A between two ranges (Del Monte: product
    categories), each range ranked on its own real sales exactly as GET /dashboard/pareto
    ranks it: a month where returns exceeded sales counts as 0 (revenue_rule).
    'entered' = Class A in the range, not in the compare range;
    'left' = the reverse. Each row has both ranges' revenue, class and rank; a side where the
    product was not ranked has class null and says why in class_note / compare_class_note."""
    scope = normalize_principal(principal) or "all"
    start, end = resolve_range(db, period, start_period, scope)
    if compare_period is None:
        if compare_start_period is not None:
            raise HTTPException(status_code=422, detail="compare_start_period needs compare_period (the earlier range's end month).")
    else:
        asked_compare_end = compare_period
        asked_compare_start = compare_start_period or marts.month_add(asked_compare_end, 1 - len(_month_range(start, end)))
        if asked_compare_start > asked_compare_end:
            raise HTTPException(status_code=422, detail="compare_start_period is after compare_period.")
    coverage = batch.rows(db, marts.REAL_COVERAGE_SQL)
    firsts = {r["principal"]: r["first"] for r in coverage if r["first"]}
    latests = {r["principal"]: r["latest"] for r in coverage if r["latest"]}

    def window(who: str) -> tuple[str, str, str, str]:
        """(start, end, compare_start, compare_end) for one principal. Equal months (2026-11-30, adviser A5): a range
        that runs past the principal's last month of real sales (a calendar year still in progress) ends at that month,
        and the default comparison is the same months a year earlier, so two months are never ranked against twelve.
        At most 12 months (Yuan's D6, 2026-12-02): a longer range compares its LAST 12 months with the same 12 months a
        year earlier, so the two windows never overlap. An explicit compare_period is the caller's own window and is
        left as asked."""
        if compare_period is not None:
            return start, end, asked_compare_start, asked_compare_end
        latest = latests.get(who)
        w_end = latest if latest and start <= latest < end else end
        w_start = max(start, marts.month_add(w_end, 1 - MAX_COMPARE_MONTHS))
        return w_start, w_end, marts.month_add(w_start, -12), marts.month_add(w_end, -12)

    out = []
    for who in _principals(scope):
        w_start, w_end, compare_start, compare_end = window(who)
        months = {"start_period": w_start, "end_period": w_end, "label": marts.range_label(w_start, w_end),
                  "ends_at_latest_sales": w_end != end, "capped_to_12_months": w_start != start,
                  "compare_start_period": compare_start, "compare_end_period": compare_end,
                  "compare_label": marts.range_label(compare_start, compare_end)}
        # A compare window that starts before the principal's first real month is not a window of sales: ranked
        # from nothing, every current Class A product "entered" from 0 (scenario audit 2026-11-18, quick range
        # "2023" on the Dashboard). Same rule as the page's own `versus.beforeData`: say there is nothing to compare.
        if who in firsts and compare_start < firsts[who]:
            out.append({
                "principal": who, "grain": "category" if who == "delmonte" else "sku",
                "pesos_basis": marts.PESOS_BASIS_LABEL["ex_vat" if who == "delmonte" else "vat_inclusive"],
                "class_a_count": None, "compare_class_a_count": None, "stayed_count": None,
                "entered_count": None, "left_count": None, "entered": [], "left": [], **months,
                "blocked_reason": (f"No comparison: {'Del Monte' if who == 'delmonte' else 'Unilever'} sales start in {marts.range_label(firsts[who], firsts[who])}, "
                                   f"so there is no earlier window ({marts.range_label(compare_start, compare_end)}) "
                                   "to rank against."),
            })
            continue
        block = marts.class_changes(db, w_start, w_end, compare_start, compare_end, who)
        block.update(months)
        if compare_period is None and who == "unilever":
            # The default window is the same months a year earlier, exactly marts.product_yoy's own prior window.
            sides = {"now": (w_start, w_end), "compare": (compare_start, compare_end)}
            _with_pieces(block, marts.product_yoy(db, w_start, w_end, who),
                         collected=lambda side, who=who: _window_collected(db, who, *sides[side]))
        block["pesos_basis"] = marts.PESOS_BASIS_LABEL["ex_vat" if who == "delmonte" else "vat_inclusive"]
        if who == "unilever":
            # Possible code changes (D5): flagged, never treated as a real entry or exit until Yuan confirms the pair.
            in_force = recode_state.code_pairs_in_force(db)
            for item in [*block.get("entered", []), *block.get("left", [])]:
                item["recode_candidate"] = _recode_flag(item.get("sku_id") or item.get("sku_code"), in_force)
            block["recode_candidates_flagged"] = sum(
                1 for item in [*block.get("entered", []), *block.get("left", [])]
                if item.get("recode_candidate") and not item["recode_candidate"].get("merged"))
        block["blocked_reason"] = None if block["class_a_count"] or block["compare_class_a_count"] else (
            f"No {who} product is ranked in {marts.range_label(w_start, w_end)} or "
            f"{marts.range_label(compare_start, compare_end)}.")
        out.append(block)
    # The response's own window: the one principal's, or under All the later of the two.
    top_start, top_end, top_compare_start, top_compare_end = max(
        (window(who) for who in _principals(scope)), key=lambda w: (w[1], w[0]))
    return {"start_period": top_start, "end_period": top_end, "requested_start_period": start,
            "requested_end_period": end, "label": marts.range_label(top_start, top_end),
            "capped_to_12_months": top_start != start, "max_compare_months": MAX_COMPARE_MONTHS,
            "compare_start_period": top_compare_start, "compare_end_period": top_compare_end,
            "compare_label": marts.range_label(top_compare_start, top_compare_end),
            "cutoffs": {"A": TIER_A_CUTOFF, "B": TIER_B_CUTOFF}, "principals": out}


COUNTERFACTUAL_WARNING = ("These forecasts are COUNTERFACTUAL: a backtest of a tier the live runner does not forecast "
                          "(Tier A only). They are not served or deployed accuracy.")


def _flag_counterfactual(body: dict) -> dict:
    """A chosen run whose label says COUNTERFACTUAL (mart.forecast_run, migration 0064) is never read as served accuracy."""
    flagged = any(str(l).startswith("COUNTERFACTUAL") for l in body.get("run_labels") or [])
    return {**body, "counterfactual": flagged, "counterfactual_warning": COUNTERFACTUAL_WARNING if flagged else None}


def _decomposition_basis(start: str, end: str, *, tier_filter: str, applies_to: list[str],
                         counterfactual_included: bool) -> dict:
    """What a decomposition response is made of (audit A6, 2026-10-30): the range, which tier filter applies to
    which part, and whether COUNTERFACTUAL rows (tiers B and C, backtests never served) are in the figures.
    Only Tier A was ever served; the default tier=all is unchanged."""
    return {
        "window": {"start": start, "end": end},
        "tier_filter": tier_filter,
        "tier_filter_applies_to": applies_to,
        "served_tiers": [marts.SERVED_TIER],
        "counterfactual_tiers": [t for t in ("A", "B", "C") if t != marts.SERVED_TIER],
        "counterfactual_rows_included": counterfactual_included,
    }


def _stamped(db: Session, body: dict) -> dict:
    """The body plus `actuals_version`: the actuals (and mart refresh) the figures were computed on."""
    return {**body, "actuals_version": marts.actuals_version(db)}


def _range_entry_test(db: Session) -> dict | None:
    """MASE beside the two WAPEs (backend/routers/dashboard._entry_test): the plan's entry test on Unilever's latest
    real forecast. The error card reads this route since it moved to SKU Forecast (Main-Front-&-Back ba0396d), so
    GET /dashboard's copy alone no longer reached the screen (2026-11-11)."""
    return _entry_test(batch.first(db, *_forecast_counts_query("unilever", "real")))


@router.get("/accuracy")
@cached("GET /dashboard/accuracy")
def get_range_accuracy(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    run_id: int | None = Query(None, ge=1, le=2_147_483_647, description="A forecast run (GET /dashboard/forecast-runs); "
                                                       "default: the at-the-time backtest, then stored runs."),
    level: str = Query("summary", pattern="^(product|category|summary|total)$",
                       description="Detail rows: per product, per category, or none ('summary'; "
                                   "'total' is its old name and still accepted)."),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """forecast_source says where each forecast came from: 'backtest_recreated' (the 29-month
    backtest regenerated from the production router, scripts/backtest_forecast_run.py) or
    'stored_run' (a forecast_result run kept in the history).

    Two headline figures, always both, each with its plain label (marts.ACCURACY_LABELS):
    company_total (all products summed first) and typical_product_weighted (sales-weighted
    per-product miss). Show the label with the number; neither is 'the total'."""
    level = "summary" if level == "total" else level
    scope = normalize_principal(principal) or "all"
    start, end = resolve_range(db, period, start_period, scope if scope != "delmonte" else "unilever")
    if scope == "delmonte":
        summary = marts.accuracy_summary([], start, end, REVIEW_OVER_RUN_MONTHS)
        summary["blocked_reason"] = ("No product-level forecasts exist for Del Monte: its sales data is "
                                     "category grain, so no per-product forecast is made to check.")
        return {**summary, "level": level, "rows": []}
    if level == "summary":  # nothing per product or category is asked for: the database sums
        agg = marts.accuracy_aggregates_from_query(batch.rows(db, *marts.accuracy_summary_query(start, end, run_id, marts.default_backtest_label(db))))
        summary = marts.accuracy_summary_from(agg, start, end, REVIEW_OVER_RUN_MONTHS, review_limit=1000)
        summary["compare_run"] = marts.accuracy_comparison(db, summary)
        summary["entry_test"] = _range_entry_test(db)
        return _flag_counterfactual({**summary, "level": level, "rows": []})   # coverage: from the scored rows (marts.accuracy_coverage)
    rows = marts.accuracy_rows(db, start, end, run_id)
    summary = marts.accuracy_summary(rows, start, end, REVIEW_OVER_RUN_MONTHS, review_limit=1000,
                                     plan=marts.plan_population(db))
    # The unadjusted twin of a calendar-adjusted run (GET /dashboard's forecast_accuracy
    # carries the same), so a caller can fetch the same months before the adjustment.
    summary["compare_run"] = marts.accuracy_comparison(db, summary)
    summary["entry_test"] = _range_entry_test(db)
    detail: list[dict] = []
    if level == "category":
        detail = marts.accuracy_by_category(rows)
    elif level == "product":
        keep = ("product_key", "sku_code", "product_name", "category_path", "month", "forecast_source", "run_label",
                "forecast_pieces", "actual_pieces", "ma3_pieces", "miss_pieces", "abs_miss_pieces", "direction",
                "run_length", "price_per_piece", "miss_pesos", "abs_miss_pesos", "surplus_pesos",
                "shortage_pesos", "opening_pieces", "closing_pieces", "possibly_stock_limited", "method", "bin")
        detail = [{k: (float(r[k]) if hasattr(r.get(k), "is_finite") else r.get(k)) for k in keep} for r in rows]
    return _stamped(db, _flag_counterfactual({**summary, "level": level, "rows": detail}))   # coverage: from the scored rows


@router.get("/error-decomposition", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/error-decomposition")
def get_error_decomposition(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    top: int = Query(10, ge=1, le=100, description="How many products to list by stockout exposure."),
    tier: str = Query("all", pattern="^(all|A|B|C)$", description="Whose products the exposure list and its concentration "
                                                                   "cover; totals and by_tier always show every tier."),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("lp.view")),
) -> dict:
    """The forecast miss for the range, split into over-buying, under-forecast that safety stock absorbed, and
    under-forecast beyond safety stock (potential stockout exposure), in pieces and pesos, each as a share of the
    total error and of the total actual; the share of product-months where demand beat the forecast by more than
    safety stock; the same per ABC tier; and the `top` products by exposure (exposure is concentrated, so that list
    is the useful part: see stockout_exposure_concentration).

    Same permission and the same range as GET /dashboard/accuracy, and the same scoring rule (as served, see
    scoring_rule). Kept in mart.error_decomposition, rebuilt with every mart refresh. Safety stock is the stored LP
    figure where one exists and is rebuilt from history otherwise; ss_method says which, per figure. A view of
    existing data: it changes no forecast, safety stock, target or order."""
    scope = normalize_principal(principal) or "all"
    if scope == "delmonte":
        return {"available": False, "coverage": [], "totals": None, "by_tier": [], "monthly": [],
                "top_products_by_stockout_exposure": [],
                "blocked_reason": ("No product-level forecasts exist for Del Monte: its sales data is category grain, "
                                   "so there is no per-product miss to split.")}
    start, end = resolve_range(db, period, start_period, "unilever")
    if not marts.decomposition_available(db):
        return {"available": False, "coverage": ["unilever"], "totals": None, "by_tier": [], "monthly": [],
                "top_products_by_stockout_exposure": [], "period_start": start, "period_end": end,
                "figures_basis": _decomposition_basis(start, end, tier_filter=tier, applies_to=[], counterfactual_included=False),
                "blocked_reason": "The error decomposition mart is not built on this database (migration 0063)."}
    out = marts.error_decomposition(db, start, end, top, tier)
    # totals and by_tier always cover every tier, so counterfactual rows are always in the headline; the filter
    # only narrows the product list and its concentration.
    basis = _decomposition_basis(start, end, tier_filter=tier,
                                 applies_to=["top_products_by_stockout_exposure", "stockout_exposure_concentration"],
                                 counterfactual_included=True)
    basis["totals_cover_tiers"] = ["A", "B", "C"]
    basis["product_list_includes_counterfactual"] = tier != marts.SERVED_TIER
    return {"available": out["totals"] is not None, "coverage": ["unilever"], **out, "figures_basis": basis,
            "freshness": marts.decomposition_freshness(db),
            "blocked_reason": None if out["totals"] is not None else "No scored product-months in this range."}


_DM_DECOMP_BLOCKED = {"available": False, "coverage": [],
                      "blocked_reason": ("No product-level forecasts exist for Del Monte: its sales data is category "
                                         "grain, so there is no per-product miss to split.")}


def _decomposition_range(db: Session, period: str | None, start_period: str | None):
    """(start, end), or an unavailable body when the mart is not built."""
    start, end = resolve_range(db, period, start_period, "unilever")
    if not marts.decomposition_available(db):
        return start, end, {"available": False, "coverage": ["unilever"], "period_start": start, "period_end": end,
                            "figures_basis": _decomposition_basis(start, end, tier_filter="none", applies_to=[],
                                                                  counterfactual_included=False),
                            "blocked_reason": "The error decomposition mart is not built on this database (migration 0063)."}
    return start, end, None


@router.get("/error-decomposition/product/{sku_code}", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/error-decomposition/product/{sku_code}")
def get_error_decomposition_product(
    sku_code: str,
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("lp.view")),
) -> dict:
    """One product's forecast miss month by month over the range, split into over, absorbed and beyond safety
    stock, in pieces and pesos, with the range totals. 404 for a SKU not in the product master; a known SKU with no
    scored month returns an empty `months`. Same permission, range and scoring rule as GET /dashboard/error-decomposition."""
    if (normalize_principal(principal) or "all") == "delmonte":
        return _DM_DECOMP_BLOCKED
    start, end, blocked = _decomposition_range(db, period, start_period)
    if blocked:
        return blocked
    out = marts.decomposition_by_product(db, sku_code, start, end)
    if out is None:
        raise HTTPException(status_code=404, detail=f"SKU {sku_code} is not in the product master")
    basis = _decomposition_basis(start, end, tier_filter="one product", applies_to=[],
                                 counterfactual_included=any(m.get("counterfactual") for m in out["months"]))
    return {"available": bool(out["months"]), "coverage": ["unilever"], **out, "figures_basis": basis,
            "freshness": marts.decomposition_freshness(db),
            "blocked_reason": None if out["months"] else "No scored months for this product in this range."}


@router.get("/error-decomposition/aggregate", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/error-decomposition/aggregate")
def get_error_decomposition_aggregate(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("lp.view")),
) -> dict:
    """The range's split per principal and per ABC tier (each tier's row plus an 'all' row), summed from
    mart.error_decomposition. Only Unilever has scored product-months, so Del Monte is unavailable. Tier B and C
    carry counterfactual: true."""
    if (normalize_principal(principal) or "all") == "delmonte":
        return _DM_DECOMP_BLOCKED
    start, end, blocked = _decomposition_range(db, period, start_period)
    if blocked:
        return blocked
    out = marts.decomposition_aggregate(db, start, end)
    basis = _decomposition_basis(start, end, tier_filter="none (every tier, one row each plus 'all')", applies_to=[],
                                 counterfactual_included=True)
    return {"available": bool(out["principals"]), "coverage": ["unilever"], **out, "figures_basis": basis,
            "freshness": marts.decomposition_freshness(db),
            "blocked_reason": None if out["principals"] else "No scored product-months in this range."}


@router.get("/error-decomposition/concentration", dependencies=[Depends(require_permission("dashboard.view"))])
@cached("GET /dashboard/error-decomposition/concentration")
def get_error_decomposition_concentration(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    limit: int = Query(25, ge=1, le=500, description="How many products to list."),
    tier: str = Query("all", pattern="^(all|A|B|C)$", description="Whose products are ranked."),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("lp.view")),
) -> dict:
    """Products ranked by pesos beyond safety stock (potential stockout exposure) over the range, with each
    one's share and the running cumulative share of the total, plus how many products make up 50% and 80%. Shares are
    of every product with exposure, not only the `limit` listed."""
    if (normalize_principal(principal) or "all") == "delmonte":
        return _DM_DECOMP_BLOCKED
    start, end, blocked = _decomposition_range(db, period, start_period)
    if blocked:
        return blocked
    out = marts.decomposition_concentration(db, start, end, limit, tier)
    basis = _decomposition_basis(start, end, tier_filter=tier, applies_to=["the ranked products and their shares"],
                                 counterfactual_included=tier != marts.SERVED_TIER)
    return {"available": out["products_with_exposure"] > 0, "coverage": ["unilever"], **out, "figures_basis": basis,
            "freshness": marts.decomposition_freshness(db),
            "blocked_reason": None if out["products_with_exposure"] else "No product has exposure beyond safety stock in this range."}


@router.get("/idle-stock")
@cached("GET /dashboard/idle-stock")
def get_idle_stock(
    period: str | None = PeriodQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """Unilever products in the headline month's own count (D1: the range's last month, capped at the latest sales
    month) with no piece sold in the 6 (DEAD_SKU_MONTHS) sales months up to it, each at last purchase price. A count
    flagged unusual is used and says so (`unusual`); a month with no count has no list."""
    scope = normalize_principal(principal) or "all"
    if scope == "delmonte":
        out = marts.idle_stock(db, None)
        out["blocked_reason"] = "Del Monte's sales are by product category, so no product can be shown to have gone unsold."
        return {**out, "window_rule_months": DEAD_SKU_MONTHS}
    month = headline_month(db, "unilever", _resolve_sales_anchor(db, period, "unilever"))
    count = month if marts.stock_period_at_or_before(db, month, "unilever") == month else None
    return {**marts.idle_stock(db, count), "window_rule_months": DEAD_SKU_MONTHS,
            "unusual": unusual_stock_snapshots("unilever", [month]).get(month)}


def stock_detail_for(db: Session, scope: str, month: str | None, with_items: bool = True) -> dict:
    """The products in the stock count of `month` (that month's own count, never a neighbour's), each with its stock
    value and pieces and, for Unilever, its weekly sales, weeks of cover and pesos above SSM's rule, all from
    definition (a) of backend/three_week_rule (D2): 3 weeks of that month's own pieces sold, per product, the piece
    rule priced at the product's own price per piece in the count. A month with no sales recorded has no rule."""
    count_period = month if month and marts.stock_period_at_or_before(db, month, scope) == month else None
    coverage = marts.stock_coverage(db, count_period, scope)
    if len(coverage) != 1:
        return {"principal": scope, "count_period": count_period, "totals": None, "items": [],
                "blocked_reason": ("Pick one principal to list its products: their stock counts are separate."
                                   if count_period else f"No stock count for {marts.month_label(month) or 'this month'}.")}
    who = coverage[0]
    detail = marts.stock_detail(db, who, count_period, with_items=True)
    detail.update({"policy_weeks": three_week_rule.RULE_WEEKS, "rule_definition": three_week_rule.DEFINITIONS["sales"],
                   "sales_window": {"start": count_period, "end": count_period} if count_period else None,
                   "months_used": 0, "cover_blocked_reason": None})
    if who != "unilever":
        detail["cover_blocked_reason"] = "Del Monte's sales are by product category, so no product's weeks of cover can be worked out."
    elif count_period is not None:
        month_sold = marts.pieces_by_period(db, [count_period], "unilever").get(count_period)
        if month_sold is None:
            detail["cover_blocked_reason"] = f"{three_week_rule.NO_SALES_REASON} for {marts.month_label(count_period)}"
        else:
            detail["months_used"] = 1
            sold = {}
            for r in marts.product_sales(db, count_period, count_period, "unilever"):
                if not r.get("estimated") and r.get("pieces") is not None:
                    sold[int(r["product_key"])] = sold.get(int(r["product_key"]), 0.0) + r["pieces"]
            for it in detail["items"]:
                pieces, pesos = it.get("pieces"), it.get("pesos")
                price = pesos / pieces if pesos is not None and pieces else None
                k_sold = max(sold.get(it["product_key"], 0.0), 0.0)
                weekly = three_week_rule.weekly_from_sales(k_sold, count_period)
                rule_pcs = three_week_rule.rule_from_sales(k_sold, count_period)
                cover = three_week_rule.weeks_of_cover(pieces, weekly)
                above_pcs = max((pieces or 0.0) - rule_pcs, 0.0)
                it.update({"weekly_sales": round(weekly, 2), "weeks_of_cover": round(cover, 2) if cover is not None else None,
                           "rule_pieces": round(rule_pcs, 2), "above_rule_pieces": round(above_pcs, 2),
                           "above_rule_pesos": round(three_week_rule.rule_pesos(above_pcs, price), 2) if price is not None else None,
                           "no_sale_in_window": k_sold == 0})
            above = [i for i in detail["items"] if i.get("above_rule_pesos")]
            weekly_total = three_week_rule.weekly_from_sales(month_sold, count_period)
            stock_pcs = detail["totals"]["pieces"] if detail.get("totals") else None
            cover_total = three_week_rule.weeks_of_cover(stock_pcs, weekly_total)
            detail["totals"].update({
                "weekly_sales": round(weekly_total, 2) if weekly_total else None,
                "weeks_of_cover": round(cover_total, 2) if cover_total is not None else None,
                "above_rule_pesos": round(sum(i["above_rule_pesos"] for i in above), 2),
                "above_rule_products": len(above),
                "no_sale_products": sum(1 for i in detail["items"] if i.get("no_sale_in_window")),
            })
    if detail.get("totals") is not None:
        detail["totals"].setdefault("above_rule_pesos", None)
        detail["totals"].setdefault("above_rule_products", None)
        detail["totals"].setdefault("no_sale_products", None)
    if not with_items:
        detail["items"] = []
    return detail


@router.get("/stock-detail")
@cached("GET /dashboard/stock-detail")
def get_stock_detail(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """The products behind the stock cards: each product in the headline month's own stock count (D1) with its stock
    value, its weekly sales, its weeks of cover and the pesos it holds beyond SSM's rule (definition a). The totals
    are the cards' own figures."""
    scope = normalize_principal(principal) or "all"
    _, end = resolve_range(db, period, start_period, scope)
    return stock_detail_for(db, scope, headline_month(db, scope, end))


@router.get("/product-sales")
@cached("GET /dashboard/product-sales")
def get_product_sales(
    period: str | None = PeriodQuery,
    start_period: str | None = StartQuery,
    principal: str = Query(..., pattern="^(unilever|delmonte)$"),
    mode: str = Depends(get_data_mode),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    """Product x month rows with their data kind. Del Monte's are the DEC-31 product split
    (its real sell-out divided by stock share): filled, estimated, never a KPI."""
    start, end = resolve_range(db, period, start_period, principal)
    rows = marts.product_sales(db, start, end, principal, mode)
    return {"start_period": start, "end_period": end, "label": marts.range_label(start, end),
            "principal": principal, "estimated_rows": sum(1 for r in rows if r["estimated"]), "rows": rows}


@router.get("/forecast-runs")
@cached("GET /dashboard/forecast-runs")
def get_forecast_runs(
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    return {"runs": marts.accuracy_runs(db), "default_backtest": marts.default_backtest_label(db),
            "marts": marts.status(db)}
