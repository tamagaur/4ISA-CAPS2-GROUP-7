"""backend.routers.summary_v2 - the rebuilt Summary page's two routes (2026-11-30; docs/API_SUMMARY_V2.md). New routes, so every existing
route keeps its answer and the deployed frontend is unaffected.

    GET /summary/v2/comparison    a range's sales and stock against the previous period of equal length and the same months a year earlier
    GET /summary/v2/stock-lines   per month: stock on hand, SSM's 3-week rule in pieces, the DSD target stock

Both take start / end ('YYYY-MM', any months; one month is a valid range), principal (unilever | delmonte | all), level (total | category |
product) and optional sku / category filters. The logic is backend/summary_v2.py.
"""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend import summary_v2 as sv
from backend.api_errors import ApiError
from backend.deps import TokenPayload, get_db
from backend.marts import month_add, real_coverage
from backend.periods import PERIOD_PATTERN
from backend.permissions import can_see_lp, require_permission

router = APIRouter(prefix="/summary/v2", tags=["summary-v2"])

StartQuery = Query(None, pattern=PERIOD_PATTERN, description="'YYYY-MM': the range's first month (default: 11 months before end).")
EndQuery = Query(None, pattern=PERIOD_PATTERN, description="'YYYY-MM': the range's last month (default: the principal's latest month of real sales).")
Principal = Literal["unilever", "delmonte", "all"]
Level = Literal["total", "category", "product"]


def _range(db: Session, start: str | None, end: str | None, principal: str) -> tuple[str, str]:
    if end is None:
        cov = real_coverage(db)
        end = (cov["latest_data_period_by_principal"].get(principal) if principal != "all" else cov["latest_data_period"])
        if end is None:
            raise ApiError(409, "No month of real sales is loaded for this principal.", code="summary_no_data")
    if start is None:
        start = month_add(end, -11)
    if start > end:
        raise ApiError(422, f"start ({start}) is after end ({end}).", code="summary_bad_range")
    if len(sv.months_between(start, end)) > sv.MAX_MONTHS:
        raise ApiError(422, f"A range is at most {sv.MAX_MONTHS} months.", code="summary_range_too_long")
    return start, end


@router.get("/comparison")
def get_comparison(
    start: str | None = StartQuery,
    end: str | None = EndQuery,
    principal: Principal = Query("unilever"),
    unit: Literal["pieces", "pesos"] = Query("pieces", description="pieces (default) or pesos; Del Monte and 'all' answer in pesos only"),
    level: Level = Query("total"),
    sku: str | None = Query(None, max_length=40),
    category: str | None = Query(None, max_length=200),
    limit: int | None = Query(None, ge=1, le=5000, description="product level only: the top N products by the range's own value"),
    db: Session = Depends(get_db),
    _user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    s, e = _range(db, start, end, principal)
    if principal == "all" and level != "total":
        raise ApiError(422, "Both principals together are served at total level only: ask each principal for categories or products.",
                       code="summary_level_needs_one_principal")
    return {"route": "GET /summary/v2/comparison",
            **sv.comparison(db, s, e, principal, sv.PIECES if unit == "pieces" else sv.PESOS, level, sku, category, limit)}


@router.get("/stock-lines")
def get_stock_lines(
    start: str | None = StartQuery,
    end: str | None = EndQuery,
    principal: Literal["unilever", "delmonte"] = Query("unilever"),
    level: Level = Query("total"),
    sku: str | None = Query(None, max_length=40),
    category: str | None = Query(None, max_length=200),
    db: Session = Depends(get_db),
    user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    s, e = _range(db, start, end, principal)
    return {"route": "GET /summary/v2/stock-lines",
            **sv.stock_lines(db, s, e, principal, level, sku, category, can_see_lp=can_see_lp(db, user))}
