import { ASSET_LABEL, assetStats, type AssetHistory } from '../../../../containers/shared/basketModel';
import styles from './AssetDetail.module.css';
import { Help } from '../../../atoms/Help';
import { ws } from '../../shared/Workspace/Workspace';

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function tinyLine(values: readonly number[], label: string) {
  const w = 480;
  const h = 180;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => 5 + (i / (values.length - 1)) * (w - 10);
  const y = (v: number) => 16 + ((max - v) / span) * (h - 38);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="#b5e2ec" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

// history: the live 1M leg prices, 'loading' while they are read; demo ignores it and charts the example fixture
export type AssetDetailProps = { symbol: string; basket: string; weight: number | null; units?: string; demo?: boolean; history?: AssetHistory | null | 'loading'; backLabel: string; onBack: () => void };

// pool liquidity is never shown as asset liquidity
export function AssetDetail({ symbol, basket, weight, units, demo = false, history = null, backLabel, onBack }: AssetDetailProps) {
  const info = assetStats(symbol);
  const data = demo ? info && { ...info, value: info.exampleValueUsd } : history;
  return (
    <div className={styles.asset}>
      {demo ? <div className={styles.mark}>Illustrative asset data</div> : null}
      <h3 className={styles.title}>{symbol}</h3>
      {info ? <div className={styles.name}>{info.name}</div> : null}
      {info ? <p className={styles.description}>{info.description}</p> : null}
      {data === 'loading' ? (
        <p className={styles.empty} role="status">Loading the 1M price history.</p>
      ) : data ? (
        <>
          <dl className={styles.stats}>
            <div>
              <dt>{demo ? 'Example value / token' : 'Value / token'}</dt>
              <dd>{data.value === null ? 'Unavailable' : usd(data.value)}</dd>
            </div>
            <div>
              <dt>Weight in {basket}</dt>
              <dd>{weight === null ? '—' : `${(weight * 100).toFixed(1)}%`}</dd>
            </div>
            <div>
              <dt>{demo ? '1M change · example' : '1M change'}</dt>
              <dd data-direction={data.change >= 0 ? 'up' : 'down'}>
                {data.change > 0 ? '+' : ''}
                {data.change.toFixed(2)}%
              </dd>
            </div>
            <div>
              <dt>Annualized volatility <Help topic="volatility" /></dt>
              <dd>{data.volatility === null ? 'Unavailable' : `${(data.volatility * 100).toFixed(1)}%`}</dd>
            </div>
          </dl>
          <div className={styles.chart}>{tinyLine(data.values, demo ? 'Illustrative asset value history' : `${symbol} oracle price history`)}</div>
          <div className={styles.caption}>
            <span>{data.dates[0]}</span>
            <span>{data.dates[1]}</span>
          </div>
          <p className={styles.foot}>{demo ? `${ASSET_LABEL} Volatility is calculated from 252 illustrative daily returns.` : 'Oracle prices over the last month. Volatility needs at least 252 observations. No asset-liquidity estimate is supplied.'}</p>
        </>
      ) : (
        <div className={styles.empty}>Price and history are not available for this asset{demo ? ' in the example dataset' : ''}.</div>
      )}
      <div className={ws.flowLine} style={{ marginTop: 24 }}><span>{demo ? 'Example units' : 'Units'} in one {basket} share</span><strong>{units ?? 'Unavailable'} {units ? symbol : ''}</strong></div>
      <p className={styles.foot}>The linked token is an underlying asset. Buying {basket} gives the combined basket exposure, not this asset alone.</p>
      <button type="button" className={styles.back} onClick={onBack}>
        {backLabel}
      </button>
    </div>
  );
}
