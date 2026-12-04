"""Four-arm MK plus finite-collateral recovery study; earlier results untouched."""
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
from recovery_model import (ARMS,fit_weights,recovery_path,simulate_recovery,summarize_recovery,
                            split_collection_diagnostic,BOND_RATE,ALLOWANCE,ORACLE_TOLERANCE,
                            CAPITAL_RATE,NORMAL_DELAY,INITIAL_COLLATERAL,KEEPER_DAY)
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'results'/'recovery'
FIG=ROOT/'figures'/'recovery'


def write_csv(name,rows):
    with (OUT/name).open('w',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=list(rows[0]))
        writer.writeheader();writer.writerows(rows)


def paired_comparisons(rows):
    groups={}
    for r in rows:groups.setdefault((r['regime'],r['scenario']),{}).setdefault(r['seed'],{})[r['arm']]=r
    output=[]
    for (regime,scenario),paths in groups.items():
        for arm,reference in (('MK','baseline'),('R','baseline'),('MKR','MK'),('MKR','baseline')):
            for metric in ('lp_return','lp_excess_hodl','trader_cost_bps','fill_rate','starr_volume_share',
                           'bidder_pnl','corrector_net_pnl','mean_post_correction_deviation_bps'):
                delta=np.array([p[arm][metric]-p[reference][metric] for p in paths.values()])
                mean=float(delta.mean());se=float(delta.std(ddof=1)/math.sqrt(len(delta)))
                output.append(dict(regime=regime,scenario=scenario,arm=arm,reference=reference,metric=metric,
                                   mean_difference=mean,ci95_low=mean-1.96*se,ci95_high=mean+1.96*se,paths=len(delta)))
    return output


def plots(summary,trace):
    plt.rcParams.update({'font.size':10,'axes.titlesize':12,'axes.labelsize':10,'legend.fontsize':9})
    fig,axs=plt.subplots(3,1,figsize=(6.5,8),layout='constrained')
    x=np.arange(4)
    for j,regime in enumerate(('deep','comparable')):
        data=[next(r for r in summary if r['regime']==regime and r['scenario']=='normal' and r['arm']==a.name) for a in ARMS]
        arrays=([r['lp_excess_hodl']*100 for r in data],[r['trader_cost_bps'] for r in data],
                [r['mean_post_correction_deviation_bps'] for r in data])
        for ax,values in zip(axs,arrays):
            bars=ax.bar(x+(j-.5)*.34,values,.34,label='Deep outside venue' if j==0 else 'Comparable outside venue')
            ax.bar_label(bars,fmt='%.2f',padding=2,fontsize=8)
    for ax in axs:
        ax.set_xticks(x,['Baseline','M+K','Recovery','M+K+recovery'])
        ax.grid(axis='y',alpha=.2);ax.margins(y=.22)
    axs[0].set(ylabel='LP excess vs own HODL (%)',title='Recovery with finite funded collateral')
    axs[1].set(ylabel='Filled trader all-in cost (bps)')
    axs[2].set(ylabel='Post-correction price deviation (bps)')
    handles,labels=axs[0].get_legend_handles_labels()
    fig.legend(handles,labels,loc='outside upper center',ncol=2)
    fig.savefig(FIG/'recovery_outcomes.png',dpi=220);plt.close(fig)
    fig,axs=plt.subplots(2,1,figsize=(6.5,5.5),layout='constrained')
    t=np.array([r['hour']/24 for r in trace])
    axs[0].plot(t,[r['user_free'] for r in trace],label='Free user escrow')
    axs[0].plot(t,[r['user_locked'] for r in trace],label='Locked user escrow')
    axs[0].set(ylabel='Cash collateral (USD)',title='One matched path with 48-hour settlement delay')
    axs[0].legend()
    axs[1].plot(t,[r['lp_cash_recovered'] for r in trace],color='#1b6b68')
    axs[1].set(xlabel='Synthetic sessions',ylabel='Collected LP cash (USD)',title='LP receives cash only when pending trades settle')
    for ax in axs:ax.grid(alpha=.2)
    fig.savefig(FIG/'collateral_timeline.png',dpi=220);plt.close(fig)


def main():
    started=time.time();OUT.mkdir(parents=True,exist_ok=True);FIG.mkdir(parents=True,exist_ok=True)
    weights,_=fit_weights()
    scenarios=[('normal',200),('correlation_crash',60),('thin_capital',60),('basis_error',60),('settlement_delay',60),('closure',60)]
    rows=[];trace=[]
    for regime,capital in (('deep',200000000),('comparable',1000000)):
        for scenario,count in scenarios:
            for seed in range(70000,70000+count):
                path=recovery_path(seed,scenario)
                for arm in ARMS:
                    r,prefix=simulate_recovery(path,arm,weights,capital)
                    rows.append(dict(regime=regime,**r))
                    if regime=='comparable' and scenario=='settlement_delay' and seed==70000 and arm.name=='MKR':
                        trace=[dict(hour=(i+1)*2,corrector_free=v[4],corrector_locked=v[5],user_free=v[6],user_locked=v[7],lp_cash_recovered=v[8]) for i,v in enumerate(prefix)]
            print(f'Finished{regime}/{scenario}: {count} shared paths x4 arms',flush=True)
    summary=summarize_recovery(rows);paired=paired_comparisons(rows)
    write_csv('paths.csv',rows);write_csv('summary.csv',summary);write_csv('paired_differences.csv',paired)
    write_csv('collateral_trace.csv',trace)
    splits=[split_collection_diagnostic(price,side,pieces) for price,side in ((101,1),(99,-1),(110,1),(90,-1),(125,1),(75,-1)) for pieces in (1,2,4,8,16)]
    write_csv('strategic_splitting.csv',splits)
    rent=[]
    for r in summary:
        floor=r['hodl_neutral_rent_floor_raw'];ceiling=r['fee_only_rent_ceiling']
        rent.append(dict(regime=r['regime'],scenario=r['scenario'],arm=r['arm'],
                         mean_hodl_neutral_floor_raw=floor,nonnegative_floor=max(0,floor),
                         fee_only_bidder_ceiling=ceiling,nonempty_before_risk_premium=ceiling>=max(0,floor),
                         corrector_mean_pnl=r['corrector_net_pnl'],corrector_loss_probability=r['corrector_loss_probability'],
                         limitation='fixed behavior mean accounting only; includes keeper costs, excludes strategic splitting and risk premia'))
    write_csv('rent_feasibility.csv',rent)
    files=('model.py','combined_model.py','recovery_model.py','run_recovery.py','test_recovery.py')
    metadata=dict(kind='separate synthetic finite-collateral recovery experiment',
                  repository_head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
                  source_sha256={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files},
                  arms=[a.name for a in ARMS],scenarios=dict(scenarios),test_seed_range=[70000,70199],
                  training_seed=20261202,initial_markowitz_weights=weights.tolist(),cash_fraction=.2,
                  sessions=30,steps_per_session=12,initial_lp_tvl=1000000,
                  outside_liquidity={'deep':200000000,'comparable':1000000},
                  initial_account_cash_each=INITIAL_COLLATERAL,thin_account_cash_each=500,
                  collateral_commitment='R-on commits10k normally; same cash endowments uncommitted inR-off; not LP TVL',
                  parking_rate=BOND_RATE,allowance=ALLOWANCE,oracle_tolerance=ORACLE_TOLERANCE,
                  benchmark='trade-instant signed-reference proxy revealed later; quote cannot inspect future benchmark noise',
                  settlement_hours=NORMAL_DELAY,delayed_settlement_hours=48,
                  funding_rate=CAPITAL_RATE,funding_basis='all idle+locked committed cash; no double charging of quoted marginal carry',
                  keeper_cost_per_session=KEEPER_DAY,rent_per_session=100.4,
                  account_policy='corrector credits only realized own hedge profit after execution gas; retail has no topups; reserve before trade',
                  cap_semantics='min(assessment,per-legbond); excess is unrecovered assessed surplus, not debt',
                  funding_liability='unpaid funding remains explicit and reduces spendable balance',
                  admission='every STARR recovery leg requires cash bond; no unstakedhighfee fallback; fresh funded accounts remain possible',
                  strategy='one correction perstep; profitable strategic trade splitting not included; separate adversarial diagnostic',
                  optimizer='17point grid,2local9point refinements, ordinaryCP candidate and feasible singles; approximate',
                  runoff='settle remaining flights after trading; benchmark/markprices frozen; no extra orders/rent; committedcarry until final settlement',
                  thin_scenario='same correlation/crash paths as correlation_crash, but500USD per account',
                  basis_error='unanticipated+2% settlement-reference basis; signed over/undercollection measured against fair reference',
                  closure='outside venue and arbhedge unavailable48h, oracle stale, STARRgrace25h',
                  atomic_hedge='swap principal/hedge liquidity available atomically at latentfairvalue, exceptclosure; collateral capital doesnotfund principal',
                  gas={'execution_pervenue':.5,'settlement_perflight':.1},
                  evaluations=len(rows),elapsed_seconds=time.time()-started,
                  max_transfer_residual=max(r['max_transfer_residual'] for r in rows),
                  max_account_identity_residual=max(r['max_account_identity_residual'] for r in rows),
                  max_settlement_identity_residual=max(r['settlement_identity_residual'] for r in rows),
                  max_pending_after_runoff=max(r['pending_cash_after_runoff'] for r in rows))
    (OUT/'metadata.json').write_text(json.dumps(metadata,indent=2)+'\n')
    (OUT/'summary.json').write_text(json.dumps(dict(summary=summary,paired=paired),indent=2)+'\n')
    plots(summary,trace)
    print(f"Completed{len(rows)} evaluations in{time.time()-started:.1f}s; max cash identity residual{metadata['max_account_identity_residual']:.3g}",flush=True)

if __name__=='__main__':main()
