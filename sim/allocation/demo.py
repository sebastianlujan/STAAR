"""Deterministic synthetic fixture; never used as a live-data fallback."""
from datetime import date, timedelta
import numpy as np


def dataset():
    rng = np.random.default_rng(731)
    assets = [{"token": f"0x{0xa01 + i:040x}", "symbol": symbol, "units": 1.0,
               "feed": "synthetic"} for i, symbol in enumerate(["QQQ", "NVDA", "TSLA"])]
    prices = np.array([500., 150., 250.])
    market, day, observations = 600., date(2025, 12, 1), []
    for i in range(253):
        while day.weekday() > 4:
            day += timedelta(days=1)
        observations.append({"date": day.isoformat(), "prices": prices.tolist(), "market": market,
                             "rounds": [str(i + 1)] * 3, "marketRound": str(i + 1), "complete": True})
        common = rng.normal(0.00035, 0.009)
        prices *= np.exp(np.array([1.1, 1.6, 1.7]) * common + rng.normal(0, [0.006, 0.017, 0.022]))
        market *= np.exp(common)
        day += timedelta(days=1)
    return {"schemaVersion": 1, "source": "demo", "basket": "0x0000000000000000000000000000000000000b01",
            "chainId": None, "asOf": observations[-1]["date"] + "T21:05:00Z", "block": None,
            "assets": assets, "marketFeed": "synthetic-SPY", "observations": observations}
