import copy
import unittest

import numpy as np

from .demo import dataset
from .model import aligned_returns, analyze, buy_hold_returns, fit, frontier, walk_forward


class AllocationTests(unittest.TestCase):
    def setUp(self):
        self.data = dataset()

    def test_deterministic_constraints_and_nondominance(self):
        result = analyze(self.data)
        self.assertEqual(result, analyze(self.data))
        self.assertEqual(result["status"], "ready")
        self.assertEqual(result["sampleCount"], 252)
        for point in result["frontier"]:
            self.assertAlmostEqual(sum(point["weights"]), 1)
            self.assertGreaterEqual(min(point["weights"]), -1e-7)
            self.assertLessEqual(max(point["weights"]), 0.4 + 1e-7)
            self.assertAlmostEqual(sum(point["riskContributions"]), 1)
            self.assertIsNone(point["netReturn"])
            for other in result["frontier"]:
                self.assertFalse(other["expectedReturn"] > point["expectedReturn"] + 1e-7
                                 and other["volatility"] < point["volatility"] - 1e-7)
        self.assertIsNone(result["highlights"]["bestNetReturn"])

    def test_costs_are_complete_and_deducted_once(self):
        costs = {"entryUsd": 10, "exitUsd": 20, "migrationUsd": 30}
        result = analyze(self.data, amount=10000, costs=costs)
        for point in result["frontier"]:
            self.assertAlmostEqual(point["expectedReturn"] - point["netReturn"], 0.006)
        self.assertAlmostEqual(result["current"]["expectedReturn"] - result["current"]["netReturn"], 0.003)
        with self.assertRaises(ValueError):
            analyze(self.data, costs={"entryUsd": 10})

    def test_insufficient_and_infeasible(self):
        self.data["observations"] = self.data["observations"][:60]
        self.assertEqual(analyze(self.data)["status"], "insufficient")
        with self.assertRaisesRegex(ValueError, "Infeasible"):
            analyze(dataset(), cap=0.2)

    def test_missing_days_reset_history_instead_of_hiding_losses(self):
        self.data["observations"][-30]["complete"] = False
        returns, _, _ = aligned_returns(self.data)
        self.assertEqual(len(returns), 28)
        self.assertEqual(analyze(self.data)["status"], "insufficient")
        data = dataset()
        del data["observations"][-30]
        self.assertEqual(len(aligned_returns(data)[0]), 28)

    def test_holiday_repeated_market_round_does_not_add_a_zero_return(self):
        data = dataset()
        data["observations"][20]["marketRound"] = data["observations"][19]["marketRound"]
        self.assertEqual(len(aligned_returns(data)[0]), 251)

    def test_current_history_uses_actual_units(self):
        result = analyze(self.data)
        first, last = self.data["observations"][0], self.data["observations"][-1]
        expected = sum(last["prices"]) / sum(first["prices"]) - 1
        self.assertAlmostEqual(result["current"]["historicalReturn"], expected)
        self.assertNotAlmostEqual(result["current"]["historicalReturn"], result["equal"]["historicalReturn"])

    def test_buy_hold_allows_weights_to_drift(self):
        returns = np.array([[1., 0.], [-.5, 0.]])
        daily = buy_hold_returns(returns, np.array([.5, .5]))
        self.assertAlmostEqual(np.prod(1 + daily), 1)

    def test_covariance_is_psd_and_constant_assets_are_finite(self):
        returns = np.full((100, 3), 0.001)
        means, covariance = fit(returns)
        self.assertGreaterEqual(np.linalg.eigvalsh(covariance).min(), -1e-12)
        points, _ = frontier(means, covariance, .4)
        self.assertTrue(np.isfinite(points).all())

    def test_all_negative_means_have_no_positive_recommendation(self):
        data = dataset()
        for i, row in enumerate(data["observations"]):
            row["prices"] = [100 * .99 ** i, 200 * .985 ** i, 300 * .995 ** i]
        result = analyze(data)
        self.assertIsNone(result["highlights"]["bestReturnToRisk"])
        self.assertTrue(all(p["expectedReturn"] < 0 for p in result["frontier"]))

    def test_invalid_data_rejected(self):
        for mutate in [lambda d: d["observations"][3]["prices"].__setitem__(0, -1),
                       lambda d: d["observations"].__setitem__(3, d["observations"][2]),
                       lambda d: d.__setitem__("basket", "../../secret"),
                       lambda d: d["assets"][0].__setitem__("units", float("nan"))]:
            data = copy.deepcopy(self.data)
            mutate(data)
            with self.assertRaises(ValueError):
                analyze(data)

    def test_walk_forward_does_not_leak_future_and_has_matched_baselines(self):
        original = walk_forward(self.data)
        changed = copy.deepcopy(self.data)
        for row in changed["observations"][61:]:
            row["prices"][0] *= 3
        modified = walk_forward(changed)
        self.assertEqual(original["windows"][0]["weights"], modified["windows"][0]["weights"])
        for window in original["windows"]:
            self.assertLess(window["trainedThrough"], window["testStart"])
            for key in ["candidate", "current", "equal", "spy"]:
                self.assertIn("maxDrawdown", window[key])


if __name__ == "__main__":
    unittest.main()
