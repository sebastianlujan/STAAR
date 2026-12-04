import copy
import json
from pathlib import Path
import unittest
import numpy as np
from model import Pool,FEE
from combined_model import curve,OUTSIDE_FEE,fit_weights
from recovery_model import (CollateralAccount,ARMS,ALLOWANCE,ORACLE_TOLERANCE,EXECUTION_GAS,
    recovery_path,marginal_charge,predicted_extra,collateral_capacity,optimize_arbitrage,
    recovery_route,simulate_recovery,split_collection_diagnostic)

OPTIMIZER_ERRORS=[]

class RecoveryTests(unittest.TestCase):
    def test_finite_capital_no_double_use_and_maturity(self):
        a=CollateralAccount(100,funding=False)
        self.assertTrue(a.reserve(60,20,20,6))
        self.assertFalse(a.reserve(60,0,0,6))
        self.assertAlmostEqual(a.advance(5),0)
        self.assertAlmostEqual(a.locked,60.1)
        self.assertAlmostEqual(a.advance(6),20)
        self.assertAlmostEqual(a.free,79.9)
        self.assertEqual(a.locked,0)
        self.assertLess(a.max_identity_residual,1e-10)

    def test_capped_charge_is_unrecovered_surplus_not_debt(self):
        a=CollateralAccount(100,funding=False)
        a.reserve(20,1000,1000,6)
        self.assertEqual(a.advance(6),20)
        self.assertEqual(a.unrecovered,980)
        self.assertEqual(a.funding_due,0)
        self.assertAlmostEqual(a.equity,79.9)

    def test_locked_interest_liability_does_not_disappear(self):
        a=CollateralAccount(100)
        self.assertTrue(a.reserve(99.9,1000,1000,48))
        a.advance(48)
        self.assertEqual(a.cash,0)
        self.assertGreater(a.funding_due,0)
        self.assertEqual(a.spendable,0)
        self.assertFalse(a.reserve(1,0,0,50))
        self.assertLess(a.equity,0)
        self.assertLess(a.max_identity_residual,1e-10)

    def test_only_booked_realized_credit_expands_cash(self):
        a=CollateralAccount(10,False)
        self.assertFalse(a.reserve(20,0,0,6))
        a.credit_realized(30)
        self.assertTrue(a.reserve(20,0,0,6))
        with self.assertRaises(ValueError):a.credit_realized(-1)
        self.assertAlmostEqual(a.cash,40)

    def test_no_zero_collateral_fresh_address_bypass(self):
        p=Pool();outside=Pool();fresh=CollateralAccount(0)
        route=recovery_route(p,outside,1,10000,100,fresh,True,True,6)
        self.assertEqual(route['first'],0)
        self.assertIsNone(recovery_route(p,outside,1,10000,100,fresh,True,True,6,open2=False))
        self.assertEqual(optimize_arbitrage(p,1,110,110,fresh,True,6)[0],0)

    def test_currency_integral_matches_numerical_marginal_cash(self):
        pool=Pool()
        for side,benchmark,amount in ((1,110,10000),(-1,90,100)):
            A,B=curve(pool,side,FEE)
            pin,pout=(1,benchmark) if side==1 else (benchmark,1)
            points=np.linspace(0,amount,100001)
            marginal=np.maximum(pout*A*B/(B+points)**2-pin*(1+ALLOWANCE+ORACLE_TOLERANCE),0)
            numerical=np.trapezoid(marginal,points)
            exact=float(marginal_charge(pool,side,amount,benchmark))
            self.assertAlmostEqual(exact,numerical,places=5)
        self.assertEqual(float(marginal_charge(pool,-1,100,110)),0)

    def test_charge_additivity_when_trades_split(self):
        for side,price,amount in ((1,110,40000),(-1,90,400)):
            p=Pool()
            total=float(marginal_charge(p,side,amount,price))
            first=float(marginal_charge(p,side,amount/2,price))
            p.swap(side,amount/2,FEE,True)
            second=float(marginal_charge(p,side,amount/2,price))
            self.assertAlmostEqual(total,first+second,places=7)

    def test_per_trade_collection_cap_is_not_split_invariant(self):
        whole=split_collection_diagnostic(125,1,1)
        split=split_collection_diagnostic(125,1,8)
        self.assertAlmostEqual(whole['raw_assessment'],split['raw_assessment'],places=7)
        self.assertLess(split['collected'],whole['collected'])
        self.assertGreater(split['net_corrector_profit'],whole['net_corrector_profit'])
        self.assertTrue(split['feasible_with_5000_initial'])

    def test_router_against_dense_grid_with_collateral_costs(self):
        for side in (-1,1):
            for ratio in (.9,1,1.1):
                for capital in (120,5000):
                    p=Pool(x=5000,y=500000*ratio);outside=Pool()
                    account=CollateralAccount(capital)
                    amount=15000 if side==1 else 150
                    route=recovery_route(p,outside,side,amount,100,account,True,True,6)
                    A1,B1=curve(p,side,FEE);A2,B2=curve(outside,side,OUTSIDE_FEE)
                    cap1=min(.1*B1,collateral_capacity(account,side,100));cap2=.1*B2
                    lo=max(0,amount-cap2);hi=min(amount,cap1)
                    points=np.linspace(lo,hi,20001)
                    other=amount-points;pout=100 if side==1 else 1
                    values=pout*(A1*points/(B1+points)+A2*other/(B2+other))
                    values-=predicted_extra(p,side,points,100,6)
                    values-=EXECUTION_GAS*((points>1e-10).astype(int)+(other>1e-10).astype(int))
                    error=max(0,float(values.max())-route['net_value'])
                    OPTIMIZER_ERRORS.append(('router',error))
                    self.assertLess(error,.10)
                    self.assertLessEqual(route['first'],cap1+1e-9)
                    single=recovery_route(p,outside,side,amount,100,account,False,True,6)
                    self.assertGreaterEqual(route['net_value']+1e-9,single['net_value'])

    def test_corrector_sizing_against_dense_grid_and_zero(self):
        for side,fair in ((1,110),(-1,90)):
            for capital in (100,5000):
                for ratio in (.99,1,1.01):
                    p=Pool();account=CollateralAccount(capital)
                    reference=fair*ratio
                    amount,value,ordinary=optimize_arbitrage(p,side,fair,reference,account,True,6)
                    top=min(ordinary,collateral_capacity(account,side,reference))
                    points=np.linspace(0,top,20001)
                    A,B=curve(p,side,FEE)
                    pin,pout=(1,fair) if side==1 else (fair,1)
                    values=pout*A*points/(B+points)-pin*points-predicted_extra(p,side,points,reference,6)
                    values-=np.where(points>1e-10,EXECUTION_GAS,0)
                    error=max(0,float(values.max())-value)
                    OPTIMIZER_ERRORS.append(('corrector',error))
                    self.assertLess(error,.10)
                    self.assertGreaterEqual(value,0)

    def test_delayed_benchmark_does_not_leak_before_maturity(self):
        weights,_=fit_weights()
        p=recovery_path(60001,days=2)
        changed=copy.deepcopy(p);changed['benchmark_noise'][2]+=.2
        _,a=simulate_recovery(p,ARMS[-1],weights,1000000)
        _,b=simulate_recovery(changed,ARMS[-1],weights,1000000)
        self.assertEqual(a[:5],b[:5])
        self.assertNotEqual(a[5:],b[5:])

    def test_complete_accounting_and_user_cost_not_double_counted(self):
        weights,_=fit_weights()
        for arm in ARMS:
            r,_=simulate_recovery(recovery_path(60002,'basis_error',days=2),arm,weights,1000000)
            self.assertLess(r['max_transfer_residual'],1e-7)
            self.assertLess(r['max_account_identity_residual'],1e-7)
            self.assertLess(r['settlement_identity_residual'],1e-7)
            self.assertEqual(r['pending_cash_after_runoff'],0)
            self.assertAlmostEqual(r['lp_return']-r['lp_excess_hodl'],.5*r['basket_terminal_return'])
            actual_extra=(r['trader_cost_bps']-r['execution_only_cost_bps'])*r['total_filled_volume']/10000
            self.assertAlmostEqual(actual_extra,r['user_settlement_charges']+r['user_settlement_gas']+r['user_funding_cost'],places=7)
            self.assertAlmostEqual(r['lp_recovered_usd'],r['user_settlement_charges']+r['corrector_settlement_charges'])

    def test_multiple_pending_flights_and_reproducibility(self):
        weights,_=fit_weights();p=recovery_path(60003,'settlement_delay',days=3)
        a=simulate_recovery(p,ARMS[-1],weights,1000000)
        b=simulate_recovery(p,ARMS[-1],weights,1000000)
        self.assertEqual(a,b)
        self.assertGreater(a[0]['user_peak_pending'],1)
        self.assertGreater(a[0]['pending_cash_at_trading_end'],0)

    @classmethod
    def tearDownClass(cls):
        target=Path(__file__).resolve().parent/'results'/'recovery'
        target.mkdir(parents=True,exist_ok=True)
        summary={kind:max(error for k,error in OPTIMIZER_ERRORS if k==kind) for kind in ('router','corrector')}
        (target/'optimizer_validation.json').write_text(json.dumps({'dense_points':20001,'cases':len(OPTIMIZER_ERRORS),'max_observed_objective_shortfall_usd':summary,'claim':'observed error on tested snapshots, not a global bound'},indent=2)+'\n')

if __name__=='__main__':unittest.main()
