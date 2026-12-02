"""Model parity fixture: a deterministic synthetic price path graded by risk.py, which UnitParity replays through
StarrRiskOracle and checks within 1% (sigma, betas) and exactly (notch).

Run `python3 sim/parity.py` from the repository root after changing risk.py or the path below; it rewrites
contracts/test/fixtures/parity.json, and test_parity.py fails until the committed file matches.
"""

import json
import math
import pathlib
import random
import re

import risk

FIXTURE = pathlib.Path(__file__).resolve().parents[1] / 'contracts/test/fixtures/parity.json'
DAYS = 60  # grid days, so 59 returns: past the oracle's 30-sample rule
SEED = 23
MARKET_SIGMA = 0.01  # daily
# Leg: (true beta, daily idiosyncratic sigma, units in the basket)
LEGS = {'QQQ': (1.1, 0.006, 3), 'NVDA': (1.8, 0.02, 1), 'TSLA': (1.5, 0.025, 2)}


def normal(rng):
    """Approximate standard normal, the Irwin-Hall sum of 12 uniforms minus 6; random() is the stable part."""
    return sum(rng.random() for _ in range(12)) - 6


def answers():
    """8-decimal feed answers per series, starting at 100, from one-factor log returns r = beta rM + e."""
    rng = random.Random(SEED)
    rm = [MARKET_SIGMA * normal(rng) for _ in range(DAYS - 1)]
    returns = {'market': rm, **{name: [b * r + s * normal(rng) for r in rm] for name, (b, s, _) in LEGS.items()}}
    out = {}
    for name, rs in returns.items():
        log_price = [0.0]
        for r in rs:
            log_price.append(log_price[-1] + r)
        out[name] = [round(100e8 * math.exp(x)) for x in log_price]
    return out


def wad(x):
    """WAD integer rounded to 1e9 wei, so a last-ulp libm difference between machines cannot change the file."""
    return round(x * 1e9) * 10**9


def fixture():
    """The fixture JSON text: the path, the units, and the expected sigma, betas and notch."""
    a = answers()
    market, legs = risk.Series(), {name: risk.Series() for name in LEGS}
    for t in range(DAYS):
        risk.sample(market, legs, {name: prices[t] / 1e8 for name, prices in a.items()})
    sigma, beta, notch = risk.grade(market, legs, {name: units for name, (_, _, units) in LEGS.items()})
    var_m = market.moments()[0]
    doc = {
        'lambda': wad(risk.LAMBDA),
        'legs': list(LEGS),
        'units': [units for _, _, units in LEGS.values()],
        'market': a['market'],
        'answers': [a[name] for name in LEGS],
        'sigma': wad(sigma),
        'beta': wad(beta),
        'legBetas': [wad(risk.split(*legs[name].moments(), var_m)[0]) for name in LEGS],
        'notch': notch,
    }
    return re.sub(r'\[([^\[\]]*)\]', lambda m: '[' + ' '.join(m[1].split()) + ']', json.dumps(doc, indent=2)) + '\n'


if __name__ == '__main__':
    FIXTURE.write_text(fixture())
    print(f'wrote {FIXTURE}')
