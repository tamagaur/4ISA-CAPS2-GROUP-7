"""The Dec 7 revision routes: parameters, status codes and permissions. The figures are tested in the four logic tests."""
import pytest
from fastapi.testclient import TestClient

from backend.auth_utils import create_access_token
from backend.deps import get_current_user, get_db, get_token_payload
from backend.main import app
from backend.routers import dashboard_range, dec7

ROUTES = ["/product-trend/products", "/product-trend/EX-1", "/forecast-pesos", "/stock-days"]


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret-for-the-dec7-route-tests")
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: iter([object()]))
    monkeypatch.setitem(app.dependency_overrides, get_current_user, get_token_payload)
    headers = {"Authorization": "Bearer " + create_access_token(user_id=1, email="a@b.c", role="admin", full_name="A")}
    c = TestClient(app)
    c.headers.update(headers)
    return c


@pytest.mark.parametrize("path", ROUTES)
def test_every_route_needs_a_signed_in_user(path):
    assert TestClient(app).get(path).status_code in (401, 403)


def test_months_must_be_six_or_twelve(client, monkeypatch):
    monkeypatch.setattr(dec7.product_trend, "series", lambda db, sku, months, end: {"months": months})
    assert client.get("/product-trend/EX-1").json() == {"months": 12}
    assert client.get("/product-trend/EX-1?months=6").json() == {"months": 6}
    assert client.get("/product-trend/EX-1?months=9").status_code == 422
    assert client.get("/product-trend/EX-1?end=2026-13").status_code == 422


def test_an_unknown_sku_is_404(client, monkeypatch):
    monkeypatch.setattr(dec7.product_trend, "series", lambda *a: None)
    monkeypatch.setattr(dec7.forecast_pesos_logic, "forecast_pesos", lambda *a, **k: None)
    monkeypatch.setattr(dec7, "_card_periods", lambda db, period, start: ["2026-02"])
    assert client.get("/product-trend/NOPE").status_code == 404
    assert client.get("/forecast-pesos?sku=NOPE").status_code == 404


@pytest.mark.parametrize("path", ROUTES)
def test_del_monte_says_there_is_no_product_level_data(client, path):
    body = client.get(f"{path}?principal=delmonte").json()
    assert body["available"] is False and "Del Monte" in body["reason"]


def test_the_stock_bridge_sku_is_optional_and_an_unknown_one_is_404(client, monkeypatch):
    seen = []
    monkeypatch.setattr(dashboard_range, "resolve_range", lambda *a: ("2026-01", "2026-01"))
    monkeypatch.setattr(dashboard_range, "build_stock_bridge", lambda db, s, e, mode, product=None: seen.append(product) or {})
    monkeypatch.setattr(dashboard_range, "find_bridge_product", lambda db, sku: None if sku == "NOPE" else {"sku_id": sku})
    assert client.get("/dashboard/stock-bridge?principal=unilever").status_code == 200
    assert client.get("/dashboard/stock-bridge?principal=unilever&sku=EX-1").status_code == 200
    assert client.get("/dashboard/stock-bridge?principal=unilever&sku=NOPE").status_code == 404
    assert seen == [None, {"sku_id": "EX-1"}]
