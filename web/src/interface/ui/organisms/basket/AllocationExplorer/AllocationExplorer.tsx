'use client';

import { useState } from 'react';
import { allocationIsStale, pointWithinBudget, type AllocationPoint, type AllocationReady, type AllocationSnapshot } from '../../../../../domain/allocation';
import styles from './AllocationExplorer.module.css';

const percent = (value: number | null) => value === null ? 'Unknown' : `${(value * 100).toFixed(2)}%`;
const decimal = (value: number | null) => value === null ? '—' : value.toFixed(2);
export type AllocationControls = { amount: number; cap?: number };
export type AllocationExplorerProps = {
  snapshot: AllocationSnapshot | null;
  busy: boolean;
  controls: AllocationControls;
  onCompare: (controls: AllocationControls) => void;
  now: number;
};

export function AllocationExplorer({ snapshot, busy, controls, onCompare, now }: AllocationExplorerProps) {
  const [amount, setAmount] = useState(String(controls.amount));
  const [cap, setCap] = useState(controls.cap === undefined ? '' : String(controls.cap * 100));
  return <section className={styles.section} aria-labelledby="allocation-heading" aria-busy={busy}>
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>INVESTOR TOOLS · PREVIEW</p><h2 id="allocation-heading">Compare allocations</h2></div>
      <p className={styles.note}>Explore estimated return and risk. Basket units and onchain grades stay unchanged.</p>
    </div>
    <form className={styles.controls} onSubmit={(event) => {
      event.preventDefault();
      const dollars = Number(amount), weightCap = cap === '' ? undefined : Number(cap) / 100;
      if (Number.isFinite(dollars) && dollars > 0 && dollars <= 1e12 && (weightCap === undefined || Number.isFinite(weightCap) && weightCap > 0 && weightCap <= 1)) {
        onCompare({ amount: dollars, cap: weightCap });
      }
    }}>
      <label>Investment amount (USD)<input type="number" required min="0.01" max="1000000000000" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label>Maximum per asset (%)<input type="number" min="0.01" max="100" step="0.01" placeholder="Default: 40% or 1/N" value={cap} onChange={(e) => setCap(e.target.value)} /></label>
      <button type="submit" disabled={busy}>{busy ? 'Calculating…' : 'Update comparison'}</button>
    </form>
    {snapshot === null && <p role="status">Loading allocation analysis…</p>}
    {snapshot && snapshot.status !== 'ready' && <p role={snapshot.status === 'insufficient' ? 'status' : 'alert'}>{snapshot.reason}</p>}
    {snapshot?.status === 'ready' && <ReadyExplorer key={`${snapshot.snapshotId}:${snapshot.cap}:${snapshot.amount}`} snapshot={snapshot} now={now} />}
  </section>;
}

export function ReadyExplorer({ snapshot, now }: { snapshot: AllocationReady; now: number }) {
  const initial = pointWithinBudget(snapshot, snapshot.current.volatility);
  const [budget, setBudget] = useState(snapshot.current.volatility);
  const [selection, setSelection] = useState(initial?.id ?? snapshot.highlights.minimumRisk);
  const selected = snapshot.frontier.find((point) => point.id === selection) ?? snapshot.frontier[0]!;
  const stale = allocationIsStale(snapshot, now);
  const all = [...snapshot.frontier, snapshot.current, snapshot.equal];
  const maxVol = Math.max(...all.map((point) => point.volatility), 0.01) * 1.1;
  const lowest = Math.min(...all.map((point) => point.expectedReturn), 0);
  const highest = Math.max(...all.map((point) => point.expectedReturn), 0.01);
  const spread = Math.max(highest - lowest, 0.02);
  const minReturn = lowest - spread * 0.1, maxReturn = highest + spread * 0.1;
  const x = (point: AllocationPoint) => 64 + point.volatility / maxVol * 510;
  const y = (point: AllocationPoint) => 270 - (point.expectedReturn - minReturn) / (maxReturn - minReturn) * 230;
  const pick = (point: AllocationPoint) => { setSelection(point.id); setBudget(point.volatility); };
  const feasible = pointWithinBudget(snapshot, budget);
  const highlights = [
    ['Minimum risk', snapshot.highlights.minimumRisk],
    ['Highest modeled return', snapshot.highlights.highestReturn],
    ['Highest return / risk', snapshot.highlights.bestReturnToRisk],
  ] as const;
  return <>
    <p className={styles.provenance} role="status">
      {snapshot.source === 'demo' ? 'Synthetic demo · not market evidence' : 'Observed feed history'}
      {' · '}{snapshot.sampleCount} daily returns · {snapshot.historyEnd}
      {snapshot.confidence === 'limited' && ' · Limited history'}{stale && ' · Stale history — comparison only'}
    </p>
    {snapshot.frontier.every((point) => point.expectedReturn <= 0) && <p className={styles.warning}>All candidate expected returns are nonpositive. No positive-return allocation is recommended.</p>}
    <div className={styles.workspace}>
      <div>
        <div className={styles.actions}>{highlights.map(([label, id]) => <button type="button" key={label} disabled={id === null} aria-pressed={selection === id} onClick={() => { const point = snapshot.frontier.find((p) => p.id === id); if (point) pick(point); }}>{label}</button>)}</div>
        <svg className={styles.chart} viewBox="0 0 620 330" role="group" aria-label="Estimated annual return versus annualized volatility. Select a solved allocation or use the table below.">
          <text x="64" y="18">Estimated annual return</text>
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => <g key={fraction}>
            <line x1="64" x2="574" y1={270 - 230 * fraction} y2={270 - 230 * fraction} className={styles.gridline} />
            <text x="58" y={274 - 230 * fraction} textAnchor="end">{((minReturn + fraction * (maxReturn - minReturn)) * 100).toFixed(0)}%</text>
            <text x={64 + fraction * 510} y="290" textAnchor="middle">{(fraction * maxVol * 100).toFixed(0)}%</text>
          </g>)}
          <text x="320" y="320" textAnchor="middle">Annualized volatility →</text>
          {snapshot.frontier.map((point, index) => <g key={point.id} role="button" tabIndex={0}
            aria-label={`Allocation ${index + 1}: return ${percent(point.expectedReturn)}, volatility ${percent(point.volatility)}`}
            aria-pressed={point.id === selected.id} className={styles.point} onClick={() => pick(point)}
            onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(point); } }}>
            <circle cx={x(point)} cy={y(point)} r="10" fill="transparent" />
            <circle cx={x(point)} cy={y(point)} r={point.id === selected.id ? 7 : 3.5} className={point.id === selected.id ? styles.selected : styles.candidate} />
          </g>)}
          <rect x={x(snapshot.current) - 5} y={y(snapshot.current) - 5} width="10" height="10" className={styles.current} />
          <text x={Math.min(x(snapshot.current) + 9, 520)} y={y(snapshot.current) - 10}>Current basket</text>
        </svg>
        <label className={styles.budget}>Risk budget: {percent(budget)} volatility
          <input aria-label="Risk budget" type="range" min="0" max={maxVol} step="0.0001" value={budget} onChange={(event) => {
            const value = Number(event.target.value); setBudget(value);
            const point = pointWithinBudget(snapshot, value); if (point) setSelection(point.id);
          }} />
        </label>
        {!feasible && <p role="status">No candidate meets this risk budget. The selected allocation exceeds it.</p>}
      </div>
      <aside className={styles.inspector} aria-label="Selected allocation">
        <h3>Selected allocation</h3>
        <div className={styles.metric}><span>Estimated annual return</span><strong>{percent(selected.expectedReturn)}</strong></div>
        <div className={styles.metric}><span>Annualized volatility</span><strong>{percent(selected.volatility)}</strong></div>
        <p className={styles.note}>Current → selected · risk contribution</p>
        {snapshot.assets.map((asset, index) => <div className={styles.weight} key={asset.token}>
          <div><strong>{asset.symbol}</strong><span>{percent(snapshot.current.weights[index]!)} → {percent(selected.weights[index]!)}</span></div>
          <div className={styles.bar}><span style={{ width: `${selected.weights[index]! * 100}%` }} /></div>
          <small>{percent(selected.riskContributions[index]!)} of modeled variance · ${((selected.weights[index] ?? 0) * snapshot.amount).toLocaleString(undefined, { maximumFractionDigits: 0 })}</small>
        </div>)}
        <p className={styles.note}>Maximum per asset: {percent(snapshot.cap)}. Preview only; applying weights requires a new basket version.</p>
      </aside>
    </div>
    <div className={styles.tableWrap}><table><caption>Current, equal-weight and selected allocation</caption>
      <thead><tr><th scope="col">Metric</th><th scope="col">Current basket</th><th scope="col">Equal weights</th><th scope="col">Selected</th></tr></thead>
      <tbody>{[
        ['Estimated annual return', (p: AllocationPoint) => percent(p.expectedReturn)],
        ['Estimated net annual return', (p: AllocationPoint) => percent(p.netReturn)],
        ['Annualized volatility', (p: AllocationPoint) => percent(p.volatility)],
        ['Return / volatility', (p: AllocationPoint) => decimal(p.returnToRisk)],
        ['Historical beta vs SPY', (p: AllocationPoint) => decimal(p.beta)],
        ['Historical buy-and-hold return', (p: AllocationPoint) => percent(p.historicalReturn)],
        ['Historical maximum drawdown', (p: AllocationPoint) => percent(p.maxDrawdown)],
        ['Daily CVaR95 loss', (p: AllocationPoint) => `${percent(p.dailyCvar95)} (${p.tailCount} tail days)`],
      ].map(([label, format]) => <tr key={label as string}><th scope="row">{label as string}</th>{[snapshot.current, snapshot.equal, selected].map((point) => <td key={point.id}>{(format as (p: AllocationPoint) => string)(point)}</td>)}</tr>)}</tbody>
    </table></div>
    <p className={styles.note}>Execution and migration costs: {snapshot.costs === null ? 'unknown; net ranking is unavailable.' : `$${snapshot.costs.entryUsd + snapshot.costs.exitUsd + snapshot.costs.migrationUsd} total, deducted once.`} SPY historical return: {percent(snapshot.benchmark.historicalReturn)}.</p>
    <details className={styles.details}><summary>All solved allocations · accessible chart table</summary><div className={styles.tableWrap}><table>
      <thead><tr><th>Allocation</th><th>Expected return</th><th>Volatility</th><th>Selection</th></tr></thead>
      <tbody>{snapshot.frontier.map((point, index) => <tr key={point.id}><th scope="row">{index + 1}</th><td>{percent(point.expectedReturn)}</td><td>{percent(point.volatility)}</td><td><button type="button" aria-pressed={point.id === selection} onClick={() => pick(point)}>Select {index + 1}</button></td></tr>)}</tbody>
    </table></div></details>
    <details className={styles.details}><summary>Methodology and data</summary>
      <p>Long-only, fully invested, no leverage. Expected arithmetic daily returns are shrunk 50% toward the cross-sectional mean and multiplied by 252. Ledoit–Wolf covariance uses up to 252 contiguous daily returns; at least 60 are required. Estimates do not include unverified dividends or LP fees.</p>
      <p>The one-year estimate holds today’s weights for the mean/variance comparison. Historical results replay fixed units: the current basket uses its actual units, while candidate and equal-weight portfolios start at their displayed weights and drift. Historical outcomes are not forecasts. A positive return-to-volatility ratio is not a guarantee or a risk-free Sharpe ratio.</p>
      <p>Daily CVaR95 averages the worst 5% of observed daily returns. Small tail samples are uncertain; negative loss means even the tail days gained. Risk contributions can be negative for hedging assets. Missing days reset the usable history; no gaps are stitched together.</p>
      <p>Model {snapshot.modelVersion} · {snapshot.historyStart} to {snapshot.historyEnd} · {snapshot.missingCount} missing observations · {snapshot.solver.failures} failed targets of {snapshot.solver.targets}. Solver tolerance {snapshot.solver.tolerance}. Only validated, nondominated solved points are displayed.</p>
      <p>Collected {snapshot.asOf} · block {snapshot.block ?? 'synthetic'} · snapshot <span className={styles.hash}>{snapshot.snapshotId}</span></p>
      <p>This model does not change the onchain grade or freeze rules. Stale history remains a historical comparison. Token basis, issuer risk and executable liquidity are not captured by covariance alone.</p>
    </details>
  </>;
}
