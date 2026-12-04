"""Finite cash-collateral surplus recovery layered on basket allocation/routing.

Research variant, not full BRO-AMM. Every STARR recovery leg must reserve cash
before execution. The quote optimizer is numerical and has no global guarantee.
"""
from dataclasses import dataclass
import math
import numpy as np
from model import Pool, TVL, P0, FEE, RENT_DAY, STEPS_DAY, tail_loss
from combined_model import fit_weights, market_path, basket_prices, route_two, curve, OUTSIDE_FEE

BOND_RATE=.02
ALLOWANCE=.0002
ORACLE_TOLERANCE=.0001
CAPITAL_RATE=.15
NORMAL_DELAY=6.0
SETTLEMENT_GAS=.10
EXECUTION_GAS=.50
KEEPER_DAY=1.20
HOURS_STEP=24/STEPS_DAY
INITIAL_COLLATERAL=5000.0


@dataclass(frozen=True)
class RecoveryArm:
    name:str
    mk:bool=False
    recovery:bool=False

ARMS=(RecoveryArm('baseline'),RecoveryArm('MK',True),RecoveryArm('R',False,True),RecoveryArm('MKR',True,True))


class CollateralAccount:
    """Cash assets and a separately visible unpaid funding liability.

    Cash identity: free+locked = initial+realized_credit-collected-service-paid_carry.
    Net equity additionally deducts accrued but unpaid carry. No top-up primitive.
    """
    def __init__(self,capital,funding=True):
        self.initial=float(capital);self.free=float(capital);self.funding=funding
        self.pending=[];self.clock=0.0;self.funding_due=0.0
        self.realized_credit=0.0;self.collected=0.0;self.assessed=0.0
        self.unrecovered=0.0;self.fair_collected=0.0
        self.overcollection=0.0;self.undercollection=0.0
        self.service_paid=0.0;self.carry_paid=0.0;self.carry_accrued=0.0
        self.peak_locked=0.0;self.peak_cash=float(capital);self.peak_pending=0
        self.max_identity_residual=0.0

    @property
    def locked(self):return sum(x['bond']+x['service'] for x in self.pending)
    @property
    def cash(self):return self.free+self.locked
    @property
    def spendable(self):return max(0.0,self.free-self.funding_due)
    @property
    def equity(self):return self.cash-self.funding_due

    def _audit(self):
        target=self.initial+self.realized_credit-self.collected-self.service_paid-self.carry_paid
        self.max_identity_residual=max(self.max_identity_residual,abs(self.cash-target))
        self.peak_cash=max(self.peak_cash,self.cash)
        self.peak_locked=max(self.peak_locked,self.locked)
        self.peak_pending=max(self.peak_pending,len(self.pending))
        if self.free < -1e-8:raise AssertionError('Negative unencumbered cash')

    def _pay_funding(self):
        paid=min(self.free,self.funding_due)
        self.free-=paid;self.funding_due-=paid;self.carry_paid+=paid

    def _accrue(self,time):
        if time<self.clock-1e-10:raise ValueError('Time cannot go backwards')
        if self.funding:
            cost=self.cash*CAPITAL_RATE*(time-self.clock)/(365*24)
            self.funding_due+=cost;self.carry_accrued+=cost
            self._pay_funding()
        self.clock=time
        self._audit()

    def reserve(self,bond,charge,fair_charge,due,service=SETTLEMENT_GAS):
        total=bond+service
        if bond<0 or total>self.spendable+1e-9:return False
        self.free-=total
        self.pending.append(dict(bond=bond,charge=max(0.0,charge),fair=max(0.0,fair_charge),due=due,service=service))
        self.pending.sort(key=lambda x:x['due'])
        self._audit();return True

    def credit_realized(self,amount):
        if amount < -1e-10:raise ValueError('Only realized nonnegative hedge cash can replenish collateral')
        self.free+=amount;self.realized_credit+=amount
        self._pay_funding();self._audit()

    def advance(self,time):
        """Reveal/mature prior assessments; return only newly collected LP cash."""
        recovered=0.0
        while self.pending and self.pending[0]['due']<=time+1e-10:
            item=self.pending[0]
            self._accrue(item['due'])
            self.pending.pop(0)
            collected=min(item['charge'],item['bond'])
            fair=min(item['fair'],item['bond'])
            self.free+=item['bond']-collected
            self.collected+=collected;self.assessed+=item['charge']
            self.unrecovered+=item['charge']-collected
            self.fair_collected+=fair
            self.overcollection+=max(collected-fair,0)
            self.undercollection+=max(fair-collected,0)
            self.service_paid+=item['service'];recovered+=collected
            self._pay_funding();self._audit()
        self._accrue(time)
        return recovered

    def runoff(self):
        """Close remaining flights, then withdraw; no rent/orders/price changes."""
        recovered=0.0
        while self.pending:recovered+=self.advance(self.pending[0]['due'])
        self._audit()
        return recovered


def recovery_path(seed,scenario='normal',days=30):
    underlying='correlation_crash' if scenario in ('correlation_crash','thin_capital') else 'closure' if scenario=='closure' else 'normal'
    path=market_path(seed,underlying,days)
    path['scenario']=scenario
    rng=np.random.default_rng(seed+90123)
    path['benchmark_noise']=rng.standard_normal(len(path['notionals']))*.00005
    path['benchmark_bias']=.02 if scenario=='basis_error' else 0.0
    path['settlement_hours']=48.0 if scenario=='settlement_delay' else NORMAL_DELAY
    path['collateral']=500.0 if scenario=='thin_capital' else INITIAL_COLLATERAL
    return path


def marginal_charge(pool,side,amount,benchmark,fee=FEE,allowance=ALLOWANCE,tolerance=ORACLE_TOLERANCE):
    """Integral of positive marginal quote-currency surplus above allowance.

    C=Pout*g(h)-Pin*(1+m+eps)*h, h capped where marginal surplus turns zero.
    Unlike BRO's logarithmic score this rule uses exact CP cash-value differences.
    """
    z=np.asarray(amount,dtype=float)
    A,B=curve(pool,side,fee,True)
    pin,pout=(1.0,benchmark) if side==1 else (benchmark,1.0)
    threshold=max(0.0,math.sqrt(pout*A*B/(pin*(1+allowance+tolerance)))-B)
    h=np.minimum(np.maximum(z,0),threshold)
    value=pout*A*h/(B+h)-pin*(1+allowance+tolerance)*h
    return np.maximum(value,0.0)


def predicted_extra(pool,side,amount,reference,delay_hours):
    z=np.asarray(amount,dtype=float)
    pin=1.0 if side==1 else reference
    bond=BOND_RATE*pin*z
    due=marginal_charge(pool,side,z,reference)
    charge=np.minimum(due,bond)
    # Decision-time marginal cost ONLY. Actual full-account carry is booked once.
    carry=bond*CAPITAL_RATE*delay_hours/(365*24)
    service=np.where(z>1e-10,SETTLEMENT_GAS,0.0)
    return charge+carry+service


def maximize_candidates(objective,lo,hi,extras=()):
    """Best evaluated candidate, with two local refinements; not global proof."""
    if hi<lo-1e-10:return None
    if hi-lo<1e-12:
        return lo,float(np.asarray(objective(np.array([lo])))[0])
    points=np.unique(np.r_[np.linspace(lo,hi,17),[min(hi,max(lo,x)) for x in extras]])
    values=np.asarray(objective(points))
    index=int(np.argmax(values));best=float(points[index]);value=float(values[index])
    width=(hi-lo)/16
    for _ in range(2):
        local=np.linspace(max(lo,best-width),min(hi,best+width),9)
        values=np.asarray(objective(local));index=int(np.argmax(values))
        if values[index]>value:best=float(local[index]);value=float(values[index])
        width/=4
    return best,value


def collateral_capacity(account,side,reference):
    pin=1.0 if side==1 else reference
    return max(0.0,account.spendable-SETTLEMENT_GAS)/(BOND_RATE*pin)


def optimize_arbitrage(pool,side,fair,reference,account,recovery,delay_hours):
    ordinary=pool.arb_input(side,fair,FEE,True)
    if ordinary<=0:return 0.0,0.0,ordinary
    maximum=min(ordinary,collateral_capacity(account,side,reference)) if recovery else ordinary
    A,B=curve(pool,side,FEE,True)
    pin,pout=(1.0,fair) if side==1 else (fair,1.0)
    def objective(z):
        gross=pout*A*z/(B+z)-pin*z
        extra=predicted_extra(pool,side,z,reference,delay_hours) if recovery else 0.0
        return gross-extra-np.where(z>1e-10,EXECUTION_GAS,0.0)
    best=maximize_candidates(objective,0.0,maximum,(ordinary,))
    if best is None or best[1]<=1e-9:return 0.0,0.0,ordinary
    return best[0],best[1],ordinary


def recovery_route(pool,outside,side,amount,reference,account,split,recovery,delay_hours,open1=True,open2=True):
    if amount<=0:return None
    if not recovery:
        result=route_two(pool,outside,side,amount,FEE,OUTSIDE_FEE,reference,split,open1,open2)
        if result:
            result['predicted_extra']=0.0
            result['net_value']=result['net']*(reference if side==1 else 1.0)
        return result
    A1,B1=curve(pool,side,FEE,True);A2,B2=curve(outside,side,OUTSIDE_FEE,True)
    cap1=min(.1*B1,collateral_capacity(account,side,reference)) if open1 else 0.0
    cap2=.1*B2 if open2 else 0.0
    pout=reference if side==1 else 1.0
    def objective(z):
        other=amount-z
        output=pout*(A1*z/(B1+z)+A2*other/(B2+other))
        gas=EXECUTION_GAS*((z>1e-10).astype(int)+(other>1e-10).astype(int))
        return output-predicted_extra(pool,side,z,reference,delay_hours)-gas
    candidates=[]
    if amount<=cap1:candidates.append((amount,float(objective(np.array([amount]))[0])))
    if amount<=cap2:candidates.append((0.0,float(objective(np.array([0.0]))[0])))
    if split and cap1>0 and cap2>0 and amount<=cap1+cap2:
        c1,c2=math.sqrt(A1*B1),math.sqrt(A2*B2)
        ordinary=(c1*(B2+amount)-c2*B1)/(c1+c2)
        candidates.append(maximize_candidates(objective,max(0,amount-cap2),min(cap1,amount),(ordinary,)))
    if not candidates:return None
    first,value=max(candidates,key=lambda x:x[1]);second=amount-first
    venues=int(first>1e-10)+int(second>1e-10)
    output=A1*first/(B1+first)+A2*second/(B2+second)
    return dict(first=first,second=second,gross=output,gas=venues*EXECUTION_GAS,venues=venues,
                net_value=value,predicted_extra=float(predicted_extra(pool,side,first,reference,delay_hours)))


def simulate_recovery(path,arm,weights_markowitz,outside_tvl):
    weights=weights_markowitz if arm.mk else np.ones(3)/3
    prices=basket_prices(path['assets'],weights)
    observed=basket_prices(path['observed_assets'],weights)
    pool=Pool();outside=Pool(x=outside_tvl/(2*P0),y=outside_tvl/2)
    corrector=CollateralAccount(path['collateral'],arm.recovery)
    users=CollateralAccount(path['collateral'],arm.recovery)
    sx=sy=ox=oy=lp_recovered=0.0
    trading_cost=filled_volume=potential_volume=starr_volume=outside_volume=0.0
    user_cash=user_base=retail_gas=external_arb_profit=external_arb_gas=0.0
    filled=starr_count=split_count=capital_blocked=0
    correction_opportunities=missed_corrections=partial_corrections=0
    fresh_deviations=[];residuals=[];equity=[TVL];prefix=[]
    n=len(path['notionals']);delay=path['settlement_hours']
    rent=RENT_DAY*path['days'];keeper=KEEPER_DAY*path['days'];operations=3*path['days']

    def lock_trade(account,venue,side,amount,obs,fair,benchmark,now):
        pin=1.0 if side==1 else obs
        bond=BOND_RATE*pin*amount
        charge=float(marginal_charge(venue,side,amount,benchmark))
        fair_charge=float(marginal_charge(venue,side,amount,fair))
        return account.reserve(bond,charge,fair_charge,now+delay)

    for t in range(n):
        now=(t+1)*HOURS_STEP
        lp_recovered+=corrector.advance(now)+users.advance(now)
        fair=float(prices[t+1]);obs=float(observed[t])
        # Benchmark concerns the CURRENT trade instant; delay concerns payment.
        benchmark=fair*math.exp(path['benchmark_noise'][t]+path['benchmark_bias'])
        starr_open=path['age_hours'][t]<=25
        external_open=bool(path['outside_open'][t])
        if external_open:
            # External-venue corrector is separate; its profit does not replenish STARR collateral.
            side=1 if fair>outside.y/outside.x else -1
            amount=outside.arb_input(side,fair,OUTSIDE_FEE,True)
            out=outside.quote(side,amount,OUTSIDE_FEE,True)
            gross=out*fair-amount if side==1 else out-amount*fair
            if gross>EXECUTION_GAS:
                before=outside.x*fair+outside.y
                _,fx,fy=outside.swap(side,amount,OUTSIDE_FEE,True)
                ox+=fx;oy+=fy;external_arb_profit+=gross-EXECUTION_GAS;external_arb_gas+=EXECUTION_GAS
                residuals.append(abs(outside.x*fair+outside.y-before+fx*fair+fy+gross))
            if starr_open:
                side=1 if fair>pool.y/pool.x else -1
                amount,score,ordinary=optimize_arbitrage(pool,side,fair,obs,corrector,arm.recovery,delay)
                ordinary_out=pool.quote(side,ordinary,FEE,True)
                ordinary_gross=ordinary_out*fair-ordinary if side==1 else ordinary_out-ordinary*fair
                opportunity=ordinary_gross>EXECUTION_GAS
                correction_opportunities+=int(opportunity)
                if amount<=1e-10:
                    missed_corrections+=int(opportunity)
                else:
                    before=pool.x*fair+pool.y
                    out=pool.quote(side,amount,FEE,True)
                    gross=out*fair-amount if side==1 else out-amount*fair
                    if arm.recovery and not lock_trade(corrector,pool,side,amount,obs,fair,benchmark,now):
                        raise AssertionError('Optimizer exceeded available bond')
                    _,fx,fy=pool.swap(side,amount,FEE,True)
                    sx+=fx;sy+=fy
                    corrector.credit_realized(gross-EXECUTION_GAS)
                    residuals.append(abs(pool.x*fair+pool.y-before+fx*fair+fy+gross))
                    partial_corrections+=int(opportunity and amount<.99*ordinary)
        fresh_deviations.append(abs(math.log((pool.y/pool.x)/fair))*1e4)
        side=int(path['sides'][t]);requested=float(path['notionals'][t])
        amount=requested if side==1 else requested/obs
        marked=amount if side==1 else amount*fair
        potential_volume+=marked
        route=recovery_route(pool,outside,side,amount,obs,users,arm.mk,arm.recovery,delay,starr_open,external_open)
        if arm.recovery and starr_open:
            capital_blocked+=int(collateral_capacity(users,side,obs)<min(amount,.1*(pool.y if side==1 else pool.x)))
        if route is not None and requested-route['net_value']<=path['tolerance'][t]*requested:
            before=pool.x*fair+pool.y+outside.x*fair+outside.y
            if arm.recovery and route['first']>1e-10:
                if not lock_trade(users,pool,side,route['first'],obs,fair,benchmark,now):
                    raise AssertionError('Router exceeded available user bond')
            out_total=fee_value=0.0
            for index,(venue,part,fee) in enumerate(((pool,route['first'],FEE),(outside,route['second'],OUTSIDE_FEE))):
                if part<=1e-10:continue
                out,fx,fy=venue.swap(side,part,fee,True)
                out_total+=out;fee_value+=fx*fair+fy
                if index==0:
                    sx+=fx;sy+=fy;starr_volume+=part if side==1 else part*fair
                else:
                    ox+=fx;oy+=fy;outside_volume+=part if side==1 else part*fair
            cost=marked-(out_total*fair if side==1 else out_total)+route['gas']
            trading_cost+=cost;filled_volume+=marked;retail_gas+=route['gas']
            if side==1:user_cash-=amount+route['gas'];user_base+=out_total
            else:user_base-=amount;user_cash+=out_total-route['gas']
            after=pool.x*fair+pool.y+outside.x*fair+outside.y
            residuals.append(abs(after-before+fee_value-cost+route['gas']))
            filled+=1;starr_count+=int(route['first']>1e-10);split_count+=int(route['venues']==2)
        wealth=pool.x*fair+pool.y+lp_recovered+(rent-keeper)*(t+1)/n
        equity.append(wealth)
        prefix.append((pool.x,pool.y,outside.x,outside.y,corrector.free,corrector.locked,users.free,users.locked,lp_recovered))
    pending_at_end=corrector.locked+users.locked
    lp_recovered+=corrector.runoff()+users.runoff()
    terminal=float(prices[-1]);lp=pool.x*terminal+pool.y+lp_recovered+rent-keeper
    equity.append(lp)
    hodl=TVL/2+TVL/(2*P0)*terminal
    claims=sx*terminal+sy;bidder=claims-rent-operations
    actual_user_cost=trading_cost+users.collected+users.service_paid+users.carry_accrued
    account_error=max(corrector.max_identity_residual,users.max_identity_residual)
    # Settlement has equal and opposite LP/account transfers; principal is not revenue.
    settlement_identity=abs(lp_recovered-corrector.collected-users.collected)
    eq=np.array(equity)
    result=dict(arm=arm.name,scenario=path['scenario'],seed=path['seed'],outside_tvl=outside_tvl,
                lp_return=(lp-TVL)/TVL,lp_excess_hodl=(lp-hodl)/TVL,
                lp_drawdown=float(np.max(1-eq/np.maximum.accumulate(eq))),bidder_pnl=bidder,
                fee_claim_terminal_usd=claims,rent_usd=rent,keeper_usd=keeper,operating_cost=operations,
                lp_recovered_usd=lp_recovered,
                corrector_net_pnl=corrector.equity-corrector.initial,
                corrector_initial_capital=corrector.initial,corrector_terminal_equity=corrector.equity,
                corrector_return_on_initial_capital=(corrector.equity-corrector.initial)/corrector.initial,
                corrector_peak_committed=corrector.peak_cash if arm.recovery else 0.0,corrector_peak_locked=corrector.peak_locked,
                initial_total_account_cash=corrector.initial+users.initial,
                initial_committed_collateral=(corrector.initial+users.initial) if arm.recovery else 0.0,
                user_initial_collateral=users.initial,user_terminal_collateral_equity=users.equity,
                user_terminal_swap_and_collateral_pnl=user_cash+user_base*terminal+users.equity-users.initial,
                trader_cost_bps=actual_user_cost/filled_volume*1e4 if filled_volume else 0,
                execution_only_cost_bps=trading_cost/filled_volume*1e4 if filled_volume else 0,
                user_settlement_charges=users.collected,user_funding_cost=users.carry_accrued,
                user_settlement_gas=users.service_paid,corrector_settlement_charges=corrector.collected,
                corrector_funding_cost=corrector.carry_accrued,
                user_peak_locked=users.peak_locked,user_peak_pending=users.peak_pending,
                corrector_peak_pending=corrector.peak_pending,
                assessed_surplus=corrector.assessed+users.assessed,
                unrecovered_assessed_surplus=corrector.unrecovered+users.unrecovered,
                oracle_overcollection=corrector.overcollection+users.overcollection,
                oracle_undercollection=corrector.undercollection+users.undercollection,
                total_capital_cost=corrector.carry_accrued+users.carry_accrued,
                unpaid_funding_liability=corrector.funding_due+users.funding_due,
                insolvent_funding_accounts=int(corrector.equity<0)+int(users.equity<0),
                settlement_gas=corrector.service_paid+users.service_paid,
                pending_cash_at_trading_end=pending_at_end,pending_cash_after_runoff=corrector.locked+users.locked,
                fill_rate=filled/n,starr_order_share=starr_count/n,split_order_share=split_count/n,
                starr_volume_share=starr_volume/potential_volume,
                starr_retail_volume=starr_volume,total_filled_volume=filled_volume,
                capital_constrained_retail_share=capital_blocked/n,
                mean_post_correction_deviation_bps=float(np.mean(fresh_deviations)),
                p95_post_correction_deviation_bps=float(np.quantile(fresh_deviations,.95)),
                correction_opportunities=correction_opportunities,missed_corrections=missed_corrections,
                missed_correction_rate=missed_corrections/correction_opportunities if correction_opportunities else 0,
                partial_correction_rate=partial_corrections/correction_opportunities if correction_opportunities else 0,
                external_arb_profit=external_arb_profit,external_arb_gas=external_arb_gas,retail_gas=retail_gas,
                max_transfer_residual=max(residuals or [0]),max_account_identity_residual=account_error,
                settlement_identity_residual=settlement_identity,basket_terminal_return=terminal/P0-1)
    return result,prefix



def split_collection_diagnostic(fair,side,pieces):
    """Fixed total correction split within one instant; finite prefunding check.

    This is an adversarial snapshot, not a dynamic strategic-equilibrium model.
    """
    p=Pool()
    amount=p.arb_input(side,fair,FEE,True)
    gross=assessed=collected=bond_total=0.0
    for _ in range(pieces):
        size=amount/pieces
        pin=1.0 if side==1 else fair
        bond=BOND_RATE*pin*size
        due=float(marginal_charge(p,side,size,fair))
        out,_,_=p.swap(side,size,FEE,True)
        gross+=out*fair-size if side==1 else out-size*fair
        assessed+=due;collected+=min(due,bond);bond_total+=bond
    costs=pieces*(EXECUTION_GAS+SETTLEMENT_GAS)
    return dict(fair_price=fair,side=side,pieces=pieces,total_input=amount,
                raw_assessment=assessed,collected=collected,gross_hedge_profit=gross,
                execution_and_settlement_cost=costs,net_corrector_profit=gross-collected-costs,
                total_bond=bond_total,prefunded_cash_required=bond_total+costs,
                feasible_with_5000_initial=bond_total+costs<=INITIAL_COLLATERAL)

def summarize_recovery(rows):
    groups={}
    for row in rows:groups.setdefault((row['regime'],row['scenario'],row['arm']),[]).append(row)
    output=[]
    for (regime,scenario,arm),sample in groups.items():
        record=dict(regime=regime,scenario=scenario,arm=arm,paths=len(sample))
        for key in sample[0]:
            if key not in ('regime','scenario','arm','seed'):record[key]=float(np.mean([r[key] for r in sample]))
        record['lp_cvar95_loss'],record['tail_count']=tail_loss([r['lp_return'] for r in sample])
        record['bidder_loss_probability']=float(np.mean([r['bidder_pnl']<0 for r in sample]))
        record['corrector_loss_probability']=float(np.mean([r['corrector_net_pnl']<0 for r in sample]))
        record['hodl_neutral_rent_floor_raw']=RENT_DAY-record['lp_excess_hodl']*TVL/30
        record['fee_only_rent_ceiling']=(record['fee_claim_terminal_usd']-record['operating_cost'])/30
        output.append(record)
    return output
