"""Run deterministic, synthetic research; creates only local results and figures."""
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import time
from dataclasses import asdict
import numpy as np
os.environ.setdefault("MPLCONFIGDIR", "/private/tmp/starr-mechanism-mpl")
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from model import (Policy, POLICIES, SIGMA, FEE, RENT_DAY, TVL, STEPS_DAY,
                   make_path, simulate, summarize, tail_loss)

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "results"
FIG = ROOT / "figures"


def write_csv(path, rows):
    if not rows:
        return
    with path.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def paired(rows, baseline="current_seated"):
    groups = {}
    for row in rows:
        groups.setdefault(row["scenario"], {}).setdefault(row["policy"], {})[row["seed"]] = row
    results = []
    for scenario, policies in groups.items():
        base = policies[baseline]
        for policy, sample in policies.items():
            if policy == baseline:
                continue
            for metric in ("lp_excess_hodl", "all_demand_cost_bps", "fill_rate", "bidder_pnl"):
                differences = np.array([sample[s][metric]-base[s][metric] for s in sorted(set(sample)&set(base))])
                mean = float(differences.mean())
                se = float(differences.std(ddof=1)/math.sqrt(len(differences)))
                results.append(dict(scenario=scenario, policy=policy, baseline=baseline,
                                    metric=metric, mean_difference=mean,
                                    ci95_low=mean-1.96*se, ci95_high=mean+1.96*se,
                                    paths=len(differences)))
    return results


def choose_policy():
    # Frozen small grid: use training seeds only. No test outcome is an input.
    candidates = [Policy(f"a{a}_k{k}", adaptive=True, vol_a=a, skew=k)
                  for a in (0.0, 0.05, 0.1) for k in (0.0, 0.003, 0.01)]
    paths = [make_path(seed, days=12) for seed in range(100, 120)]
    base = [simulate(path, Policy("current_seated")) for path in paths]
    base_fill = np.mean([r["fill_rate"] for r in base])
    base_cost = np.mean([r["all_demand_cost_bps"] for r in base])
    choices = []
    for candidate in candidates:
        rows = [simulate(path, candidate) for path in paths]
        mean = np.mean([r["lp_excess_hodl"] for r in rows])
        loss, _ = tail_loss([r["lp_excess_hodl"] for r in rows])
        fill = np.mean([r["fill_rate"] for r in rows])
        cost = np.mean([r["all_demand_cost_bps"] for r in rows])
        feasible = fill >= base_fill-.05 and cost <= base_cost+2.0
        choices.append(dict(vol_a=candidate.vol_a, skew=candidate.skew,
                            score=float(mean-.25*loss), feasible=bool(feasible),
                            lp_excess_hodl=float(mean), excess_cvar95_loss=loss,
                            fill_rate=float(fill), all_demand_cost_bps=float(cost)))
    feasible = [r for r in choices if r["feasible"]]
    selected = max(feasible or choices, key=lambda x: x["score"])
    selected_policy = Policy("selected_dynamic", adaptive=True,
                             vol_a=selected["vol_a"], skew=selected["skew"])
    # Validation is reported, never used to change parameters.
    validation = [simulate(make_path(s, days=12), p)
                  for s in range(500, 520) for p in (Policy("current_seated"), selected_policy)]
    return selected_policy, choices, summarize(validation)


def allocations():
    vols = np.array([.2631, .5963, .5406])
    corr = np.array([[1,.65,.60],[.65,1,.55],[.60,.55,1]])
    cov = corr * np.outer(vols,vols)/252
    rng = np.random.default_rng(20261202)
    train = rng.multivariate_normal(-.5*np.diag(cov), cov, 252)
    simple = np.expm1(train)
    sample = np.cov(simple, rowvar=False)
    shrink = .65*sample+.35*np.diag(np.diag(sample))
    weights = np.array([[a/20,b/20,(20-a-b)/20]
                        for a in range(2,11) for b in range(2,11)
                        if 2 <= 20-a-b <= 10])
    eq = np.ones(3)/3
    def variance(c):
        return np.einsum("ij,jk,ik->i",weights,c,weights)
    daily_loss = -(simple @ weights.T)
    cutoff = max(1,math.ceil(len(simple)*.05))
    cvar = np.sort(daily_loss,axis=0)[-cutoff:].mean(axis=0)
    selected = {"equal_weight":eq,
                "sample_min_variance":weights[np.argmin(variance(sample))],
                "shrinkage_min_variance":weights[np.argmin(variance(shrink))],
                "sample_daily_cvar":weights[np.argmin(cvar)]}
    cash = .20
    rows=[]
    grid=[]
    for scenario in ("normal", "correlation_stress", "joint_crash"):
        c = corr if scenario=="normal" else np.full((3,3),.9)+np.eye(3)*.1
        covariance = c*np.outer(vols,vols)/252
        test_rng=np.random.default_rng(8675309)
        # Common normal innovations preserve matching across stress and policies.
        innovations=test_rng.standard_normal((200,252,3))
        logs=innovations @ np.linalg.cholesky(covariance).T - .5*np.diag(covariance)
        if scenario=="joint_crash":
            logs[:,126,:] += np.log(np.array([.85,.70,.65]))
        prices=np.exp(np.cumsum(logs,axis=1))
        for name,w in selected.items():
            initial_cost=.001*(1-cash)*np.abs(w-eq).sum()/2
            values=cash+(1-cash)*np.einsum("ntk,k->nt",prices,w)-initial_cost
            terminal=values[:,-1]-1
            curve=np.concatenate([np.ones((200,1)),values],axis=1)
            dd=np.max(1-curve/np.maximum.accumulate(curve,axis=1),axis=1)
            ret=(curve[:,1:]/curve[:,:-1]-1)
            annvol=np.std(ret,axis=1,ddof=1)*np.sqrt(252)
            cvarloss,tailcount=tail_loss(terminal)
            rows.append(dict(scenario=scenario,policy=name,cash_weight=cash,
                             qqq_risky_weight=float(w[0]),nvda_risky_weight=float(w[1]),tsla_risky_weight=float(w[2]),
                             mean_return=float(terminal.mean()),annualized_vol=float(annvol.mean()),
                             cvar95_loss=cvarloss,mean_drawdown=float(dd.mean()),
                             concentration=float(np.max(w)),initial_cost_fraction=float(initial_cost),
                             paths=200,cvar_tail_count=tailcount))
        if scenario=="normal":
            for cashlevel in (0,.2,.4,.6):
                for index,w in enumerate(weights):
                    cost=.001*(1-cashlevel)*np.abs(w-eq).sum()/2
                    returns=cashlevel+(1-cashlevel)*(prices[:,-1,:] @ w)-cost-1
                    cvarloss,_=tail_loss(returns)
                    grid.append(dict(cash_weight=cashlevel,weight_id=index,
                                     qqq_risky_weight=float(w[0]),nvda_risky_weight=float(w[1]),tsla_risky_weight=float(w[2]),
                                     mean_return=float(returns.mean()),cvar95_loss=cvarloss,
                                     theoretical_vol=float((1-cashlevel)*np.sqrt(w @ covariance @ w*252))))
    config={"training_seed":20261202,"test_seed":8675309,"training_days":252,"test_paths":200,"test_days":252,
            "assets":["QQQ","NVDA","TSLA"],"vols":vols.tolist(),"assumed_correlation":corr.tolist(),
            "cash_weight":cash,"risky_weight_bounds":[.1,.5],"grid_step":.05,
            "covariance_shrinkage_to_diagonal":.35,"drift":"zero arithmetic drift; log drift=-variance/2",
            "implementation":"initial allocation then buy-and-hold units; no free periodic rebalancing",
            "allocation_cost":"10bps times one-way turnover from matched equal-weight baseline; initial trading only",
            "selected_weights":{k:v.tolist() for k,v in selected.items()}}
    return rows,grid,config


def diagnostics():
    rent=[]
    for tvl in (100000,1000000,10000000):
        for sigma in (.2,.3459,.45,.8):
            floor=tvl*sigma*sigma/(8*252)
            for volume in (25000,100000,250000):
                cap=FEE*volume-3
                rent.append(dict(tvl=tvl,annual_sigma=sigma,fee_rate=FEE,daily_volume=volume,
                                 analytic_lvr_per_day=floor,current_rent=RENT_DAY,
                                 bidder_break_even_rent=cap,feasible_before_buffer=cap>=floor))
    residual=[]
    w=np.ones(3)/3
    sig=np.array([.20,.35,.40])
    factor=.25**2
    diagonal=float(np.sum(w*w*sig*sig))
    for rho in (0,.3,.6,.9):
        bound=factor+(1-rho)*diagonal+rho*float(w @ sig)**2
        residual.append(dict(residual_correlation_bound=rho,assumed_factor_sigma=.25,
                             annual_vol_bound=math.sqrt(bound),independent_residual_vol=math.sqrt(factor+diagonal)))
    return rent,residual


def plot_results(summary,portfolio,grid):
    normal=[r for r in summary if r["scenario"]=="normal" and r["policy"] in ("current_unseated", "current_seated", "selected_dynamic", "bro_inspired", "ideal_arb_auction")]
    fig,axs=plt.subplots(1,2,figsize=(13,5.8),constrained_layout=True)
    labels=[]
    for i,r in enumerate(normal,1):
        label=r["policy"].replace("current_","").replace("causal_","").replace("_"," ")
        labels.append(f"{i}: {label}")
        marker=f"${i}$"
        axs[0].scatter(r["all_demand_cost_bps"],r["lp_excess_hodl"]*100,s=100,marker=marker,label=labels[-1])
        axs[1].scatter(r["fill_rate"]*100,r["lp_cvar95_loss"]*100,s=100,marker=marker)
    axs[0].margins(x=.18,y=.18)
    axs[1].margins(x=.18,y=.18)
    fig.legend(labels,loc="outside lower center",ncol=4,fontsize=8)
    axs[0].set(xlabel="All-demand execution cost (bps; includes rerouting)",ylabel="LP excess versus HODL (% initial capital)",title="Observed trade-offs, 30 synthetic sessions")
    axs[1].set(xlabel="Orders filled by STARR (%)",ylabel="95% tail mean absolute LP loss (%)",title="Tail risk and participation (10 tail paths)")
    for ax in axs: ax.grid(alpha=.25)
    fig.savefig(FIG/"mechanism_tradeoffs.png",dpi=170)
    plt.close(fig)
    fig,axs=plt.subplots(1,2,figsize=(12,5),constrained_layout=True)
    for cash in (0,.2,.4,.6):
        points=[r for r in grid if r["cash_weight"]==cash]
        axs[0].scatter([r["theoretical_vol"]*100 for r in points],[r["cvar95_loss"]*100 for r in points],s=15,label=f"{cash:.0%} cash")
    axs[0].set(xlabel="Model annual volatility (%)",ylabel="95% tail mean annual loss (%)",title="Feasible allocation grid; no forecasted alpha")
    axs[0].legend()
    names=list(dict.fromkeys(r["policy"] for r in portfolio))
    x=np.arange(len(names))
    for j,scenario in enumerate(("normal","correlation_stress","joint_crash")):
        vals=[next(r["cvar95_loss"]*100 for r in portfolio if r["policy"]==name and r["scenario"]==scenario) for name in names]
        axs[1].bar(x+(j-1)*.25,vals,.25,label=scenario.replace("_"," "))
    axs[1].set_xticks(x,[n.replace("_"," ") for n in names],rotation=15,ha="right",fontsize=8)
    axs[1].set(ylabel="95% tail mean annual loss (%)",title="Same 20% cash; different initial allocations")
    axs[1].legend(fontsize=8)
    for ax in axs: ax.grid(axis="y",alpha=.25)
    fig.savefig(FIG/"allocation_risk.png",dpi=170)
    plt.close(fig)


def plot_pdf_panels(summary, portfolio):
    plt.rcParams.update({"font.size":11,"axes.titlesize":12,"axes.labelsize":11,"legend.fontsize":9})
    normal=[r for r in summary if r["scenario"]=="normal" and r["policy"] in ("current_unseated","current_seated","selected_dynamic","bro_inspired","ideal_arb_auction")]
    labels={"current_unseated":"Unseated","current_seated":"Seated","selected_dynamic":"Dynamic fee","bro_inspired":"BRO-inspired","ideal_arb_auction":"Ideal auction"}
    fig,ax=plt.subplots(figsize=(6.5,4.5),layout="constrained")
    for i,r in enumerate(normal,1):
        ax.scatter(r["all_demand_cost_bps"],r["lp_excess_hodl"]*100,s=110,marker=f"${i}$",label=f"{i}. {labels[r['policy']]}")
    ax.set(xlabel="All-demand execution cost (bps)",ylabel="LP excess vs HODL (% initial capital)",title="Synthetic LP / trader trade-offs")
    ax.margins(.2,.2)
    ax.grid(alpha=.25)
    ax.legend(loc="center left",bbox_to_anchor=(1.0,.5))
    fig.savefig(FIG/"pdf_mechanism_tradeoffs.png",dpi=220)
    plt.close(fig)
    fig,ax=plt.subplots(figsize=(6.5,3.9),layout="constrained")
    x=np.arange(3)
    for j,policy in enumerate(("equal_weight","shrinkage_min_variance")):
        data=[next(r for r in portfolio if r["scenario"]==scenario and r["policy"]==policy) for scenario in ("normal","correlation_stress","joint_crash")]
        vals=[r["cvar95_loss"]*100 for r in data]
        bars=ax.bar(x+(j-.5)*.32,vals,.32,label="Equal weight" if j==0 else "Shrinkage allocation")
        ax.bar_label(bars,fmt="%.1f",padding=3,fontsize=10)
    ax.set_xticks(x,["Normal","Correlation stress","Joint crash"])
    ax.set(ylabel="Annual 95% tail mean loss (%)",title="Matched 20% cash / 80% risky exposure",ylim=(0,65))
    ax.legend(loc="upper left")
    ax.grid(axis="y",alpha=.2)
    fig.savefig(FIG/"pdf_allocation_tail.png",dpi=220)
    plt.close(fig)


def main():
    started=time.time()
    OUT.mkdir(exist_ok=True)
    FIG.mkdir(exist_ok=True)
    selected,training,validation=choose_policy()
    policies=list(POLICIES)+[selected]
    print("Selected on training only:",asdict(selected),flush=True)
    rows=[]
    scenarios=[("normal",200),("jump",60),("thin_bond",60),("oracle_bias",60),
               ("stale_oracle",60),("market_closure",60),("low_volume",60),
               ("elastic_flow",60),("low_toxicity",60)]
    for scenario,count in scenarios:
        for seed in range(10000,10000+count):
            path=make_path(seed,scenario)
            for policy in policies:
                rows.append(simulate(path,policy))
        print(f"Finished {scenario}: {count} matched paths",flush=True)
    summary=summarize(rows)
    differences=paired(rows)
    portfolio,grid,alloc_config=allocations()
    rent,residual=diagnostics()
    write_csv(OUT/"paths.csv",rows)
    write_csv(OUT/"mechanisms.csv",summary)
    write_csv(OUT/"paired_differences.csv",differences)
    write_csv(OUT/"training_selection.csv",training)
    write_csv(OUT/"validation.csv",validation)
    write_csv(OUT/"allocations.csv",portfolio)
    write_csv(OUT/"allocation_grid.csv",grid)
    write_csv(OUT/"rent_feasibility.csv",rent)
    rerent=[]
    for policy in policies:
        if not policy.seated:
            continue
        sample=[r for r in rows if r["scenario"]=="normal" and r["policy"]==policy.name]
        mean_bidder=float(np.mean([r["bidder_pnl"] for r in sample]))
        reprice=(RENT_DAY*30+mean_bidder)/30
        rerent.append(dict(policy=policy.name,current_rent_per_day=RENT_DAY,
                           mean_break_even_rent_per_day=reprice,
                           lp_excess_hodl_after_mean_break_even_rent=float(np.mean([r["lp_excess_hodl"] for r in sample]))+mean_bidder/TVL,
                           mean_bidder_pnl_after_repricing=0.0,
                           bidder_loss_probability_after_repricing=float(np.mean([r["bidder_pnl"]-mean_bidder<0 for r in sample])),
                           method="exact internal-transfer postprocess; unchanged trading; no equilibrium or risk premium"))
    write_csv(OUT/"rent_redistribution.csv",rerent)
    write_csv(OUT/"residual_correlation.csv",residual)
    hashes={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in ("model.py","run.py","test_model.py")}
    metadata={"kind":"synthetic simulation; not market backtest or production verification",
              "repository_head":subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip(),
              "source_sha256":hashes,"numpy_version":np.__version__,"policies":[asdict(p) for p in policies],
              "selected_on":"20 training seeds100:119; validation500:519; test10000:10199",
              "scenarios":dict(scenarios),"sessions_per_path":30,"steps_per_session":STEPS_DAY,
              "time_convention":"24-hour synthetic sessions; annual volatility divided by252; not an exchange calendar",
              "initial_tvl":TVL,"basket_sigma_reference":SIGMA,"grade_D_sigma_reference":.45,
              "grade_fee":FEE,"seat_rent_per_session":RENT_DAY,"bidder_operating_cost_per_session":3,
              "outside_cost":"4bps + order_notional/100m fraction; unlimited outside capacity",
              "preference_tolerance":"exponential mean120bps; elastic stress mean12bps",
              "bro_limitations":"fixed-fee marginal-integral experiment; no REP, allowance controller, reserves or endogenous bond supply",
              "auction_limitations":"ideal 80% ex-post transfer of profitable-arbitrage surplus; not an actual auction or batch AMM",
              "allocation":alloc_config,"elapsed_seconds":time.time()-started,
              "max_accounting_residual":max(r["max_accounting_residual"] for r in rows)}
    (OUT/"metadata.json").write_text(json.dumps(metadata,indent=2)+"\n")
    (OUT/"summary.json").write_text(json.dumps({"mechanisms":summary,"allocations":portfolio,"paired":differences},indent=2)+"\n")
    plot_results(summary,portfolio,grid)
    plot_pdf_panels(summary,portfolio)
    print(f"Completed {len(rows)} policy-path evaluations in {time.time()-started:.1f}s; max ledger residual {metadata['max_accounting_residual']:.3g}",flush=True)

if __name__=="__main__": main()
