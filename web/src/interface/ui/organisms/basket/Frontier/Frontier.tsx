'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { clampMix, LAST_MIX, MODEL, peerOf, selectedPoint, type Selection } from '../../../../containers/basket/basketModel';
import styles from './Frontier.module.css';
import { Help } from '../../../atoms/Help/Help';

const H = 310;
const L = 38;
const R = 22;
const T = 20;
const B = 35;
const XMAX = 0.33;
const YMIN = 0.02;
const YMAX = 0.17;
const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
const diff = (x: number) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(2)} pp`;

export type FrontierProps = { symbol: string; selection: Selection; onSelect: (next: Selection) => void };

export function Frontier({ symbol, selection, onSelect }: FrontierProps) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => setW(Math.max(270, el.clientWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const x = (v: number) => L + (v / XMAX) * (w - L - R);
  const y = (r: number) => T + ((YMAX - r) / (YMAX - YMIN)) * (H - T - B);
  const p = selectedPoint(selection, symbol);
  const reference = peerOf(symbol);
  const comparison = MODEL.comparisons[symbol];
  const line = MODEL.frontier.map((q) => `${x(q.volatility)},${y(q.expectedReturn)}`).join(' ');
  const index = selection.kind === 'mix' ? selection.index : -1;
  const mixIndex = Math.max(index, 0);

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const target = event.target as Element;
    const peer = target.closest('[data-peer]')?.getAttribute('data-peer');
    if (peer) return onSelect({ kind: 'peer', symbol: peer });
    if (!target.closest('[data-frontier]')) return undefined;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const dist = (i: number) => Math.hypot(x(MODEL.frontier[i]!.volatility) - px, y(MODEL.frontier[i]!.expectedReturn) - py);
    return onSelect({ kind: 'mix', index: MODEL.frontier.reduce((best, _, i) => (dist(i) < dist(best) ? i : best), 0) });
  };
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { Home: 0, End: LAST_MIX, ArrowLeft: mixIndex - 1, ArrowRight: mixIndex + 1 };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect({ kind: 'mix', index: clampMix(next) });
  };

  const heading = selection.kind === 'peer' ? `${selection.symbol} only` : selection.kind === 'match' ? 'Return comparison' : 'Modeled mix';
  const match = selection.kind === 'match' ? (comparison?.sameExpectedReturn ? `Same expected return as ${symbol}` : `Meets or exceeds ${symbol} return`) : `Difference versus ${symbol}`;

  return (
    <>
      <p className={styles.intro}>Each point is a mix of baskets optimized for a chosen return. Inspect its weights, expected return and volatility under the same synthetic assumptions.</p>
      <div className={styles.grid}>
        <section aria-label="Efficient frontier">
          <div className={styles.top}>
            <span>Expected annual return <Help topic="expected" /></span>
            <span>Efficient frontier <Help topic="frontier" /></span>
          </div>
          <div ref={box} className={styles.chart} tabIndex={0} role="img" aria-label="Synthetic efficient frontier. Arrow keys choose optimized mixes; peer buttons inspect single baskets." onKeyDown={key}>
            <svg viewBox={`0 0 ${w} ${H}`} onClick={pick} aria-hidden="true">
              <defs>
                <clipPath id="frontierClip">
                  <rect x={L} y={T} width={w - L - R} height={H - T - B} />
                </clipPath>
              </defs>
              {[0.04, 0.08, 0.12, 0.16].map((v) => (
                <g key={v}>
                  <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="#a9d9e5" strokeOpacity=".13" />
                  <text x={L - 7} y={y(v) + 4} fill="#8aa7ae" fontSize="10" textAnchor="end">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              ))}
              {[0, 0.1, 0.2, 0.3].map((v) => (
                <text key={v} x={x(v)} y={H - 10} fill="#8aa7ae" fontSize="10" textAnchor="middle">
                  {Math.round(v * 100)}%
                </text>
              ))}
              <polyline points={line} stroke="#b5e2ec" fill="none" strokeWidth="2" clipPath="url(#frontierClip)" />
              <polyline data-frontier="true" points={line} stroke="transparent" fill="none" strokeWidth="24" style={{ pointerEvents: 'stroke', cursor: 'pointer' }} />
              {MODEL.peers.map((q) => {
                const own = q.symbol === symbol;
                const moon = q.symbol === 'MOONSHOT';
                return (
                  <g key={q.symbol} data-peer={q.symbol} style={{ cursor: 'pointer' }}>
                    <circle cx={x(q.volatility)} cy={y(q.expectedReturn)} r="13" fill="transparent" />
                    <circle cx={x(q.volatility)} cy={y(q.expectedReturn)} r={own ? 5 : 3.5} fill={own ? '#b5e2ec' : '#e2a575'} stroke="#051e25" strokeWidth="2" />
                    <text x={x(q.volatility) + (moon ? -6 : 7)} y={y(q.expectedReturn) + (own ? 17 : -8)} textAnchor={moon ? 'end' : 'start'} fill={own ? '#b5e2ec' : '#adc2c6'} fontSize={w < 400 ? 9 : 10}>
                      {q.symbol}
                    </text>
                  </g>
                );
              })}
              {selection.kind === 'match' && reference ? <line x1={x(reference.volatility)} y1={y(reference.expectedReturn)} x2={x(p.volatility)} y2={y(p.expectedReturn)} stroke="#e2a575" strokeWidth="1" strokeDasharray="4 4" /> : null}
              <line x1={x(p.volatility)} x2={x(p.volatility)} y1={y(p.expectedReturn)} y2={H - B} stroke="#b5e2ec" strokeDasharray="3 4" strokeOpacity=".4" style={{ pointerEvents: 'none' }} />
              <circle data-selected="true" cx={x(p.volatility)} cy={y(p.expectedReturn)} r="7" fill="#051e25" stroke="#b5e2ec" strokeWidth="2" style={{ pointerEvents: 'none' }} />
              <circle cx={x(p.volatility)} cy={y(p.expectedReturn)} r="2" fill="#b5e2ec" style={{ pointerEvents: 'none' }} />
            </svg>
          </div>
          <div className={styles.axis}>Annual volatility <Help topic="volatility" /></div>
          <div className={styles.legend}>
            <span>
              <i className={styles.swatch} />
              {MODEL.frontier.length} optimized mixes
            </span>
            <span>
              <i className={styles.dot} />
              Individual baskets
            </span>
            <span>
              <i className={styles.dot} data-reference="true" />
              Current {symbol}
            </span>
          </div>
          <label className={styles.rangeLabel} htmlFor="frontierRange">
            Choose a modeled mix
          </label>
          <input className={styles.range} id="frontierRange" type="range" min={0} max={LAST_MIX} step={1} value={mixIndex} onChange={(e) => onSelect({ kind: 'mix', index: Number(e.target.value) })} />
          <div className={styles.ends}>
            <span>Minimum variance</span>
            <span>Higher modeled return</span>
          </div>
          {comparison ? (
            <button type="button" className={styles.text} onClick={() => onSelect({ kind: 'match' })}>
              {comparison.sameExpectedReturn ? `Match ${symbol} return` : `Compare with ${symbol}`} →
            </button>
          ) : null}
          <div className={styles.controls}>
            <span>Inspect a standalone basket</span>
            <button type="button" className={styles.text} onClick={() => onSelect({ kind: 'mix', index: mixIndex })}>
              Back to mix
            </button>
          </div>
          <div className={styles.peers}>
            {MODEL.symbols.map((s) => {
              const active = selection.kind === 'peer' && selection.symbol === s;
              return (
                <button key={s} type="button" aria-pressed={active} data-active={active} onClick={() => onSelect({ kind: 'peer', symbol: s })}>
                  {s}
                  {s === symbol ? ' · current' : ''}
                </button>
              );
            })}
          </div>
          <details className={styles.assumptions}>
            <summary>Model assumptions and mathematics</summary>
            <p>Five whole baskets. Fully invested, long-only, no leverage; up to 100% in any basket. All expected returns and covariance assumptions are synthetic and separate from the illustrative history chart.</p>
            <p className={styles.formula}>Return = μᵀw · Volatility = √(wᵀΣw)</p>
            <p>For each target, minimize variance subject to weights summing to one, nonnegative weights and expected return meeting that target. The covariance is positive definite. The line joins 50 validated optima on the upper efficient branch; only solved points are selected.</p>
            <p>Matching a basket uses an additional exact optimization at its expected return, not the nearest chart point. BALLAST’s target is below the minimum-variance mix’s return, so that comparison can improve both dimensions. MOONSHOT is already the efficient endpoint in this model.</p>
            <p>No fees, gas or turnover costs are included. No mix is an investment recommendation, and nothing is traded or rebalanced.</p>
          </details>
        </section>
        <aside className={styles.inspector} aria-live="polite">
          <div className={styles.mode}>Synthetic assumptions · read-only</div>
          <h3>{heading}</h3>
          <dl>
            <div className={styles.metric}>
              <dt>Expected annual return <Help topic="expected" /></dt>
              <dd>{pct(p.expectedReturn)}</dd>
            </div>
            <div className={styles.metric}>
              <dt>Annual volatility <Help topic="volatility" /></dt>
              <dd>{pct(p.volatility)}</dd>
            </div>
          </dl>
          {reference ? (
            <div className={styles.comparison}>
              <strong>{match}</strong>
              <div className={styles.deltas}>
                <span>Return {diff(p.expectedReturn - reference.expectedReturn)}</span>
                <span>Volatility {diff(p.volatility - reference.volatility)}</span>
              </div>
              <p className={styles.foot}>{selection.kind === 'match' ? 'An exact constrained model result, not a recommendation.' : 'Both dimensions change. Lower volatility alone does not mean the same return.'}</p>
            </div>
          ) : (
            <p className={styles.foot}>{symbol} is not one of the modeled baskets, so no deltas are shown.</p>
          )}
          <div className={styles.weights}>
            <div className={styles.small}>Basket allocation <Help topic="allocation" /></div>
            {MODEL.symbols.map((s, i) => {
              const weight = p.weights[i] ?? 0;
              return (
                <div key={s} className={styles.weight}>
                  <span>{s}</span>
                  <span className={styles.track}>
                    <i style={{ width: `${weight * 100}%` }} />
                  </span>
                  <b>{(weight * 100).toFixed(1)}%</b>
                </div>
              );
            })}
          </div>
          <p className={styles.note}>A model, not a recommendation. Expected return is not a promised yield. No trade or rebalance will be submitted.</p>
        </aside>
      </div>
    </>
  );
}
