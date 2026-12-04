"""Factorial basket, inventory-fee and finite-venue routing experiment.

This module is a new synthetic experiment. It does not modify the original study.
"""
from dataclasses import dataclass
import math
import numpy as np
from model import Pool, TVL, P0, FEE, RENT_DAY, STEPS_DAY, tail_loss

AS_GAMMA = 100.0
AS_HORIZON = 1.0  # synthetic sessions; variance is return variance/session
FEE_MIN, FEE_MAX = .0001, .005
OUTSIDE_FEE = .0004
GAS_PER_VENUE = .5
ARB_GAS = .5
CASH_WEIGHT = .2
ASSETS_VOL = np.array([.2631, .5963, .5406])
CORR = np.array([[1,.65,.60],[.65,1,.55],[.60,.55,1]])


@dataclass(frozen=True)
class Arm:
    markowitz: bool
    avellaneda: bool
    minkowski: bool

    @property
    def name(self):
        return ''.join(label for label,active in zip('MAK',(self.markowitz,self.avellaneda,self.minkowski)) if active) or 'baseline'


ARMS = tuple(Arm(m,a,k) for m in (False,True) for a in (False,True) for k in (False,True))


def fit_weights():
    """Training data only: shrinkage covariance, bounded 5% initial-weight grid."""
    cov = CORR*np.outer(ASSETS_VOL,ASSETS_VOL)/252
    rng = np.random.default_rng(20261202)
    train = rng.multivariate_normal(-.5*np.diag(cov),cov,252)
    sample = np.cov(np.expm1(train),rowvar=False)
    shrunk = .65*sample+.35*np.diag(np.diag(sample))
    grid=np.array([[a/20,b/20,(20-a-b)/20] for a in range(2,11) for b in range(2,11) if 2<=20-a-b<=10])
    objective=np.einsum('ij,jk,ik->i',grid,shrunk,grid)
    return grid[np.argmin(objective)], shrunk


def market_path(seed, scenario='normal', days=30):
    """All arms share these underlying asset innovations and potential orders."""
    rng=np.random.default_rng(seed)
    n=days*STEPS_DAY
    z=rng.standard_normal((n,3))
    corr=CORR if scenario!='correlation_crash' else np.full((3,3),.9)+np.eye(3)*.1
    covariance=corr*np.outer(ASSETS_VOL,ASSETS_VOL)/(252*STEPS_DAY)
    logs=z @ np.linalg.cholesky(covariance).T-.5*np.diag(covariance)
    if scenario=='correlation_crash':
        logs[n//2]+=np.log([.85,.70,.65])
    assets=np.exp(np.vstack([np.zeros(3),np.cumsum(logs,axis=0)]))
    observed=assets[1:].copy()
    age_hours=np.zeros(n)
    outside_open=np.ones(n,dtype=bool)
    if scenario=='closure':
        start=n//3
        stop=start+2*STEPS_DAY
        observed[start:stop]=assets[start]
        age_hours[start:stop]=np.arange(1,stop-start+1)*24/STEPS_DAY
        outside_open[start:stop]=False
    notionals=rng.lognormal(-.5*.5**2,.5,n)*100000/STEPS_DAY
    sides=rng.choice([-1,1],n)
    tolerance=rng.exponential(.012,n)
    if scenario=='elastic':tolerance*=.1
    return dict(seed=seed,scenario=scenario,days=days,assets=assets,observed_assets=observed,
                age_hours=age_hours,outside_open=outside_open,notionals=notionals,sides=sides,tolerance=tolerance)


def basket_prices(asset_relatives, weights):
    return P0*(CASH_WEIGHT+(1-CASH_WEIGHT)*(asset_relatives @ weights))


def inventory_fee(pool,side,observed,lagged_variance,enabled):
    if not enabled:return FEE
    exposure=pool.x*observed/(pool.x*observed+pool.y)-.5
    delta=AS_GAMMA*exposure*max(lagged_variance,0)*AS_HORIZON
    return min(FEE_MAX,max(FEE_MIN,FEE-side*delta))


def curve(pool,side,fee,seated=True):
    """g(a)=A*a/(B+a); mixed fee modes are supported for validation."""
    rin,rout=(pool.y,pool.x) if side==1 else (pool.x,pool.y)
    return ((1-fee)*rout,rin) if seated else (rout,rin/(1-fee))


def route_two(pool1,pool2,side,amount,fee1,fee2,observed,split,
              open1=True,open2=True,gas=GAS_PER_VENUE,cap_fraction=.1,
              seated1=True,seated2=True):
    """Exact optimum across the active subsets of two concave CP curves.

    Gas is quote currency, converted to output units with the observable reference.
    The split candidate equalizes marginal output, then respects current capacity.
    """
    if amount<=0:return None
    A1,B1=curve(pool1,side,fee1,seated1)
    A2,B2=curve(pool2,side,fee2,seated2)
    rin1=pool1.y if side==1 else pool1.x
    rin2=pool2.y if side==1 else pool2.x
    cap1=cap_fraction*rin1 if open1 else 0.0
    cap2=cap_fraction*rin2 if open2 else 0.0
    candidates=[]
    if amount<=cap1:candidates.append(amount)
    if amount<=cap2:candidates.append(0.0)
    if split and cap1>0 and cap2>0 and amount<=cap1+cap2:
        c1,c2=math.sqrt(A1*B1),math.sqrt(A2*B2)
        root=(c1*(B2+amount)-c2*B1)/(c1+c2)
        candidates.append(min(min(cap1,amount),max(max(0,amount-cap2),root)))
    if not candidates:return None
    gas_output=gas/observed if side==1 else gas
    best=None
    for first in candidates:
        second=amount-first
        active=int(first>1e-10)+int(second>1e-10)
        gross=A1*first/(B1+first)+A2*second/(B2+second)
        net=gross-active*gas_output
        candidate=dict(first=first,second=second,gross=gross,net=net,gas=active*gas,venues=active)
        if best is None or net>best['net']:best=candidate
    return best


def simulate_combined(path,arm,weights_markowitz,outside_tvl,initial_covariance=None):
    weights=weights_markowitz if arm.markowitz else np.ones(3)/3
    prices=basket_prices(path['assets'],weights)
    observed=basket_prices(path['observed_assets'],weights)
    pool=Pool()
    outside=Pool(x=outside_tvl/(2*P0),y=outside_tvl/2)
    sx=sy=ox=oy=0.0
    arb_profit=arb_gas=retail_gas=retail_cost=0.0
    starr_volume=outside_volume=filled_volume=potential_volume=0.0
    fill_count=starr_count=split_count=feasible_count=0
    shadow_gain=shadow_notional=0.0
    offered_cost=offered_notional=0.0
    max_residual=0.0
    fees_at_trade=0.0
    rent=RENT_DAY*path['days']
    operations=3*path['days']
    equity=[TVL]
    deviations=[]
    fee_rates=[]
    risk_cov=fit_weights()[1] if initial_covariance is None else initial_covariance
    lag_var=(1-CASH_WEIGHT)**2*float(weights @ risk_cov @ weights)
    previous_obs=P0
    n=len(path['notionals'])
    prefix=[]
    for t in range(n):
        price=float(prices[t+1])
        obs=float(observed[t])
        starr_open=path['age_hours'][t]<=25
        outside_open=bool(path['outside_open'][t])
        # Both pools retain their reserve state. Arbitrage is an explicit trade.
        # Hedge access is a separate assumption and is disabled during closure.
        if outside_open:
            for index,venue in enumerate((pool,outside)):
                if index==0 and not starr_open:continue
                side=1 if price>venue.y/venue.x else -1
                fee=inventory_fee(venue,side,obs,lag_var,arm.avellaneda) if index==0 else OUTSIDE_FEE
                amount=venue.arb_input(side,price,fee,True)
                out=venue.quote(side,amount,fee,True)
                gross=out*price-amount if side==1 else out-amount*price
                if gross>ARB_GAS:
                    before=venue.x*price+venue.y
                    out,fx,fy=venue.swap(side,amount,fee,True)
                    if index==0:
                        sx+=fx;sy+=fy;fees_at_trade+=fx*price+fy
                    else:ox+=fx;oy+=fy
                    pnl=gross-ARB_GAS
                    arb_profit+=pnl;arb_gas+=ARB_GAS
                    residual=venue.x*price+venue.y-before+fx*price+fy+pnl+ARB_GAS
                    max_residual=max(max_residual,abs(residual))
        side=int(path['sides'][t])
        requested=float(path['notionals'][t])
        amount=requested if side==1 else requested/obs
        marked_notional=amount if side==1 else amount*price
        potential_volume+=marked_notional
        fee=inventory_fee(pool,side,obs,lag_var,arm.avellaneda)
        fee_rates.append(fee)
        route=route_two(pool,outside,side,amount,fee,OUTSIDE_FEE,obs,arm.minkowski,starr_open,outside_open)
        single=route_two(pool,outside,side,amount,fee,OUTSIDE_FEE,obs,False,starr_open,outside_open)
        if route is not None:
            feasible_count+=1
            quoted_cost=requested-(route['gross']*obs if side==1 else route['gross'])+route['gas']
            offered_cost+=quoted_cost;offered_notional+=requested
            if single is not None:
                gain=(route['net']-single['net'])*(obs if side==1 else 1)
                shadow_gain+=gain;shadow_notional+=requested
            if quoted_cost<=path['tolerance'][t]*requested:
                before=pool.x*price+pool.y+outside.x*price+outside.y
                total_out=0.0
                fee_value=0.0
                for index,(venue,part,rate) in enumerate(((pool,route['first'],fee),(outside,route['second'],OUTSIDE_FEE))):
                    if part<=1e-10:continue
                    out,fx,fy=venue.swap(side,part,rate,True)
                    total_out+=out;fee_value+=fx*price+fy
                    if index==0:
                        sx+=fx;sy+=fy;fees_at_trade+=fx*price+fy
                        starr_volume+=part if side==1 else part*price
                    else:
                        ox+=fx;oy+=fy
                        outside_volume+=part if side==1 else part*price
                cost=marked_notional-(total_out*price if side==1 else total_out)+route['gas']
                retail_cost+=cost;retail_gas+=route['gas']
                filled_volume+=marked_notional
                fill_count+=1
                starr_count+=int(route['first']>1e-10)
                split_count+=int(route['venues']==2)
                # Includes the trader's gas payment and its recipient as a sink.
                after=pool.x*price+pool.y+outside.x*price+outside.y
                residual=after-before+fee_value-cost+route['gas']
                max_residual=max(max_residual,abs(residual))
        value=pool.x*price+pool.y+rent*(t+1)/n
        equity.append(value)
        deviations.append(abs(pool.x*obs/(pool.x*obs+pool.y)-.5))
        # Update only after this decision. No future return is observed.
        ret=math.log(obs/previous_obs)
        lag_var=.98*lag_var+.02*ret*ret*STEPS_DAY
        previous_obs=obs
        prefix.append((pool.x,pool.y,outside.x,outside.y,sx,sy,retail_cost))
    terminal=float(prices[-1])
    hodl=TVL/2+TVL/(2*P0)*terminal
    lp=equity[-1]
    bidder=sx*terminal+sy-rent-operations
    external=outside.x*terminal+outside.y+ox*terminal+oy
    external_hodl=outside_tvl/2+outside_tvl/(2*P0)*terminal
    eq=np.array(equity)
    result=dict(arm=arm.name,markowitz=arm.markowitz,avellaneda=arm.avellaneda,minkowski=arm.minkowski,
                scenario=path['scenario'],seed=path['seed'],outside_tvl=outside_tvl,
                lp_return=(lp-TVL)/TVL,lp_excess_hodl=(lp-hodl)/TVL,
                lp_drawdown=float(np.max(1-eq/np.maximum.accumulate(eq))),bidder_pnl=bidder,
                fee_claim_terminal_usd=sx*terminal+sy,rent_usd=rent,operating_cost=operations,
                aggregate_lp_bidder_excess=(lp+bidder-hodl)/TVL,
                trader_cost_bps=retail_cost/filled_volume*1e4 if filled_volume else 0,
                offered_cost_bps=offered_cost/offered_notional*1e4 if offered_notional else 0,
                fill_rate=fill_count/n,feasible_rate=feasible_count/n,starr_order_share=starr_count/n,
                starr_volume_share=starr_volume/potential_volume,split_order_share=split_count/n,
                starr_retail_volume=starr_volume,outside_retail_volume=outside_volume,
                total_filled_volume=filled_volume,potential_volume=potential_volume,
                same_snapshot_routing_gain_bps=shadow_gain/shadow_notional*1e4 if shadow_notional else 0,
                mean_fee_bps=float(np.mean(fee_rates))*1e4,
                inventory_deviation=float(np.mean(deviations)),retail_gas=retail_gas,
                arb_net_profit=arb_profit,arb_gas=arb_gas,
                external_lp_excess_hodl=(external-external_hodl)/outside_tvl,
                max_accounting_residual=max_residual,basket_terminal_return=terminal/P0-1)
    return result,prefix


def summarize_combined(rows):
    groups={}
    for r in rows:groups.setdefault((r['regime'],r['scenario'],r['arm']),[]).append(r)
    output=[]
    categorical={'regime','scenario','arm','seed','markowitz','avellaneda','minkowski'}
    for (regime,scenario,arm),sample in groups.items():
        r=dict(regime=regime,scenario=scenario,arm=arm,paths=len(sample))
        for key in sample[0]:
            if key not in categorical:r[key]=float(np.mean([x[key] for x in sample]))
        r['lp_cvar95_loss'],r['cvar_tail_count']=tail_loss([x['lp_return'] for x in sample])
        r['excess_cvar95_loss'],_=tail_loss([x['lp_excess_hodl'] for x in sample])
        r['bidder_loss_probability']=float(np.mean([x['bidder_pnl']<0 for x in sample]))
        output.append(r)
    return output
