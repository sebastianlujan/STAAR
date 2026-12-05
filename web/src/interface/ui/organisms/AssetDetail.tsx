import { ASSET_LABEL, assetStats } from '../../containers/basketModel';
import styles from './AssetDetail.module.css';
import { Help } from '../atoms/Help';
import { ws } from './Workspace';

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function tinyLine(values: readonly number[]) {
  const w = 480;
  const h = 180;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => 5 + (i / (values.length - 1)) * (w - 10);
  const y = (v: number) => 16 + ((max - v) / span) * (h - 38);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Illustrative asset value history">
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="#b5e2ec" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export type AssetDetailProps = { symbol: string; basket: string; weight: number | null; units?: string; demo?: boolean; backLabel: string; onBack: () => void };

// illustrative data only: change and volatility come from the synthetic history; pool liquidity is never shown as asset liquidity
export function AssetDetail({ symbol, basket, weight, units, demo = false, backLabel, onBack }: AssetDetailProps) {
  const data = assetStats(symbol);
  return (
    <div className={styles.asset}>
      <div className={styles.mark}>Illustrative asset data</div>
      <h3 className={styles.title}>{symbol}</h3>
      {data ? <div className={styles.name}>{data.name}</div> : null}
      {data ? <p className={styles.description}>{data.description}</p> : null}
      {data ? (
        <>
          <dl className={styles.stats}>
            <div>
              <dt>Example value / token</dt>
              <dd>{data.exampleValueUsd === null ? '—' : usd(data.exampleValueUsd)}</dd>
            </div>
            <div>
              <dt>Weight in {basket}</dt>
              <dd>{weight === null ? '—' : `${(weight * 100).toFixed(1)}%`}</dd>
            </div>
            <div>
              <dt>1M change · example</dt>
              <dd data-direction={data.change >= 0 ? 'up' : 'down'}>
                {data.change > 0 ? '+' : ''}
                {data.change.toFixed(2)}%
              </dd>
            </div>
            <div>
              <dt>Annualized volatility <Help topic="volatility" /></dt>
              <dd>{(data.volatility * 100).toFixed(1)}%</dd>
            </div>
          </dl>
          <div className={styles.chart}>{tinyLine(data.values)}</div>
          <div className={styles.caption}>
            <span>{data.dates[0]}</span>
            <span>{data.dates[1]}</span>
          </div>
          <p className={styles.foot}>{ASSET_LABEL} Volatility is calculated from 252 illustrative daily returns.</p>
        </>
      ) : (
        <div className={styles.empty}>Price and history are not available for this asset in the example dataset.</div>
      )}
      <div className={ws.flowLine} style={{ marginTop: 24 }}><span>{demo ? 'Example units' : 'Units'} in one {basket} share</span><strong>{units ?? 'Unavailable'} {units ? symbol : ''}</strong></div>
      <p className={styles.foot}>The linked token is an underlying asset. Buying {basket} gives the combined basket exposure, not this asset alone.</p>
      <button type="button" className={styles.back} onClick={onBack}>
        {backLabel}
      </button>
    </div>
  );
}
