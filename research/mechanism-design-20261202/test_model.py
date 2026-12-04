import math
import unittest
import numpy as np
from model import Pool, Policy, FEE, TVL, P0, make_path, simulate, charge_integral, policy_fee, tail_loss

class AccountingTests(unittest.TestCase):
    def test_swap_conservation(self):
        for seated in (False, True):
            for side in (-1, 1):
                pool = Pool()
                before = pool.x*P0 + pool.y
                amount = 100 if side == -1 else 10000
                out, fx, fy = pool.swap(side, amount, FEE, seated)
                trader = out - amount*P0 if side == -1 else out*P0 - amount
                self.assertAlmostEqual(pool.x*P0+pool.y-before+trader+fx*P0+fy, 0, places=8)

    def test_arb_optimum_both_directions_and_fee_owners(self):
        for seated in (False, True):
            for side, price in ((1, 110), (-1, 90)):
                pool = Pool()
                amount = pool.arb_input(side, price, FEE, seated)
                def profit(a):
                    out = pool.quote(side, a, FEE, seated)
                    return out*price-a if side == 1 else out-a*price
                self.assertGreater(amount, 0)
                for perturbation in (0.99, 1.01, 0.5, 1.5):
                    self.assertGreater(profit(amount), profit(amount*perturbation))
                eps = amount*1e-5
                self.assertAlmostEqual((profit(amount+eps)-profit(amount-eps))/(2*eps), 0, places=6)

    def test_round_trip_cannot_generate_profit_without_news(self):
        for seated in (False, True):
            pool = Pool()
            base, _, _ = pool.swap(1, 10000, FEE, seated)
            quote, _, _ = pool.swap(-1, base, FEE, seated)
            self.assertLess(quote, 10000)

    def test_fee_skew_sign_and_bounds(self):
        pool = Pool(x=10000, y=250000)
        policy = Policy('skew', adaptive=True, vol_a=0, skew=.01)
        buy = policy_fee(policy, pool, 1, 100, .01, 0)
        sell = policy_fee(policy, pool, -1, 100, .01, 0)
        self.assertLess(buy, sell)
        self.assertGreaterEqual(buy, .0001)
        self.assertLessEqual(sell, .005)

    def test_marginal_charge_is_additive_when_trade_split(self):
        pool = Pool()
        price = 120
        amount = 20000
        total, _ = charge_integral(pool, 1, amount, price, FEE, .0002)
        first, _ = charge_integral(pool, 1, amount/2, price, FEE, .0002)
        pool.swap(1, amount/2, FEE, True)
        second, _ = charge_integral(pool, 1, amount/2, price, FEE, .0002)
        self.assertAlmostEqual(total, first+second, places=7)

    def test_charge_integral_remains_additive_across_allowance_kink(self):
        for side, price, amount in ((1, 102, 20000), (-1, 98, 200)):
            pool = Pool()
            total, _ = charge_integral(pool, side, amount, price, FEE, .0002)
            first, _ = charge_integral(pool, side, amount/2, price, FEE, .0002)
            pool.swap(side, amount/2, FEE, True)
            second, _ = charge_integral(pool, side, amount/2, price, FEE, .0002)
            self.assertAlmostEqual(total, first+second, places=7)

    def test_no_clawback_on_inventory_worsening_trade(self):
        charge, _ = charge_integral(Pool(), -1, 100, 120, FEE, .0002)
        self.assertEqual(charge, 0)

    def test_simulation_determinism_full_ledger_and_bond_cap(self):
        path = make_path(7, 'thin_bond', days=2)
        policy = Policy('bro', bro=True)
        result = simulate(path, policy)
        self.assertEqual(result, simulate(path, policy))
        self.assertLess(result['max_accounting_residual'], 1e-7)
        self.assertLessEqual(result['reconciliation_usd'], result['bond_notional_sum']+1e-8)
        self.assertAlmostEqual(result['bidder_pnl'], result['fee_claim_terminal_usd']-result['rent_usd']-result['operating_cost'])

    def test_rent_is_zero_sum(self):
        path = make_path(12, days=2)
        policy = Policy('seated')
        a, b = simulate(path, policy, 0), simulate(path, policy, 100)
        self.assertAlmostEqual(b['lp_return']-a['lp_return'], 200/TVL)
        self.assertAlmostEqual(b['bidder_pnl']-a['bidder_pnl'], -200)
        self.assertAlmostEqual(a['aggregate_lp_bidder_excess'], b['aggregate_lp_bidder_excess'])

    def test_tail_count_and_loss_sign(self):
        tail, count = tail_loss(np.arange(-.1,.1,.001))
        self.assertEqual(count, 10)
        self.assertGreater(tail, 0)

    def test_market_randomness_is_policy_independent(self):
        a, b = make_path(100), make_path(100)
        for key in ('prices','notionals','sides','tolerance','settle_noise'):
            np.testing.assert_array_equal(a[key], b[key])

if __name__ == '__main__':
    unittest.main()
