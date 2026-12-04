"""Run eight M/A/K combinations on the same multivariate synthetic market paths."""
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import time
import numpy as np
os.environ.setdefault('MPLCONFIGDIR','/private/tmp/starr-mechanism-mpl')
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from model import Pool,FEE
from combined_model import (ARMS,AS_GAMMA,AS_HORIZON,OUTSIDE_FEE,fit_weights,
                            market_path,simulate_combined,summarize_combined,route_two)

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'results'/'combined'
FIG=ROOT/'figures'/'combined'


def csv_write(name,rows):
    with (OUT/name).open('w',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=list(rows[0]))
        writer.writeheader();writer.writerows(rows)


def interval(values):
    values=np.asarray(values)
    mean=float(np.mean(values))
    se=float(np.std(values,ddof=1)/math.sqrt(len(values)))
    return mean,mean-1.96*se,mean+1.96*se


def contrasts(rows):
    groups={}
    for r in rows:
        groups.setdefault((r['regime'],r['scenario']),{}).setdefault(r['seed'],{})[r['arm']]=r
    paired=[];factorial=[]
    metrics=('lp_return','lp_excess_hodl','trader_cost_bps','offered_cost_bps','fill_rate','starr_volume_share','bidder_pnl')
    for (regime,scenario),paths in groups.items():
        for arm in ARMS:
            if arm.name=='baseline':continue
            for metric in metrics:
                delta=[byarm[arm.name][metric]-byarm['baseline'][metric] for byarm in paths.values()]
                mean,low,high=interval(delta)
                paired.append(dict(regime=regime,scenario=scenario,arm=arm.name,metric=metric,
                                   mean_difference=mean,ci95_low=low,ci95_high=high,paths=len(delta)))
        for factor in ('M','A','K','MA','MK','AK','MAK'):
            for metric in metrics:
                differences=[]
                for byarm in paths.values():
                    effect=0.0
                    for arm in ARMS:
                        flags=dict(zip('MAK',(arm.markowitz,arm.avellaneda,arm.minkowski)))
                        sign=np.prod([1 if flags[f] else -1 for f in factor])
                        effect+=sign*byarm[arm.name][metric]/(2**(3-len(factor)))
                    differences.append(effect)
                mean,low,high=interval(differences)
                factorial.append(dict(regime=regime,scenario=scenario,factor=factor,metric=metric,
                                      mean_difference=mean,ci95_low=low,ci95_high=high,paths=len(differences),
                                      convention='main effect or difference of effects, averaged over remaining factors'))
    return paired,factorial


def charts(summary):
    plt.rcParams.update({'font.size':10,'axes.titlesize':12,'axes.labelsize':10,'legend.fontsize':9})
    selected=('baseline','M','A','K','MK','MAK')
    fig,axs=plt.subplots(3,1,figsize=(6.5,8.0),layout='constrained')
    x=np.arange(len(selected))
    for j,regime in enumerate(('deep','comparable')):
        data=[next(r for r in summary if r['regime']==regime and r['scenario']=='normal' and r['arm']==a) for a in selected]
        vals=([r['lp_cvar95_loss']*100 for r in data],[r['trader_cost_bps'] for r in data],[r['starr_volume_share']*100 for r in data])
        for ax,v in zip(axs,vals):
            bars=ax.bar(x+(j-.5)*.34,v,.34,label='Deep outside venue' if j==0 else 'Comparable outside venue')
            ax.bar_label(bars,fmt='%.1f',padding=2,fontsize=8)
    for ax in axs:
        ax.set_xticks(x,['Baseline','M','A','K','M+K','M+A+K'])
        ax.grid(axis='y',alpha=.2)
        ax.margins(y=.20)
    axs[0].set(ylabel='LP 95% tail loss (%)',title='Eight-arm experiment: selected combinations')
    axs[1].set(ylabel='Filled trader cost (bps)')
    axs[2].set(ylabel='STARR share of potential notional (%)')
    handles,labels=axs[0].get_legend_handles_labels()
    fig.legend(handles,labels,loc='outside upper center',ncol=2)
    fig.savefig(FIG/'combined_outcomes.png',dpi=220)
    plt.close(fig)
    fig,axs=plt.subplots(2,1,figsize=(6.5,6.3),layout='constrained')
    order_sizes=np.geomspace(100,100000,150)
    quote_rows=[]
    for ax,regime,capital in zip(axs,('deep','comparable'),(200000000,1000000)):
        p1=Pool();p2=Pool(x=capital/200,y=capital/2)
        for split,label in ((False,'Best single venue'),(True,'Optimal split, including gas')):
            costs=[]
            for n in order_sizes:
                r=route_two(p1,p2,1,float(n),FEE,OUTSIDE_FEE,100,split)
                cost=(1-r['net']*100/n)*1e4 if r else float('nan')
                costs.append(cost)
                quote_rows.append(dict(regime=regime,split=split,order_usd=float(n),cost_bps=cost,
                                       starr_input_usd=r['first'] if r else float('nan')))
            ax.plot(order_sizes,costs,label=label,linewidth=2,linestyle='--' if split else '-')
        ax.set(xscale='log',xlabel='Buy order input (USD)',ylabel='Quoted all-in cost (bps)',
               title=f'{regime.capitalize()} outside liquidity; both venues available to all arms')
        ax.grid(alpha=.25);ax.legend()
    fig.savefig(FIG/'routing_boundary.png',dpi=220)
    plt.close(fig)
    csv_write('quote_boundary.csv',quote_rows)


def main():
    started=time.time()
    OUT.mkdir(parents=True,exist_ok=True);FIG.mkdir(parents=True,exist_ok=True)
    weights,cov=fit_weights()
    design=[('deep','normal',200),('comparable','normal',200),
            ('deep','correlation_crash',60),('comparable','correlation_crash',60),
            ('deep','closure',60),('comparable','closure',60),('comparable','elastic',60)]
    rows=[]
    for regime,scenario,count in design:
        capital=200000000 if regime=='deep' else 1000000
        for seed in range(30000,30000+count):
            path=market_path(seed,scenario)
            for arm in ARMS:
                result,_=simulate_combined(path,arm,weights,capital,cov)
                result={'regime':regime,**result}
                rows.append(result)
        print(f'Finished {regime}/{scenario}: {count} shared paths x8 arms',flush=True)
    summary=summarize_combined(rows)
    paired,factorial=contrasts(rows)
    csv_write('paths.csv',rows);csv_write('summary.csv',summary)
    csv_write('paired_vs_baseline.csv',paired);csv_write('factorial_effects.csv',factorial)
    rent_rows=[]
    for r in summary:
        w=weights if 'M' in r['arm'] else np.ones(3)/3
        initial_daily_variance=.8**2*float(w @ cov @ w)
        floor=1000000*initial_daily_variance/8
        maximum=(r['fee_claim_terminal_usd']-r['operating_cost'])/30
        rent_rows.append(dict(regime=r['regime'],scenario=r['scenario'],arm=r['arm'],
                              fee_only_max_rent_per_session=maximum,
                              indicative_training_lvr_floor_per_session=floor,
                              feasible_before_buffers=maximum>=floor,
                              lp_excess_at_mean_bidder_break_even=r['lp_excess_hodl']+r['bidder_pnl']/1000000,
                              limitation='initial full-range continuous-diffusion proxy; excludes buffers, risk premia and manager arbitrage'))
    csv_write('rent_feasibility.csv',rent_rows)
    metadata=dict(kind='new synthetic factorial experiment; original study preserved',
                  repository_head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
                  source_sha256={n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in ('model.py','combined_model.py','run_combined.py','test_combined.py')},
                  numpy_version=np.__version__,arms=[a.name for a in ARMS],design=design,
                  train_seed=20261202,training_days=252,test_seed_range=[30000,30199],
                  risky_weights_markowitz=weights.tolist(),risky_weights_baseline=[1/3]*3,cash_weight=.2,
                  initial_covariance='training shrinkage covariance, scaled to risky exposure',
                  initial_basket_formation='both arms start with formed baskets at equal capital; construction costs excluded',
                  holding_policy='fixed asset units; no free continuous rebalancing',
                  as_gamma=AS_GAMMA,as_horizon_sessions=AS_HORIZON,
                  as_policy='reservation-price-inspired directional output-fee skew, no arrival-intensity optimality claim',
                  starr_tvl=1000000,outside_tvl_by_regime={'deep':200000000,'comparable':1000000},
                  quote_fee_convention='both venues charge output fees into separate claims; neither silently resets reserves',
                  starr_fee_base=.001004,outside_fee=.0004,fee_bounds=[.0001,.005],
                  rent_per_session=100.4,bidder_operating_cost_per_session=3,gas_per_used_venue=.5,
                  capacity='each retail route at most10% of current input reserve per venue',
                  route='enumerate singles and closed-form two-venue interior optimum; fixed gas included',
                  trader_tolerance='exponential mean120bps; elastic stress12bps; observable-reference reservation limit',
                  closure='outside inaccessible48h; reference stale; both arbs disabled; STARR freezes after25h',
                  arbitrage='explicit CP trades and0.50USD cost; hedge at latent fair value; disabled in closure',
                  clock='12steps per24h synthetic session;252-session volatility year; no real exchange calendar',
                  scenarios='normal;correlation0.9+jointassetcrash15/30/35%;closure;elasticdemand',
                  max_accounting_residual=max(r['max_accounting_residual'] for r in rows),
                  evaluations=len(rows),elapsed_seconds=time.time()-started,
                  limitations=['not an EVM replay','no empirical orderflow','cash has no depeg risk','no endogenous bidder exit or rent repricing','same-snapshot routing dominance is not global LP dominance','asset composition changes each HODL benchmark'])
    (OUT/'metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    (OUT/'summary.json').write_text(json.dumps(dict(summary=summary,paired=paired,factorial=factorial),indent=2)+'\n')
    charts(summary)
    print(f"Completed{len(rows)} evaluations in{time.time()-started:.1f}s;max residual{metadata['max_accounting_residual']:.3g}",flush=True)

if __name__=='__main__':main()
