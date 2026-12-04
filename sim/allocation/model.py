"""Constrained, reproducible one-year allocation estimates. No trading side effects."""
from __future__ import annotations

import hashlib
import json
import math
import re
from datetime import datetime

import numpy as np
from scipy.optimize import minimize
from sklearn.covariance import LedoitWolf

MODEL_VERSION = "markowitz-lw-v1"
MIN_HISTORY = 60
MAX_HISTORY = 252
TOL = 1e-7


def validate_dataset(data):
    if data.get("schemaVersion") != 1 or data.get("source") not in ("demo", "live"):
        raise ValueError("Unsupported dataset")
    assets = data.get("assets", [])
    if not re.fullmatch(r"0x[0-9a-fA-F]{40}", data.get("basket", "")):
        raise ValueError("Invalid basket identity")
    datetime.fromisoformat(data["asOf"].replace("Z", "+00:00"))
    if not 1 <= len(assets) <= 32 or len({a["token"] for a in assets}) != len(assets):
        raise ValueError("Invalid asset universe")
    if any(not re.fullmatch(r"0x[0-9a-fA-F]{40}", a["token"]) for a in assets):
        raise ValueError("Invalid asset identity")
    if data["source"] == "live":
        if not isinstance(data.get("chainId"), int) or data["chainId"] <= 0:
            raise ValueError("Missing chain identity")
        if not re.fullmatch(r"0x[0-9a-fA-F]{40}", data.get("registry", "")):
            raise ValueError("Missing registry provenance")
        if any(not re.fullmatch(r"0x[0-9a-fA-F]{40}", feed) for feed in [data.get("marketFeed", ""), *[a.get("feed", "") for a in assets]]):
            raise ValueError("Missing feed provenance")
    units = np.array([a["units"] for a in assets], dtype=float)
    if not np.isfinite(units).all() or (units <= 0).any():
        raise ValueError("Invalid basket units")
    previous = ""
    for row in data.get("observations", []):
        day = row["date"]
        datetime.strptime(day, "%Y-%m-%d")
        if day > data["asOf"][:10]:
            raise ValueError("Observation is newer than the snapshot")
        if day <= previous:
            raise ValueError("Observations must have unique ascending dates")
        previous = day
        prices = row["prices"]
        if len(prices) != len(assets) or len(row["rounds"]) != len(assets):
            raise ValueError("Observation asset mismatch")
        if row.get("complete"):
            values = np.array([*prices, row["market"]], dtype=float)
            if not np.isfinite(values).all() or (values <= 0).any():
                raise ValueError("Nonpositive or nonfinite price")
            if any(r is None for r in row["rounds"]) or row.get("marketRound") is None:
                raise ValueError("Missing round provenance")
    return units


def aligned_returns(data):
    """Never bridge a missing daily sample or interpret repeated market rounds as new days."""
    prices, market, dates = [], [], []
    previous, last_date = None, None
    for row in data["observations"]:
        if last_date is not None and np.busday_count(last_date, row["date"]) > 1:
            prices, market, dates, previous = [], [], [], None
        last_date = row["date"]
        if not row["complete"]:
            prices, market, dates, previous = [], [], [], None
            continue
        if previous is not None and row["marketRound"] == previous["marketRound"]:
            continue
        if previous is not None and row["marketRound"] != previous["marketRound"]:
            prices.append(np.array(row["prices"]) / previous["prices"] - 1)
            market.append(row["market"] / previous["market"] - 1)
            dates.append(row["date"])
        previous = row
    return np.array(prices[-MAX_HISTORY:]), np.array(market[-MAX_HISTORY:]), dates[-MAX_HISTORY:]


def fit(returns, mean_shrink=0.5):
    covariance = LedoitWolf().fit(returns).covariance_ * 252
    means = returns.mean(axis=0)
    expected = ((1 - mean_shrink) * means + mean_shrink * means.mean()) * 252
    return expected, covariance


def frontier(expected, covariance, cap):
    n = len(expected)
    if not math.isfinite(cap) or cap <= 0 or cap > 1 or n * cap < 1 - TOL:
        raise ValueError("Infeasible concentration cap")
    bounds = [(0, cap)] * n
    equality = {"type": "eq", "fun": lambda w: w.sum() - 1, "jac": lambda w: np.ones(n)}
    scale = max(float(np.max(np.diag(covariance))), 1e-10)

    def solve(start, target=None):
        constraints = [equality]
        if target is not None:
            constraints.append({"type": "ineq", "fun": lambda w: float(w @ expected - target), "jac": lambda w: expected})
        result = minimize(lambda w: float(w @ covariance @ w / scale), start,
                          jac=lambda w: 2 * covariance @ w / scale, bounds=bounds,
                          constraints=constraints, method="SLSQP", options={"ftol": 1e-12, "maxiter": 500})
        w = result.x
        valid = (result.success and abs(w.sum() - 1) < TOL and min(w) >= -TOL
                 and max(w) <= cap + TOL and (target is None or w @ expected >= target - TOL))
        return w if valid else None

    minimum = solve(np.full(n, 1 / n))
    if minimum is None:
        raise ValueError("Minimum variance solver failed")
    maximum, remaining = np.zeros(n), 1.0
    for i in np.argsort(-expected, kind="stable"):
        maximum[i] = min(cap, remaining)
        remaining -= maximum[i]
    solutions, failures = [minimum], 0
    for target in np.linspace(minimum @ expected, maximum @ expected, 50)[1:]:
        w = solve(solutions[-1], target)
        if w is None:
            failures += 1
        elif not any(np.max(abs(w - old)) < TOL for old in solutions):
            solutions.append(w)
    # Retain only nondominated evaluated solutions. No interpolated allocations.
    kept = [w for w in solutions if not any(
        other @ expected >= w @ expected - TOL and other @ covariance @ other <= w @ covariance @ w + TOL
        and (other @ expected > w @ expected + TOL or other @ covariance @ other < w @ covariance @ w - TOL)
        for other in solutions)]
    return kept, failures


def buy_hold_returns(returns, weights):
    wealth = np.vstack([np.ones(len(weights)), np.cumprod(1 + returns, axis=0)]) @ weights
    return wealth[1:] / wealth[:-1] - 1


def history_metrics(daily):
    wealth = np.r_[1.0, np.cumprod(1 + daily)]
    tail_count = max(1, math.ceil(len(daily) * 0.05))
    return {"historicalReturn": float(wealth[-1] - 1),
            "maxDrawdown": float(np.max(1 - wealth / np.maximum.accumulate(wealth))),
            "dailyCvar95": float(-np.sort(daily)[:tail_count].mean()), "tailCount": tail_count}


def point(identity, weights, expected, covariance, returns, market, costs, historical_weights=None):
    variance = float(weights @ covariance @ weights)
    volatility = math.sqrt(max(0, variance))
    gross = float(weights @ expected)
    historical = buy_hold_returns(returns, weights if historical_weights is None else historical_weights)
    market_variance = float(np.var(market))
    beta = float(np.mean((historical - historical.mean()) * (market - market.mean())) / market_variance) if market_variance > 1e-16 else None
    return {"id": identity, "weights": weights.tolist(), "expectedReturn": gross,
            "netReturn": None if costs is None else gross - costs,
            "volatility": volatility, "beta": beta,
            "returnToRisk": gross / volatility if volatility > 1e-12 else None,
            "riskContributions": (weights * (covariance @ weights) / variance).tolist() if variance > 1e-16 else [0.0] * len(weights),
            **history_metrics(historical)}


def analyze(data, cap=None, amount=10000, costs=None):
    units = validate_dataset(data)
    returns, market, dates = aligned_returns(data)
    digest = hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    meta = {"schemaVersion": 1, "modelVersion": MODEL_VERSION, "snapshotId": digest,
            "source": data["source"], "basket": data["basket"], "chainId": data.get("chainId"),
            "asOf": data["asOf"], "block": data.get("block"), "assets": data["assets"],
            "sampleCount": len(returns), "missingCount": sum(not r["complete"] for r in data["observations"]),
            "confidence": "limited" if len(returns) < MAX_HISTORY else "standard",
            "historyStart": dates[0] if dates else None, "historyEnd": dates[-1] if dates else None}
    if len(returns) < MIN_HISTORY:
        return {**meta, "status": "insufficient", "reason": "At least 60 aligned daily returns are required."}
    if not math.isfinite(amount) or amount <= 0 or amount > 1e12:
        raise ValueError("Invalid investment amount")
    cap = max(0.4, 1 / len(units)) if cap is None else cap
    fee_fraction = None
    if costs is not None:
        if set(costs) != {"entryUsd", "exitUsd", "migrationUsd"} or any(not isinstance(v, (float, int)) or not math.isfinite(v) or v < 0 for v in costs.values()):
            raise ValueError("All three nonnegative cost estimates are required")
        fee_fraction = sum(costs.values()) / amount
    expected, covariance = fit(returns)
    candidates, failures = frontier(expected, covariance, cap)
    latest = next(row for row in reversed(data["observations"]) if row["complete"])
    values = units * latest["prices"]
    current = values / values.sum()
    # The historical current basket owns fixed units, unlike a candidate bought at the window start.
    first_index = next(i for i, row in enumerate(data["observations"]) if row["date"] == dates[0])
    first_prices = np.array(data["observations"][first_index]["prices"]) / (1 + returns[0])
    historical_current = units * first_prices
    historical_current /= historical_current.sum()
    make = lambda identity, w: point(identity, w, expected, covariance, returns, market, fee_fraction)
    points = [make(f"p{i}", w) for i, w in enumerate(candidates)]
    positive = [p for p in points if p["expectedReturn"] > 0 and p["returnToRisk"] is not None]
    net_positive = [p for p in points if p["netReturn"] is not None and p["netReturn"] > 0]
    current_costs = None if costs is None else (costs["entryUsd"] + costs["exitUsd"]) / amount
    return {**meta, "status": "ready", "amount": amount, "cap": cap, "costs": costs,
            "frontier": points, "current": point("current", current, expected, covariance, returns, market, current_costs, historical_current), "equal": make("equal", np.full(len(units), 1 / len(units))),
            "highlights": {"minimumRisk": min(points, key=lambda p: p["volatility"])["id"],
                           "highestReturn": max(points, key=lambda p: p["expectedReturn"])["id"],
                           "bestReturnToRisk": max(positive, key=lambda p: p["returnToRisk"])["id"] if positive else None,
                           "bestNetReturn": max(net_positive, key=lambda p: p["netReturn"])["id"] if net_positive else None},
            "solver": {"method": "SLSQP", "targets": 50, "failures": failures, "tolerance": TOL},
            "benchmark": {"symbol": "SPY", **history_metrics(market)}}


def walk_forward(data, cap=None, window=60, holding=21, mean_shrink=0.5):
    """Non-overlapping hold periods; trailing fit only, immutable units within each hold."""
    validate_dataset(data)
    returns, market, dates = aligned_returns(data)
    if window < MIN_HISTORY or holding < 1:
        raise ValueError("Invalid walk-forward windows")
    n = len(data["assets"])
    cap = max(0.4, 1 / n) if cap is None else cap
    results = []
    # Recover fixed-unit basket weights at each decision using only preceding observations.
    prices_by_day = {row["date"]: np.array(row["prices"]) for row in data["observations"] if row["complete"]}
    units = np.array([a["units"] for a in data["assets"]])
    for end in range(window, len(returns) - holding + 1, holding):
        expected, covariance = fit(returns[max(0, end - MAX_HISTORY):end], mean_shrink)
        options, _ = frontier(expected, covariance, cap)
        def score(w):
            vol = math.sqrt(max(float(w @ covariance @ w), 1e-24))
            return float(w @ expected) / vol
        chosen = max(options, key=score) if max(w @ expected for w in options) > 0 else min(options, key=lambda w: w @ covariance @ w)
        current = units * prices_by_day[dates[end - 1]]
        current /= current.sum()
        test = returns[end:end + holding]
        results.append({"trainedThrough": dates[end - 1], "testStart": dates[end], "testEnd": dates[end + holding - 1],
                        "weights": chosen.tolist(),
                        "candidate": history_metrics(buy_hold_returns(test, chosen)),
                        "current": history_metrics(buy_hold_returns(test, current)),
                        "equal": history_metrics(buy_hold_returns(test, np.full(n, 1 / n))),
                        "spy": history_metrics(market[end:end + holding])})
    return {"modelVersion": MODEL_VERSION, "source": data["source"], "meanShrink": mean_shrink, "windows": results,
            "accounting": "Gross buy-and-hold returns. Execution costs unknown; no net outperformance claim."}
