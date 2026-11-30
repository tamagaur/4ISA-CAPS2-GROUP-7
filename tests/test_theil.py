"""analytics/theil.py must give exactly scipy.stats' floats (2026-11-30): the Category Trends projection and the Mann-Kendall trend label moved
off scipy.stats to keep it out of the API's memory, and nothing they print may change. Bit-for-bit comparison (NaN equal to NaN)."""
import warnings

import numpy as np
import pytest
from scipy import special, stats

from analytics import theil


def _same(a, b):
    return all(np.array_equal(np.asarray(p, dtype=float), np.asarray(q, dtype=float), equal_nan=True) for p, q in zip(a, b)) and len(a) == len(b)


def _cases():
    rng = np.random.default_rng(20261130)
    out = []
    for n in (2, 3, 4, 5, 7, 12, 24, 37):
        out.append((rng.normal(1000, 300, n), None))                       # continuous values
        out.append((rng.integers(0, 50, n).astype(float), None))            # many ties
        out.append((np.round(rng.gamma(2.0, 400.0, n)), np.arange(n, dtype=float)))
        out.append((rng.integers(0, 5, n).astype(float), rng.permutation(n).astype(float)))   # x not in order
        out.append((rng.integers(0, 9, n).astype(float), np.repeat(np.arange((n + 1) // 2), 2)[:n].astype(float)))  # tied x
    out.append((np.zeros(6), None))                                         # flat
    out.append((np.full(5, 7.0), np.full(5, 3.0)))                          # every x equal: scipy gives NaN
    out.append(([1.0, -2.5, 4.0, 4.0, -1.0, 0.0, 9.5], [0, 1, 2, 3, 4, 5, 6]))
    return out


@pytest.mark.parametrize("alpha", [0.95, 0.9, 0.05, 0.5])
def test_theilslopes_equals_scipy_bit_for_bit(alpha):
    for y, x in _cases():
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            want = tuple(stats.theilslopes(y, x, alpha))
            got = theil.theilslopes(y, x, alpha)
        assert _same(got, want), (y, x, alpha, got, want)


def test_the_kept_quantile_is_scipys():
    for alpha, z in theil._Z_BY_CONFIDENCE.items():
        assert z == float(stats.norm.ppf((1.0 - alpha) / 2.0)) == float(special.ndtri((1.0 - alpha) / 2.0))


def test_norm_tail_equals_scipy():
    for z in (0.0, 0.1, 1.0, 1.6448536269514722, 1.959963984540054, 2.5, 3.7, 8.0, 40.0, np.inf, np.nan):
        want = float(2 * (1 - stats.norm.cdf(abs(z))))
        got = theil.norm_sf2(abs(z))
        assert (np.isnan(want) and np.isnan(got)) or got == want, (z, got, want)


def test_the_callers_no_longer_import_scipy_stats():
    import ast
    from pathlib import Path
    for rel in ("analytics/forecasting/category_trend.py", "analytics/segmentation/traits.py", "analytics/theil.py"):
        tree = ast.parse(Path(rel).read_text(encoding="utf-8"))
        names = [n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module] + \
                [a.name for n in ast.walk(tree) if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names]
        assert "scipy.stats" not in names and not ("scipy" in names and "stats" in names), rel
