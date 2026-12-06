import { useId } from 'react';
import { ASSET_NAMES } from '../../../../../domain/assetInfo';
import { Help } from '../../../atoms/Help';
import { Icon } from '../../../atoms/Icon';
import type { ExplainerView } from '../../../../../domain/explain';
import styles from './BasketExplainers.module.css';

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const width = (x: number | null) => `${Math.min(Math.max(x ?? 0, 0), 1) * 100}%`;

export type BasketExplainersProps = { legs: ExplainerView['legs']; symbols: Readonly<Record<string, string>>; onOpenAsset?: (symbol: string) => void; title?: string; onOpenComposition?: () => void; note?: string; composition?: string; demo?: boolean };

export function BasketExplainers({ legs, symbols, onOpenAsset, title = 'Inside the basket', onOpenComposition, composition, demo = false, note = 'Open an asset for its history and role. Capital weights use reference prices; risk shares come from the grade’s volatility inputs.' }: BasketExplainersProps) {
  const headingId = useId();
  return (
    <section className={styles.panel} data-composition={!!composition} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId}>{onOpenComposition ? <button type="button" className={styles.titleButton} onClick={onOpenComposition} aria-haspopup="dialog">{title} <Icon name="arrow" size={16} aria-hidden="true" /></button> : title}</h2>
        {composition ? <span className={styles.symbol}>{composition}</span> : <p className={styles.legend}>
          <span data-kind="weight">Allocation</span>
          <span data-kind="risk">Risk share</span>
        </p>}
      </div>
      {composition ? <p className={styles.intro}>Open an asset to inspect its role, {demo ? 'example ' : ''}history and share of the basket.</p> : null}
      <table className={styles.table}>
        <caption className={styles.srOnly}>Capital allocation and risk contribution by asset</caption>
        <thead>
          <tr>
            <th>Asset</th>
            <th className={styles.right}>{composition ? 'Capital' : 'Allocation'} <Help topic="allocation" /></th>
            <th className={styles.right}>Risk share <Help topic="riskShare" /></th>
          </tr>
        </thead>
        <tbody>
          {legs.map(({ token, weight, share }) => {
            const symbol = symbols[token.toLowerCase()] ?? token.slice(0, 8);
            return (
              <tr key={token} data-open={onOpenAsset ? 'true' : undefined} onClick={onOpenAsset ? () => onOpenAsset(symbol) : undefined}>
                <td>
                  {onOpenAsset ? (
                    <button type="button" className={`${styles.asset} ${styles.open}`} aria-label={`Inspect ${symbol}`} onClick={(event) => { event.stopPropagation(); onOpenAsset(symbol); }}>
                      <span className={styles.dot} aria-hidden="true">
                        {symbol.slice(0, 1)}
                      </span>
                      <span><strong>{symbol}</strong><span className={styles.assetName}>{ASSET_NAMES[symbol] ?? symbol}</span></span>
                      <span className={styles.chevron} aria-hidden="true">
                        ↗
                      </span>
                    </button>
                  ) : (
                    <span className={styles.asset}>
                      <span className={styles.dot} aria-hidden="true">
                        {symbol.slice(0, 1)}
                      </span>
                      <span><strong>{symbol}</strong><span className={styles.assetName}>{ASSET_NAMES[symbol] ?? symbol}</span></span>
                    </span>
                  )}
                </td>
                <td className={styles.bar}>
                  <span>
                    {pct(weight)}
                    <i aria-hidden="true">
                      <b style={{ width: width(weight) }} />
                    </i>
                  </span>
                </td>
                <td className={styles.bar} data-kind="risk">
                  <span>
                    {share === null ? 'n/a' : pct(share)}
                    <i aria-hidden="true">
                      <b style={{ width: width(share) }} />
                    </i>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={styles.foot}>{note}</p>
    </section>
  );
}
