"""
Properties of the staged LP found by the audit of 2026-11-25 (STATE.md, LP AUDIT), on small synthetic cases.
No database. They state what the LP does, so a later change that alters it fails here and is noticed:

  1. When neither the supplier ceiling nor the warehouse binds, the LP orders each product's full need,
     Q_i = max(0, F_i + T_i - S_i): a closed-form order-up-to rule.
  2. In that case the three weights and the storage cost decide nothing.
  3. When a ceiling binds, the weights decide who gives way, but the storage cost's LEVEL never does (it is the same
     number for every product, so the storage term is the same per piece for all) and only the ratio w2/w1 orders the cuts.
"""
from __future__ import annotations

import pytest

from analytics.optimization.lp import SKUInput, build_lp_model, solve_lp


def _skus(storage: float = 0.5) -> list[SKUInput]:
    # (demand, safety stock, stock on hand, cost per piece, revenue weight); target = demand * 1.4 + safety stock
    spec = [(100, 20, 30, 10.0, 0.50), (200, 10, 500, 4.0, 0.20), (50, 40, 0, 30.0, 0.10), (300, 60, 100, 8.0, 0.15), (80, 5, 20, 12.0, 0.05)]
    return [
        SKUInput(sku_id=f"S{i}", principal="p", demand=d, target_stock=d * 1.4 + ss, stock_on_hand=s, safety_stock=ss,
                 procurement_cost_per_unit=c, storage_cost_per_unit=storage, revenue_weight=r)
        for i, (d, ss, s, c, r) in enumerate(spec)
    ]


def _solve(skus, ceiling, weights=(0.45, 0.35, 0.20), warehouse=1e9):
    model = build_lp_model(skus, warehouse_capacity=warehouse, supplier_ceilings={"p": ceiling}, weights=weights)
    orders = solve_lp(model)
    assert orders is not None
    return orders


def test_slack_ceilings_give_the_closed_form_whatever_the_weights():
    skus = _skus()
    closed = {s.sku_id: s.need for s in skus}
    assert sum(closed.values()) > 0
    for weights in [(0.45, 0.35, 0.20), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0), (0.1, 0.8, 0.1)]:
        orders = _solve(skus, ceiling=10 * sum(closed.values()), weights=weights)
        for k, need in closed.items():
            assert orders[k] == pytest.approx(need, abs=1e-6), (weights, k)


def test_storage_cost_level_never_changes_the_plan_even_when_a_ceiling_binds():
    base = _skus(storage=0.5)
    ceiling = 0.5 * sum(s.need for s in base)
    reference = _solve(base, ceiling)
    for storage in (0.0, 5.0, 500.0):
        orders = _solve(_skus(storage=storage), ceiling)
        for k in reference:
            assert orders[k] == pytest.approx(reference[k], abs=1e-4), (storage, k)


def test_when_a_ceiling_binds_the_weights_do_decide_who_gives_way():
    skus = _skus()
    ceiling = 0.5 * sum(s.need for s in skus)
    cost_only = _solve(skus, ceiling, weights=(1.0, 0.0, 0.0))
    service_only = _solve(skus, ceiling, weights=(0.0, 1.0, 0.0))
    assert sum(cost_only.values()) == pytest.approx(sum(service_only.values()), abs=1e-4)   # the fill stage fixes the total
    assert any(abs(cost_only[k] - service_only[k]) > 1.0 for k in cost_only)                # who is cut differs
