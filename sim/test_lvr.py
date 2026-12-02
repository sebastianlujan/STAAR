import json
import math
import unittest

import lvr

FRI, MON, TUE = 20_784, 20_787, 20_788  # 2026-11-27, 2026-11-30, 2026-12-01


class GridTest(unittest.TestCase):
    def test_close_at_picks_the_last_round_at_or_before_the_time(self):
        rounds = [[1, 10, 100], [2, 11, 200], [3, 12, 200], [4, 13, 300]]
        self.assertIsNone(lvr.close_at(rounds, 99))
        self.assertEqual(lvr.close_at(rounds, 100)[0], 1)
        self.assertEqual(lvr.close_at(rounds, 250)[0], 3)
        self.assertEqual(lvr.close_at(rounds, 10**9)[0], 4)

    def test_daily_closes_skip_weekends_and_market_holidays(self):
        t = lvr.grid_time
        rounds = {
            # No SPY round between Friday's and Monday's grid times, so Monday is a holiday
            'SPY': [[1, 100, t(FRI) - 10], [2, 102, t(MON) + 5]],
            'LEG': [[1, 50, t(FRI) - 20], [2, 51, t(MON) - 1], [3, 52, t(TUE) - 1]],
        }
        self.assertEqual(lvr.daily_closes(rounds, TUE), {'SPY': [100, 102], 'LEG': [50, 52]})


class VolatilityTest(unittest.TestCase):
    def test_ann_vol_of_a_known_series(self):
        prices = [100 * math.exp(0.01 * (i % 2)) for i in range(21)]
        self.assertAlmostEqual(lvr.ann_vol(prices), 0.01 * math.sqrt(252), places=12)

    def test_ann_vol_drops_bad_data(self):
        prices = [100 * math.exp(0.01 * (i % 2)) for i in range(21)]
        self.assertAlmostEqual(lvr.ann_vol([1e12] + prices), 0.01 * math.sqrt(252), places=12)


class ModelTest(unittest.TestCase):
    def test_base_notches_sit_at_band_midpoints(self):
        sigmas = lvr.notch_sigmas(0.6)
        self.assertEqual(len(sigmas), 12)
        self.assertEqual(sigmas, sorted(sigmas))
        for n, mid in ((1, 0.06), (4, 0.16), (7, 0.25), (10, 0.45)):
            self.assertAlmostEqual(sigmas[n], mid)

    def test_analytic_lvr_matches_the_monte_carlo(self):
        for sigma in (0.25, 0.45):
            self.assertAlmostEqual(lvr.mc_lvr(sigma) / lvr.lvr(sigma), 1, delta=0.1)

    def test_fees_are_break_even_clamped_and_non_decreasing(self):
        self.assertEqual(lvr.fee_schedule([0.25]), [310])  # 0.25^2 / 8 / (0.1 * 252) = 310 pips
        self.assertEqual(lvr.fee_schedule([0.0, 0.5, 0.3, 100.0]), [100, 1240, 1240, 999_998])

    def test_min_rent_is_the_fee_income_at_the_reference_volume(self):
        self.assertEqual(lvr.min_rents([100, 310]), [10_000_000, 31_000_000])  # 10 and 31 USDG


class ParamsTest(unittest.TestCase):
    def assert_deployable(self, doc):
        """What Deploy._loadParams, StarrHook and StarrSeatAuction accept."""
        fees, rents = doc['hook']['feeByNotch'], doc['auction']['minRent']
        self.assertEqual(doc['version'], 1)
        for values in (fees, rents):
            self.assertEqual(len(values), 12)
            self.assertTrue(all(type(v) is int and v >= 0 for v in values))
            self.assertEqual(values, sorted(values))
        self.assertLessEqual(fees[-1], 999_998)
        self.assertGreater(rents[0], 0)

    def test_params_json_has_the_deploy_shape(self):
        fees = lvr.fee_schedule(lvr.notch_sigmas(0.6))
        doc = json.loads(lvr.params_json(fees, lvr.min_rents(fees), {}))
        self.assert_deployable(doc)
        self.assertNotIn('oracle', doc)

    def test_committed_params_are_deployable_and_consistent(self):
        doc = json.loads((lvr.OUT / 'params.json').read_text())
        self.assert_deployable(doc)
        model = doc['model']
        self.assertEqual(doc['hook']['feeByNotch'], lvr.fee_schedule(lvr.notch_sigmas(model['dBandCap'])))
        self.assertEqual(doc['auction']['minRent'], lvr.min_rents(doc['hook']['feeByNotch'], model['vRefUsdPerDay']))


if __name__ == '__main__':
    unittest.main()
