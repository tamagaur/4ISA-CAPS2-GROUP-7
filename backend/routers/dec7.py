"""backend.routers.dec7 - the read routes asked for on Dec 7 (the adviser's revisions). New routes only, so every existing
route keeps its answer.

    GET /product-trend/products   the product dropdown: Class A first, then the rest          (backend/product_trend.py)
    GET /product-trend/{sku_id}   one product's stock on hand and pieces sold, 6 or 12 months (backend/product_trend.py)
    GET /forecast-pesos           forecast beside actual in pieces and pesos                  (backend/forecast_pesos.py)
    GET /stock-days               days left, and "out of stock since", per product            (backend/stock_days.py)

Unilever only: Del Monte has no product-level sales, so each answers available: false with that reason.
Parameters and examples: STATE.md, "API for Dec 7 revisions".
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend import forecast_pesos as forecast_pesos_logic
from backend import marts, product_trend, stock_days
from backend.deps import TokenPayload, get_db
from backend.periods import PERIOD_PATTERN
from backend.permissions import require_permission
from backend.principals import PrincipalQuery, normalize_principal
from backend.routers.dashboard import _month_range
from backend.routers.dashboard_range import resolve_range

router = APIRouter(tags=["dec7"])

DEL_MONTE = {"available": False, "principal": "delmonte",
             "reason": "Unilever only: Del Monte's sales files have no product detail."}


def _is_delmonte(principal: str | None) -> bool:
    return normalize_principal(principal) == "delmonte"      # omitted or 'all' answers for Unilever, which each body names


def _card_periods(db: Session, period: str | None, start_period: str | None) -> list[str]:
    """The Forecast card's months, as GET /dashboard works them out: the picked range, or, when the range ends before the
    latest month with sales, as many months ending at that month."""
    start, end = resolve_range(db, period, start_period, "unilever")
    periods = _month_range(start, end)
    latest = marts.latest_sales_period(db, "unilever")
    if latest is None or end >= latest:
        return periods
    return _month_range(marts.month_add(latest, -(len(periods) - 1)), latest)


@router.get("/product-trend/products")
def get_product_list(
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    _user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    return DEL_MONTE if _is_delmonte(principal) else product_trend.product_list(db)


@router.get("/product-trend/{sku_id}")
def get_product_trend(
    sku_id: str,
    months: int = Query(12, description="6 or 12."),
    end: str | None = Query(None, pattern=PERIOD_PATTERN, description="'YYYY-MM': the last month (default and at most: the latest month with sales)."),
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    _user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    if _is_delmonte(principal):
        return DEL_MONTE
    if months not in product_trend.WINDOWS:
        raise HTTPException(status_code=422, detail="months must be 6 or 12.")
    body = product_trend.series(db, sku_id, months, end)
    if body is None:
        raise HTTPException(status_code=404, detail=f"No Unilever product found for '{sku_id}'")
    return body


@router.get("/forecast-pesos")
def get_forecast_pesos(
    period: str | None = Query(None, pattern=PERIOD_PATTERN, description="'YYYY-MM': the range's end month, as GET /dashboard."),
    start_period: str | None = Query(None, pattern=PERIOD_PATTERN, description="'YYYY-MM': the range's first month."),
    sku: str | None = Query(None, max_length=40, description="One Unilever product; omit for the Forecast card's total."),
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    _user: TokenPayload = Depends(require_permission("dashboard.view")),
) -> dict:
    if _is_delmonte(principal):
        return DEL_MONTE
    body = forecast_pesos_logic.forecast_pesos(db, _card_periods(db, period, start_period), sku=sku)
    if body is None:
        raise HTTPException(status_code=404, detail=f"No Unilever product found for '{sku}'")
    return body


@router.get("/stock-days")
def get_stock_days(
    principal: str | None = PrincipalQuery,
    db: Session = Depends(get_db),
    _user: TokenPayload = Depends(require_permission("lp.view")),
) -> dict:
    return DEL_MONTE if _is_delmonte(principal) else stock_days.stock_days(db)
