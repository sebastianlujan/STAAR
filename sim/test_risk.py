import json
import math
import pathlib
import re
import unittest

import lvr
import risk
from risk import Risk, Series

ROOT = pathlib.Path(__file__).resolve().parents[1]
MON = 20_500  # a Monday, as in the oracle unit tests
C = math.log(1.05)


def path(returns, start=100.0):
    """Prices compounding the given log returns."""
    prices = [start]
    for r in returns:
        prices.append(prices[-1] * math.exp(r))
    return prices


def replay(market, **legs):
    """Samples one grid day per market price; a leg price of None means no round yet."""
    m, series = Series(), {name: Series() for name in legs}
    for t, price in enumerate(market):
        risk.sample(m, series, {'market': price, **{name: p[t] for name, p in legs.items()}})
    return m, series


class ParamsTest(unittest.TestCase):
    def test_params_are_the_ones_the_deploy_uses(self):
        deploy = (ROOT / 'contracts/script/Deploy.sol').read_text()
        lam, hysteresis, seed_days, *_ = re.search(r'_o = IStarrRiskOracle\.Params\(([^)]*)\)', deploy)[1].split(', ')
        self.assertEqual(float(lam) / 1e18, risk.LAMBDA)
        self.assertEqual(int(hysteresis), risk.HYSTERESIS)
        self.assertEqual(int(seed_days), risk.SEED_DAYS)
        oracle = (ROOT / 'contracts/src/contracts/StarrRiskOracle.sol').read_text()
        self.assertEqual(int(re.search(r'_MIN_SAMPLES = (\d+);', oracle)[1]), risk.MIN_SAMPLES)
        # Oracle keys in params.json would override the defaults in Deploy._loadParams
        self.assertNotIn('oracle', json.loads((lvr.OUT / 'params.json').read_text()))


class GridTest(unittest.TestCase):
    def test_weekday_from_moves_a_weekend_to_monday(self):
        self.assertEqual(risk.weekday_from(MON), MON)
        self.assertEqual(risk.weekday_from(MON + 4), MON + 4)  # Friday
        self.assertEqual(risk.weekday_from(MON + 5), MON + 7)  # Saturday
        self.assertEqual(risk.weekday_from(MON + 6), MON + 7)  # Sunday

    def test_next_day_starts_seed_days_back_and_waits_for_the_grid_time(self):
        self.assertEqual(risk.grid_time(MON), MON * 86_400 + 75_900)
        self.assertEqual(risk.next_day(0, risk.grid_time(MON + 150)), MON)
        self.assertEqual(risk.next_day(MON + 4, risk.grid_time(MON + 7)), MON + 7)
        self.assertIsNone(risk.next_day(MON + 4, risk.grid_time(MON + 7) - 1))


class MomentsTest(unittest.TestCase):
    def test_log_return_counts_shocks_after_first_sample(self):
        self.assertIsNone(risk.log_return(0.0, 100.0))
        self.assertAlmostEqual(risk.log_return(100.0, 105.0), C)
        self.assertAlmostEqual(risk.log_return(100.0, 200.0), math.log(2))
        self.assertAlmostEqual(risk.log_return(100.0, 100.0 * math.exp(-0.5)), -0.5)

    def test_two_returns_by_hand(self):
        # rM = 0.01, -0.02 and r = 0.02, -0.03, lambda 0.97: raw varM = 0.97 * 0.03e-4 + 0.03 * 4e-4 = 1.491e-5,
        # raw var 3.864e-5, raw cov 2.382e-5, and both are divided by 1 - 0.97^2 = 0.0591
        m, legs = replay(path([0.01, -0.02]), a=path([0.02, -0.03]))
        a = legs['a']
        self.assertEqual((m.n, a.n), (2, 2))
        self.assertAlmostEqual(m.var, 1.491e-5, places=15)
        self.assertAlmostEqual(a.var, 3.864e-5, places=15)
        self.assertAlmostEqual(a.cov, 2.382e-5, places=15)
        var, cov = a.moments()
        self.assertAlmostEqual(var, 3.864e-5 / 0.0591, places=15)
        self.assertAlmostEqual(m.moments()[0], 1.491e-5 / 0.0591, places=15)
        beta, idio = risk.split(var, cov, m.moments()[0])
        self.assertAlmostEqual(beta, 2382 / 1491, places=12)
        self.assertAlmostEqual(idio, (3.864e-5 - 2.382e-5**2 / 1.491e-5) / 0.0591, places=15)

    def test_bias_correction_recovers_a_constant_size_return_for_any_count(self):
        for n in (1, 2, 29, 120):
            m, legs = replay(path([C * (-1) ** t for t in range(n)]), a=path([C * (-1) ** t for t in range(n)]))
            var, cov = legs['a'].moments()
            beta, idio = risk.split(var, cov, m.moments()[0])
            self.assertAlmostEqual(var / C**2, 1, places=12)
            self.assertAlmostEqual(beta, 1, places=12)
            self.assertAlmostEqual(idio, 0, places=15)

    def test_a_large_leg_return_counts_both_series(self):
        m, legs = replay([100.0, 105.0], a=[100.0, 200.0])
        self.assertEqual((m.n, legs['a'].n, legs['a'].last), (1, 1, 200.0))
        self.assertAlmostEqual(m.moments()[0], C**2)
        self.assertAlmostEqual(legs['a'].moments()[0], math.log(2)**2)

    def test_a_large_market_return_counts_every_joint_sample(self):
        m, legs = replay([100.0, 200.0], a=[100.0, 105.0])
        self.assertEqual((m.n, m.last, legs['a'].n, legs['a'].last), (1, 200.0, 1, 105.0))

    def test_a_leg_without_a_round_is_skipped(self):
        _, legs = replay([100.0, 105.0, 110.0], a=[None, 100.0, 105.0])
        self.assertEqual(legs['a'].n, 1)

    def test_split_floors_the_idiosyncratic_part_and_handles_a_flat_market(self):
        self.assertEqual(risk.split(1e-4, 1e-4, 5e-5), (2.0, 0.0))
        self.assertEqual(risk.split(5e-3, 0.0, 0.0), (0.0, 5e-3))


class BasketTest(unittest.TestCase):
    def setUp(self):
        # One counted return each (weight 0.03), so the corrected moments are the raw ones over 0.03
        self.market = Series(last=1.0, var=0.03 * 1e-4, n=1)
        self.legs = {
            'a': Series(last=100.0, var=0.03 * 4e-4, cov=0.03 * 1.5e-4, n=1),  # beta 1.5, idio 1.75e-4
            'b': Series(last=50.0, var=0.03 * 1e-4, cov=0.03 * 0.5e-4, n=1),  # beta 0.5, idio 0.75e-4
        }

    def test_single_index_sigma_by_hand(self):
        # Equal values give w = 0.5 each: beta 1, sigma^2 = 252 * (1e-4 + 0.25 * 1.75e-4 + 0.25 * 0.75e-4)
        sigma, beta = risk.basket_sigma(self.market, self.legs, {'a': 1, 'b': 2})
        self.assertAlmostEqual(beta, 1.0, places=12)
        self.assertAlmostEqual(sigma, math.sqrt(252 * 1.625e-4), places=12)

    def test_a_single_leg_has_its_own_volatility(self):
        sigma, beta = risk.basket_sigma(self.market, self.legs, {'a': 3})
        self.assertAlmostEqual(sigma, math.sqrt(252 * 4e-4), places=12)
        self.assertAlmostEqual(beta, 1.5, places=12)

    def test_an_unregistered_leg_weighs_nothing(self):
        alone = risk.basket_sigma(self.market, self.legs, {'a': 1})
        self.assertEqual(risk.basket_sigma(self.market, self.legs, {'a': 1, 'ghost': 5}), alone)
        self.assertEqual(risk.basket_sigma(self.market, {}, {'ghost': 5}), (0.0, 0.0))


class GradeTest(unittest.TestCase):
    def test_band_edges_belong_to_the_higher_band(self):
        for sigma, notch in ((0.0, 1), (0.12 - 1e-12, 1), (0.12, 4), (0.2 - 1e-12, 4), (0.2, 7), (0.3, 10), (5, 10)):
            self.assertEqual(risk.notch_of(sigma, 0), notch)

    def test_the_adjustment_and_the_notch_are_clamped(self):
        self.assertEqual(risk.notch_of(0.5, 5), 11)
        self.assertEqual(risk.notch_of(0.01, -5), 0)
        self.assertEqual(risk.notch_of(0.12, 1), 5)
        self.assertEqual(risk.notch_of(0.12, -1), 3)

    def test_a_short_history_adds_one_notch(self):
        self.assertEqual(risk.adjustment({'a': Series(n=30), 'b': Series(n=29)}, ['a', 'b']), 1)
        self.assertEqual(risk.adjustment({'a': Series(n=30)}, ['a']), 0)
        self.assertEqual(risk.adjustment({}, ['ghost']), 1)
        market, legs = Series(last=1.0, var=0.03 * 1e-4, n=1), {'a': Series(last=1.0, var=(1 - 0.97**29) * 4e-4, n=29)}
        self.assertEqual(risk.grade(market, legs, {'a': 1})[2], 11)  # sqrt(252 * 4e-4) = 31.7% is D, plus one


class HysteresisTest(unittest.TestCase):
    H = risk.HYSTERESIS

    def test_a_first_or_worse_notch_applies_at_once(self):
        self.assertEqual(risk.store(Risk(), 2, 100), Risk(2))
        self.assertEqual(risk.store(Risk(5, 2, 100), 7, 200), Risk(7))
        self.assertEqual(risk.store(Risk(5, 2, 100), 5, 200), Risk(5))

    def test_a_better_notch_waits_the_full_hysteresis(self):
        pending = risk.store(Risk(5), 2, 1_000)
        self.assertEqual(pending, Risk(5, 2, 1_000))
        self.assertEqual(risk.store(pending, 2, 1_000 + self.H - 1), Risk(5, 2, 1_000))
        self.assertEqual(risk.store(pending, 2, 1_000 + self.H), Risk(2))

    def test_the_worst_candidate_since_the_upgrade_started_applies(self):
        pending = risk.store(risk.store(Risk(8), 2, 1_000), 5, 2_000)
        self.assertEqual(pending, Risk(8, 5, 1_000))
        self.assertEqual(risk.store(pending, 3, 1_000 + self.H), Risk(5))


if __name__ == '__main__':
    unittest.main()
