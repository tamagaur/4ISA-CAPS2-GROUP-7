"""analytics.theil - the Theil-Sen slope without importing scipy.stats (2026-11-30, memory).

A line-for-line copy of scipy.stats.theilslopes (scipy 1.14.1, requirements.txt; method "separate", the default), numpy only. Why: Category
Trends ran it in the API process, and `from scipy import stats` keeps scipy.stats resident there for the life of the process (measured in a
512 MB / 0.5 CPU Linux container, 2026-11-30: the API went from 148 to 169 MB anonymous memory when that page was first opened, plus scipy's
shared libraries in the page cache). The arithmetic is scipy's, step for step, so the results are the same floats; tests/test_theil.py holds them
equal to scipy.stats.theilslopes on random and edge-case inputs, so a scipy upgrade that changes it fails the build.

The only scipy call inside theilslopes is norm.ppf(alpha / 2), i.e. scipy.special.ndtri. The code asks for one confidence, 0.95, so that
quantile is kept below as a literal (the test holds it equal to ndtri); any other confidence imports scipy.special, a fraction of scipy.stats.
"""
from __future__ import annotations

import numpy as np

# scipy.stats.norm.ppf((1.0 - 0.95) / 2.0) == scipy.special.ndtri((1.0 - 0.95) / 2.0), bit for bit (float.hex -0x1.f5c0331eeff84p+0)
_Z_BY_CONFIDENCE = {0.95: float.fromhex("-0x1.f5c0331eeff84p+0")}


def _lower_quantile(alpha: float) -> float:
    if alpha in _Z_BY_CONFIDENCE:
        return _Z_BY_CONFIDENCE[alpha]
    a = 1.0 - alpha if alpha > 0.5 else alpha
    from scipy.special import ndtri
    return float(ndtri(a / 2.0))


def _find_repeats(arr):
    # scipy's own helper: it sorts its input in place, as scipy's does.
    if len(arr) == 0:
        return np.array(0, np.float64), np.array(0, np.intp)
    arr = np.asarray(arr, np.float64).ravel()
    arr.sort()
    change = np.concatenate(([True], arr[1:] != arr[:-1]))
    unique = arr[change]
    change_idx = np.concatenate(np.nonzero(change) + ([arr.size],))
    freq = np.diff(change_idx)
    atleast2 = freq > 1
    return unique[atleast2], freq[atleast2]


def theilslopes(y, x=None, alpha: float = 0.95):
    """(slope, intercept, low_slope, high_slope), as scipy.stats.theilslopes(y, x, alpha) returns them."""
    y = np.array(y, dtype=float, copy=True).ravel()
    if x is None:
        x = np.arange(len(y), dtype=float)
    else:
        x = np.array(x, dtype=float, copy=True).ravel()
        if len(x) != len(y):
            raise ValueError(f"Incompatible lengths ! ({len(y)}<>{len(x)})")
    deltax = x[:, np.newaxis] - x
    deltay = y[:, np.newaxis] - y
    slopes = deltay[deltax > 0] / deltax[deltax > 0]
    slopes.sort()
    medslope = np.median(slopes)
    medinter = np.median(y) - medslope * np.median(x)
    z = _lower_quantile(alpha)
    _, nxreps = _find_repeats(x)
    _, nyreps = _find_repeats(y)
    nt = len(slopes)
    ny = len(y)
    sigsq = 1 / 18. * (ny * (ny - 1) * (2 * ny + 5)
                       - sum(k * (k - 1) * (2 * k + 5) for k in nxreps)
                       - sum(k * (k - 1) * (2 * k + 5) for k in nyreps))
    try:
        sigma = np.sqrt(sigsq)
        ru = min(int(np.round((nt - z * sigma) / 2.)), len(slopes) - 1)
        rl = max(int(np.round((nt + z * sigma) / 2.)) - 1, 0)
        delta = slopes[[rl, ru]]
    except (ValueError, IndexError):
        delta = (np.nan, np.nan)
    return medslope, medinter, delta[0], delta[1]


def norm_sf2(z: float) -> float:
    """2 * (1 - scipy.stats.norm.cdf(z)): norm.cdf is scipy.special.ndtr with location 0 and scale 1, so this is the same float."""
    from scipy.special import ndtr
    return float(2 * (1 - ndtr(z)))
