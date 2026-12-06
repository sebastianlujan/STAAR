'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Help } from '../../../atoms/Help';
import type { GateState } from '../../../atoms/ComingSoon';
import { CapabilityGate } from '../../../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../../../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus';
import { CollectList, type CollectItem } from '../CollectList/CollectList';
import { Arrow, ws } from '../Workspace/Workspace';
import styles from './Portfolio.module.css';

export type HoldingRow = { key: string; symbol: string; balance: string; value: string; href: string };
export type PositionGroupView = { key: string; symbol: string; positions: readonly PositionItemProps[] };
export type CapitalView = { total: string; note: string; parts: readonly { label: string; amount: string; share: number }[] };
export type PortfolioProps = {
  capital?: CapitalView;
  holdings: readonly HoldingRow[];
  positions: readonly PositionGroupView[];
  positionsGate: GateState;
  escrow: string;
  collect: readonly CollectItem[];
  busy: boolean;
  status: TxStatusProps | null;
};

const BAND: Readonly<Record<string, string>> = { Cash: '#78949b', Baskets: '#b5e2ec', 'LP capital': '#54818d', 'Bid escrow': '#e2a575', 'Outbid refund': '#e2a575', Unclaimed: '#a9d9c1' };

export function PortfolioTop({ capital, eyebrow, basketResult = 'Unavailable', earnings = 'Unavailable', up = false }: { capital: CapitalView; eyebrow?: string; basketResult?: string; earnings?: string; up?: boolean }) {
  return (
    <>
      <div className={styles.headline}>
        <div>
          {eyebrow ? <div className={styles.mark}>{eyebrow}</div> : null}
          <div className={styles.label}>Account value <Help topic="equity" /></div>
          <div className={styles.price}>{capital.total}</div>
          <p className={`${styles.meta} ${up ? styles.positive : ''}`}>{capital.note}</p>
        </div>
        <div className={styles.results}>
          <div>
            <div className={styles.label}>Basket result <Help topic="pnl" /></div>
            <div className={`${styles.result} ${up ? styles.positive : ''}`}>{basketResult}</div>
          </div>
          <div>
            <div className={styles.label}>Net earnings <Help topic="earnings" /></div>
            <div className={styles.result}>{earnings}</div>
          </div>
        </div>
      </div>
      <section className={styles.distribution} aria-label="Where your capital is">
        <div>
          <h2>Where your capital is</h2>
          <p>Deposits and escrow are assets, not earnings.</p>
        </div>
        <div>
          <div className={styles.band} aria-hidden="true">
            {capital.parts.map((part) => (
              <i key={part.label} style={{ width: `${part.share}%`, background: BAND[part.label] ?? 'var(--sub)' }} />
            ))}
          </div>
          <div className={styles.breakdown}>
            {capital.parts.map((part) => (
              <div key={part.label}>
                <div className={styles.meta}>{`${part.label} · ${part.share.toFixed(1)}%`}</div>
                <strong>{part.amount}</strong>
              </div>
            ))}
            {capital.parts.length === 0 ? <p className={styles.meta}>No priced balance yet.</p> : null}
          </div>
        </div>
      </section>
    </>
  );
}

export function Portfolio({ capital, holdings, positions, positionsGate, escrow, collect, busy, status }: PortfolioProps) {
  const owed = collect.filter((item) => item.kind === 'owed');
  return (
    <div className={styles.portfolio}>
      {capital ? <PortfolioTop capital={capital} /> : null}
      <section className={styles.section} aria-label="Basket holdings">
        <div className={styles.sectionTitle}><h2>Basket holdings</h2><span>Valued at the pool price</span></div>
        {holdings.length > 0 ? (
          <table className={styles.table}>
            <caption className={styles.srOnly}>Basket holdings, value and result</caption>
            <thead>
              <tr>
                <th>Basket</th>
                <th className={`${styles.right} ${styles.secondary}`}>Shares</th>
                <th className={styles.right}>Value</th>
                <th className={`${styles.right} ${styles.secondary}`}>Cost <Help topic="cost" /></th>
                <th className={styles.right}>Unrealized <Help topic="pnl" /></th>
              </tr>
            </thead>
            <tbody>
              {holdings.map(({ key, symbol, balance, value, href }) => (
                <tr key={key}>
                  <td>
                    <Link href={href} className={styles.holdingLink} aria-label={`Open ${symbol}`}><strong>{symbol}</strong></Link>
                    <div className={styles.holdingSub}>{balance}</div>
                  </td>
                  <td className={`${styles.right} ${styles.secondary}`}>{balance.split(' ')[0]}</td>
                  <td className={styles.right}>{value}</td>
                  <td className={`${styles.right} ${styles.secondary}`}>Unavailable</td>
                  <td className={styles.right}>Unavailable</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className={ws.empty}>
            <h2 className={ws.sans}>Your first basket starts here</h2>
            <p>Preview a buy to add a position and see its value.</p>
            <Link className={`${ws.button} ${ws.primary}`} href="/app/b/TECH">Explore TECH <Arrow /></Link>
          </div>
        )}
        <p className={styles.foot}>Cost basis and result stay unavailable: earlier trades and transfers are not read, so no profit or loss is shown. The pool price is not an executable liquidation quote.</p>
      </section>
      {positions.length > 0 ? (
        <section className={styles.section} aria-label="Liquidity positions">
          <h2>Liquidity positions</h2>
          <p className={styles.meta}>Principal you supplied. Fees and rent it earns are listed under earnings, not added here.</p>
          <CapabilityGate capability={positionsGate}>
            {positions.map((group) => (
              <ul key={group.key} className={styles.list} aria-label={`${group.symbol} positions`}>
                {group.positions.map((position) => (
                  <PositionItem key={position.id} {...position} />
                ))}
              </ul>
            ))}
          </CapabilityGate>
        </section>
      ) : null}
      <section className={`${styles.section} ${styles.returns}`} aria-label="Returns and earnings">
        <div className={styles.sectionTitle}><h2>Returns and earnings</h2><Help topic="earnings" /></div>
        <div className={styles.earnings}>
          <div className={styles.group}><h3>Investing</h3><ResultLine label="Unrealized basket result" value="Unavailable" /><ResultLine label="Realized basket result" value="Unavailable" /><ResultLine label="Recorded swap fees" value="Unavailable" /><p className={styles.foot}>Complete acquisition and transaction history is not available.</p></div>
          <div className={styles.group}><h3>Liquidity provision</h3><ResultLine label="Swap fees earned" value="Unavailable" /><ResultLine label="Rent received" value="Unavailable" /><ResultLine label="Unclaimed fees" value="Unavailable" /><p className={styles.foot}>Accrued LP income is not read. Use an owned position's claim action to collect it.</p></div>
          <div className={styles.group}><h3>Fee rights</h3><ResultLine label="Swap fees received" value="Unavailable" /><ResultLine label="Seat rent paid" value="Unavailable" /><ResultLine label="Pending-bid escrow" value={escrow} /><CollectList items={collect.filter((item) => item.kind !== 'owed')} busy={busy} /><p className={styles.foot}>A bid is not an active seat or a rent expense.</p></div>
        </div>
        {owed.length > 0 ? (
          <div className={styles.group}><h3>Owed legs</h3><CollectList items={owed} busy={busy} /><p className={styles.foot}>Held for you by a vault after a redeem. Claiming moves assets you already own; it does not add income.</p></div>
        ) : null}
      </section>
      {status ? <TxStatus {...status} /> : null}
    </div>
  );
}

// LLD §14 seed: kept separate from live reads; a fee claim moves recognized assets only.
const EXAMPLE_ROWS = [
  ['TECH', '2', '$2,488.28', '$2,420.00', '+$68.28'],
  ['MEGA', '2', '$1,593.24', '$1,500.00', '+$93.24'],
] as const;
const usd = (value: number) => value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const exampleCapital = (claimed: boolean): CapitalView => ({
  total: '$10,174.32', note: '+$174.32 vs $10,000 example capital',
  parts: [
    { label: 'Cash', amount: claimed ? 4092.8 : 4080 },
    { label: 'Baskets', amount: 4081.52 },
    { label: 'LP capital', amount: 2000 },
    { label: 'Unclaimed', amount: claimed ? 0 : 12.8 },
  ].filter((part) => part.amount > 0).map((part) => ({ ...part, share: part.amount / 10174.32 * 100, amount: usd(part.amount) })),
});
function ResultLine({ label, value }: { label: string; value: string }) {
  return <div className={styles.resultLine}><span>{label}</span><strong>{value}</strong></div>;
}

export function ExamplePortfolio({ onExit }: { onExit: () => void }) {
  const [claimed, setClaimed] = useState(false);
  useEffect(() => {
    // The example also works without storage.
    try { setClaimed(sessionStorage.getItem('starr:example-fees-claimed') === '1'); } catch { return; }
  }, []);
  const claim = () => {
    setClaimed(true);
    // Keep the current example state when storage is unavailable.
    try { sessionStorage.setItem('starr:example-fees-claimed', '1'); } catch { return; }
  };
  return (
    <div className={styles.portfolio} aria-label="Example portfolio">
      <PortfolioTop capital={exampleCapital(claimed)} basketResult="+$161.52" earnings="$12.80" up />
      <section className={styles.section} aria-label="Example basket holdings">
        <div className={styles.sectionTitle}><h2>Basket holdings</h2><span>Valued at reference value</span></div>
        <table className={styles.table}>
          <caption className={styles.srOnly}>Example basket holdings, acquisition cost and unrealized result</caption>
          <thead><tr><th>Basket</th><th className={`${styles.right} ${styles.secondary}`}>Shares</th><th className={styles.right}>Value</th><th className={`${styles.right} ${styles.secondary}`}>Cost <Help topic="cost" /></th><th className={styles.right}>Unrealized <Help topic="pnl" /></th></tr></thead>
          <tbody>{EXAMPLE_ROWS.map(([symbol, shares, value, cost, result]) => <tr key={symbol}>
            <td><Link className={styles.holdingLink} href={`/app/b/${symbol}`}><strong>{symbol}</strong></Link><div className={styles.holdingSub}>{shares} shares</div></td>
            <td className={`${styles.right} ${styles.secondary}`}>{shares}</td><td className={styles.right}>{value}</td><td className={`${styles.right} ${styles.secondary}`}>{cost}</td><td className={`${styles.right} ${styles.positive}`}>{result}</td>
          </tr>)}</tbody>
        </table>
        <p className={styles.foot}>Average-cost example ledger. Reference valuation is not an executable liquidation quote.</p>
      </section>
      <section className={`${styles.section} ${styles.returns}`} aria-label="Example earnings">
        <div className={styles.sectionTitle}><h2>Returns and earnings</h2><Help topic="earnings" /></div>
        <div className={styles.earnings}>
          <div className={styles.group}><h3>Investing</h3><ResultLine label="Unrealized basket result" value="+$161.52" /><ResultLine label="Realized basket result" value="$0.00" /><ResultLine label="Recorded swap fees" value="$0.00" /><p className={styles.foot}>Fees are already included in cost or net proceeds, not deducted again.</p></div>
          <div className={styles.group}><h3>Liquidity provision</h3><ResultLine label="Swap fees earned" value="$12.80" /><ResultLine label="Rent received" value="$0.00" /><ResultLine label="Unclaimed fees" value={claimed ? '$0.00' : '$12.80'} />{claimed ? <p className={styles.foot}>All example fees claimed.</p> : <button type="button" className={styles.exit} onClick={claim}>Claim example fees</button>}</div>
          <div className={styles.group}><h3>Fee rights</h3><ResultLine label="Swap fees received" value="$0.00" /><ResultLine label="Seat rent paid" value="$0.00" /><ResultLine label="Pending-bid escrow" value="$0.00" /><p className={styles.foot}>A bid is not an active seat or a rent expense.</p></div>
        </div>
      </section>
      <section className={`${styles.section} ${styles.activity}`} aria-label="Example session activity"><div className={styles.sectionTitle}><h2>Session activity</h2><span>Example ledger only</span></div><table className={styles.table}><thead><tr><th>Action</th><th className={styles.right}>Amount</th><th className={styles.right}>Status</th></tr></thead><tbody>{claimed ? <tr><td>Claim example LP fees</td><td className={styles.right}>$12.80</td><td className={`${styles.right} ${styles.positive}`}>Simulated</td></tr> : null}<tr><td>Funded example portfolio loaded</td><td className={styles.right}>10,000 starting capital</td><td className={`${styles.right} ${styles.positive}`}>Simulated</td></tr></tbody></table></section>
      <button type="button" className={styles.exit} onClick={onExit}>Leave example and show my account</button>
    </div>
  );
}
