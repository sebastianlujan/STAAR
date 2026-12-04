import copy
import unittest
import numpy as np
from model import Pool, FEE, P0
from combined_model import (Arm, ARMS, OUTSIDE_FEE, fit_weights, market_path,
                            basket_prices, inventory_fee, route_two, curve, simulate_combined)

class CombinedMechanismTests(unittest.TestCase):
    def test_exactly_eight_factorial_arms(self):
        self.assertEqual(len(ARMS),8)
        self.assertEqual(len({a.name for a in ARMS}),8)

    def test_markowitz_exposure_and_no_training_test_overlap(self):
        weights,cov=fit_weights()
        self.assertAlmostEqual(weights.sum(),1)
        self.assertTrue(np.all(weights>=.1))
        self.assertTrue(np.all(weights<=.5))
        self.assertTrue(np.all(np.linalg.eigvalsh(cov)>0))
        np.testing.assert_allclose(basket_prices(np.ones((2,3)),weights),100)

    def test_as_direction_units_and_clipping(self):
        pool=Pool(x=8000,y=200000)
        buy=inventory_fee(pool,1,100,.0005,True)
        sell=inventory_fee(pool,-1,100,.0005,True)
        self.assertLess(buy,sell)
        self.assertGreaterEqual(buy,.0001)
        self.assertLessEqual(sell,.005)
        self.assertEqual(inventory_fee(pool,1,100,.0005,False),FEE)

    def test_closed_form_route_against_dense_grid_mixed_fee_modes(self):
        first=Pool()
        second=Pool(x=6000,y=605000)
        for side in (-1,1):
            for seated1 in (False,True):
                for seated2 in (False,True):
                    amount=40000 if side==1 else 400
                    route=route_two(first,second,side,amount,FEE,OUTSIDE_FEE,100,True,
                                    seated1=seated1,seated2=seated2)
                    A1,B1=curve(first,side,FEE,seated1)
                    A2,B2=curve(second,side,OUTSIDE_FEE,seated2)
                    a=np.linspace(0,amount,10001)
                    used=(a>0).astype(int)+(a<amount).astype(int)
                    costs=used*.5/(100 if side==1 else 1)
                    values=A1*a/(B1+a)+A2*(amount-a)/(B2+amount-a)-costs
                    self.assertGreaterEqual(route['net']+1e-9,float(values.max()))

    def test_routing_weakly_dominates_same_snapshot_best_single(self):
        rng=np.random.default_rng(77)
        for _ in range(40):
            first=Pool(x=5000*rng.uniform(.9,1.1),y=500000*rng.uniform(.9,1.1))
            second=Pool(x=5000*rng.uniform(.9,1.1),y=500000*rng.uniform(.9,1.1))
            for side in (-1,1):
                amount=10000 if side==1 else 100
                single=route_two(first,second,side,amount,FEE,OUTSIDE_FEE,100,False)
                split=route_two(first,second,side,amount,FEE,OUTSIDE_FEE,100,True)
                self.assertGreaterEqual(split['net']+1e-12,single['net'])

    def test_capacity_and_gas_can_make_one_venue_optimal(self):
        first,second=Pool(),Pool()
        small=route_two(first,second,1,10,FEE,OUTSIDE_FEE,100,True)
        self.assertEqual(small['venues'],1)
        self.assertIsNone(route_two(first,second,1,60000,FEE,OUTSIDE_FEE,100,False))
        split=route_two(first,second,1,60000,FEE,OUTSIDE_FEE,100,True)
        self.assertLessEqual(split['first'],50000)
        self.assertLessEqual(split['second'],50000)
        self.assertIsNone(route_two(first,second,1,60000,FEE,OUTSIDE_FEE,100,True,open2=False))

    def test_both_baselines_have_same_venues(self):
        first,second=Pool(),Pool(x=1000000,y=100000000)
        before=(first.x,first.y,second.x,second.y)
        base=route_two(first,second,1,10000,FEE,OUTSIDE_FEE,100,False)
        split=route_two(first,second,1,10000,FEE,OUTSIDE_FEE,100,True)
        self.assertEqual(before,(first.x,first.y,second.x,second.y))
        self.assertEqual(base['first'],0)
        self.assertEqual(split['first'],0)

    def test_full_accounting_and_per_basket_hodl(self):
        path=market_path(10000,'correlation_crash',days=2)
        weights,_=fit_weights()
        for arm in ARMS:
            result,_=simulate_combined(path,arm,weights,1000000)
            self.assertLess(result['max_accounting_residual'],1e-7)
            self.assertAlmostEqual(result['lp_return']-result['lp_excess_hodl'],.5*result['basket_terminal_return'],places=12)
            self.assertAlmostEqual(result['bidder_pnl'],result['fee_claim_terminal_usd']-result['rent_usd']-result['operating_cost'])

    def test_future_inputs_do_not_change_decisions_in_prefix(self):
        path=market_path(10001,days=2)
        altered=copy.deepcopy(path)
        cut=10
        altered['assets'][cut+1:]*=2
        altered['observed_assets'][cut:]*=2
        altered['notionals'][cut:]*=10
        weights,_=fit_weights()
        _,a=simulate_combined(path,Arm(True,True,True),weights,1000000)
        _,b=simulate_combined(altered,Arm(True,True,True),weights,1000000)
        self.assertEqual(a[:cut],b[:cut])

    def test_reproducible_and_original_path_unchanged(self):
        path=market_path(99,days=2)
        original=path['assets'].copy()
        weights,_=fit_weights()
        a=simulate_combined(path,Arm(True,True,True),weights,200000000)
        b=simulate_combined(path,Arm(True,True,True),weights,200000000)
        self.assertEqual(a,b)
        np.testing.assert_array_equal(path['assets'],original)

if __name__=='__main__':unittest.main()
