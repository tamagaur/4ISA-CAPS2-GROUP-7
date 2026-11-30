"""
backend.abc_pieces - what GET /abc adds beside each product's pesos rank (2026-11-30, the adviser's consultation of
2026-11-29 and the mockup's two ABC boards):

  pieces_sold / pieces_share  its pieces over the 12 months its run ranks (Unilever's Tier A basis ranks the last 12
                              months; Del Monte sends no pieces): "top sellers by quantity" (1:00:49) and the class
                              share differing by quantity (0:47:58).
  pesos_sold                  its pesos over the same months: the mockup's Sales column and "Top 10 products by
                              sales". The shares stay the run's own revenue_share; read 2026-11-30, these pesos agree
                              with them to at most 0.013 percentage points over the top 15 products.
  rank / previous_*           its place in its run (revenue share, highest first) and its class and place in the run
                              a month before, same method: the mockup's Change column ("↑ from B", "↑ from 5th").

Only for the rows of each principal's current run: a row carried forward from an older run is not part of this
ranking, so none of these is shown for it (and computing them per old run cost a query each: 27 runs, 6.7 s against
2.4 s, measured 2026-11-30).

Read only: marts.product_sales (in the month-load closure; called, never edited) and abc_classification. The class
itself is never re-ranked (D6).
"""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session

from analytics.params import abc_method
from backend import marts

# One run's classes, best first by its own revenue share; product_key breaks a tie so the order is stable.
_RUN_SQL = text("""
    SELECT product_key, tier, revenue_share FROM abc_classification
    WHERE principal = :principal AND classification_period = :period AND method = :method
    ORDER BY revenue_share DESC NULLS LAST, product_key
""")


def sold_in_window(db: Session, period: str, mode: str = marts.REAL) -> tuple[dict[int, float], dict[int, float], set[str]]:
    """({product_key: pieces}, {product_key: pesos}, {pesos basis labels}) Unilever sold in the 12 months ending at
    `period`, real rows only; a pieces figure only where its unit is confirmed (marts.product_sales' rule)."""
    start = marts.month_add(period, -11)
    pieces: dict[int, float] = {}
    pesos: dict[int, float] = {}
    bases: set[str] = set()
    for r in marts.product_sales(db, start, period, "unilever", mode):
        if r.get("estimated"):
            continue
        key = int(r["product_key"])
        if r.get("pieces") is not None:
            pieces[key] = pieces.get(key, 0.0) + float(r["pieces"])
        if r.get("pesos") is not None:
            pesos[key] = pesos.get(key, 0.0) + float(r["pesos"])
            if r.get("pesos_basis"):
                bases.add(r["pesos_basis"])
    return pieces, pesos, bases


def pieces_shares(totals: dict[int, float]) -> dict[int, float]:
    """Each product's share of the pieces in `totals` (0-1, like revenue_share); {} when nothing was sold."""
    whole = sum(v for v in totals.values() if v > 0)
    return {k: round(v / whole, 6) for k, v in totals.items()} if whole > 0 else {}


def run_ranks(db: Session, principal: str, period: str) -> dict[int, tuple[str, int]]:
    """{product_key: (tier, rank)} for `principal`'s run of `period` on its own method; {} when there is no run."""
    rows = db.execute(_RUN_SQL, {"principal": principal, "period": period,
                                 "method": abc_method(principal)}).mappings().all()
    return {int(r["product_key"]): (r["tier"], i + 1) for i, r in enumerate(rows)}


def attach(db: Session, items: list) -> str | None:
    """Sets the fields above on the rows of each principal's current run (its latest tier_period among `items`);
    every other row keeps None. Returns the basis pesos_sold is in (e.g. "selling price, VAT-inclusive") when it is
    one basis, else None."""
    current: dict[str, str] = {}
    basis: str | None = None
    for item in items:
        if item.tier_period and item.product_key is not None:
            current[item.principal] = max(current.get(item.principal, ""), item.tier_period)
    for principal, period in current.items():
        rows = [i for i in items if i.principal == principal and i.tier_period == period and i.product_key is not None]
        if principal == "unilever":
            pieces, pesos, bases = sold_in_window(db, period)
            basis = next(iter(bases)) if len(bases) == 1 else None
            shares = pieces_shares(pieces)
            for item in rows:
                key = int(item.product_key)
                item.pieces_sold = round(pieces[key], 2) if key in pieces else None
                item.pieces_share = shares.get(key)
                item.pesos_sold = round(pesos[key], 2) if key in pesos else None
        now = run_ranks(db, principal, period)
        before_period = marts.month_add(period, -1)
        before = run_ranks(db, principal, before_period)
        for item in rows:
            key = int(item.product_key)
            item.rank = now.get(key, (None, None))[1]
            if before:
                item.previous_period = before_period
                item.previous_tier, item.previous_rank = before.get(key, (None, None))
    return basis
