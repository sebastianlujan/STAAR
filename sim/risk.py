"""Reference model of StarrRiskOracle's grade, to check the Solidity results (Python 3.10+, standard library only).

It follows docs/risk-oracle.md and contracts/src/contracts/StarrRiskOracle.sol in floating point: grid days, the
EWMA single-index moments with their bias correction, the basket sigma, the base notch, the short-history adjustment
and the upgrade hysteresis. The distance-to-default step is not built in the oracle, so it is not modeled here.
"""

import math
from dataclasses import dataclass

from lvr import TRADING_DAYS, grid_time  # grid_time(d) is the oracle's T(d), 21:05 UTC

# Deploy._loadParams defaults; sim/out/params.json has no oracle keys, so the deploy uses these (test_risk checks)
LAMBDA = 0.97
HYSTERESIS = 432_000  # seconds, 5 days
SEED_DAYS = 150  # calendar days before today where the first sample starts
MIN_SAMPLES = 30  # StarrRiskOracle._MIN_SAMPLES
# Lower edges of the letter bands B, C, D and the base notch of each band A, B, C, D (docs/risk-oracle.md section 3)
BAND_EDGES = (0.12, 0.20, 0.30)
BASE_NOTCHES = (1, 4, 7, 10)


def weekday_from(day):
    """The day itself, or the Monday after a weekend; (d + 4) % 7 is 0 on Sunday and 6 on Saturday."""
    dow = (day + 4) % 7
    return day + 2 if dow == 6 else day + 1 if dow == 0 else day


def next_day(last_day, now, seed_days=SEED_DAYS):
    """`_next`: the next weekday to sample, starting seed_days before today on the first call; None if not ready."""
    day = weekday_from(now // 86_400 - seed_days if last_day == 0 else last_day + 1)
    return day if grid_time(day) <= now else None


def log_return(last, price):
    """ln(price / last), or None on a first sample or a dropped |r| >= 0.5 (bad data)."""
    if not last:
        return None
    r = math.log(price / last)
    return r if abs(r) < 0.5 else None


@dataclass
class Series:
    """One feed's sampling state: the reference price, the raw EWMA variance and covariance, and their count."""

    last: float = 0.0
    var: float = 0.0
    cov: float = 0.0
    n: int = 0

    def advance(self, price, market_return, lam=LAMBDA):
        """`_advance`: moves the reference and counts a return only when it and the market's are both usable."""
        r = log_return(self.last, price)
        self.last = price  # a dropped return still moves the reference
        if r is not None and market_return is not None:
            self.n += 1
            self.var = lam * self.var + (1 - lam) * r * r
            self.cov = lam * self.cov + (1 - lam) * r * market_return
        return r

    def moments(self, lam=LAMBDA):
        """Bias-corrected (variance, covariance): the raw EWMA over 1 - lam^n, zero before any return."""
        if self.n == 0:
            return 0.0, 0.0
        weight = 1 - lam**self.n
        return self.var / weight, self.cov / weight


def sample(market, legs, prices, lam=LAMBDA):
    """`sample` for one grid day that is not a holiday: `prices` maps 'market' and each leg to a price, or None when
    a leg has no round yet. The market passes a zero market return, so its covariance stays 0."""
    market_return = market.advance(prices['market'], 0.0, lam)
    for name, series in legs.items():
        if prices.get(name) is not None:
            series.advance(prices[name], market_return, lam)


def split(var, cov, var_m):
    """`_split`: beta = cov / varM and idio = max(0, var - beta^2 varM); a zero varM explains nothing."""
    if var_m == 0:
        return 0.0, var
    beta = cov / var_m
    return beta, max(0.0, var - beta * beta * var_m)


def basket_sigma(market, legs, units, lam=LAMBDA):
    """`_sigmaOf`: annualized single-index basket sigma and value-weighted beta; an unregistered leg weighs nothing.

    sigma^2 = 252 [(sum w_i beta_i)^2 varM + sum w_i^2 idio_i], with w_i = units_i lastPrice_i / sum units lastPrice.
    """
    values = {name: u * legs[name].last if name in legs else 0.0 for name, u in units.items()}
    total = sum(values.values())
    if total == 0:
        return 0.0, 0.0
    var_m = market.moments(lam)[0]
    beta = idio_sum = 0.0
    for name, value in values.items():
        if name not in legs:
            continue
        leg_beta, idio = split(*legs[name].moments(lam), var_m)
        w = value / total
        beta += w * leg_beta
        idio_sum += w * w * idio
    return math.sqrt(TRADING_DAYS * (beta * beta * var_m + idio_sum)), beta


def adjustment(legs, names):
    """`_adjustment`: +1 when any leg has fewer than MIN_SAMPLES counted returns (an unregistered leg has none)."""
    return 1 if any(name not in legs or legs[name].n < MIN_SAMPLES for name in names) else 0


def notch_of(sigma, adjust):
    """`_notchOf`: the band's base notch (edges in the higher band) plus the adjustment in [-1, 1], within [0, 11]."""
    base = BASE_NOTCHES[sum(sigma >= edge for edge in BAND_EDGES)]
    return min(11, max(0, base + min(1, max(-1, adjust))))


@dataclass
class Risk:
    """A basket's stored risk; notch None means never poked."""

    notch: int | None = None
    pending: int = 0
    since: int = 0


def store(risk, target, now, hysteresis=HYSTERESIS):
    """`_store`: a worse or equal notch applies at once and clears the pending upgrade; a better one waits.

    The pending notch is the worst candidate since the upgrade started, and applies once now - since >= hysteresis.
    """
    if risk.notch is None or target >= risk.notch:
        return Risk(target)
    if risk.since == 0:
        risk = Risk(risk.notch, target, now)
    elif target > risk.pending:
        risk = Risk(risk.notch, target, risk.since)
    return Risk(risk.pending) if now - risk.since >= hysteresis else risk


def grade(market, legs, units, lam=LAMBDA):
    """The notch `poke` targets before hysteresis: (sigma, beta, notch)."""
    sigma, beta = basket_sigma(market, legs, units, lam)
    return sigma, beta, notch_of(sigma, adjustment(legs, units))
