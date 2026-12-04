import Link from 'next/link';
import type { ReactNode } from 'react';
import type { GateState } from '../atoms/ComingSoon';
import { Help } from '../atoms/Help';
import { CapabilityGate } from '../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './Portfolio.module.css';

export type HoldingRow = { key: string; symbol: string; balance: string; value: string; buyHref: string; sellHref: string };
export type PositionGroupView = { key: string; symbol: string; positions: readonly PositionItemProps[] };
export type CapitalView = { total: string; note: string; parts: readonly { label: string; amount: string; share: number }[]; result?: string; earnings?: string; up?: boolean };
export type PortfolioProps = {
  empty: boolean;
  capital?: CapitalView;
  holdings: readonly HoldingRow[];
  positions: readonly PositionGroupView[];
  positionsGate: GateState;
  status: TxStatusProps | null;
  children?: ReactNode;
};

// the prototype's allocation colours; bid escrow is copper
const BAND: Record<string, string> = { Cash: '#78949b', Baskets: '#b5e2ec', 'LP capital': '#54818d', 'Bid escrow': '#e2a575', 'Outbid refund': '#e2a575', Unclaimed: '#a9d9c1' };

export function PortfolioTop({ capital }: { capital: CapitalView }) {
  return (
    <>
      <div className={styles.headline}>
        <div>
          <div className={styles.label}>
            Account value <Help topic="equity" />
          </div>
          <div className={styles.price}>{capital.total}</div>
          <p className={capital.up ? styles.up : styles.note}>{capital.note}</p>
        </div>
        <div className={styles.results}>
          <div>
            <div className={styles.label}>
              Basket result <Help topic="pnl" />
            </div>
            <div className={capital.up ? `${styles.result} ${styles.up}` : styles.result}>{capital.result ?? 'Unknown'}</div>
          </div>
          <div>
            <div className={styles.label}>
              Net earnings <Help topic="earnings" />
            </div>
            <div className={styles.result}>{capital.earnings ?? 'Unknown'}</div>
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

export function Portfolio({ empty, capital, holdings, positions, positionsGate, status, children }: PortfolioProps) {
  return (
    <div className={styles.portfolio}>
      {capital ? <PortfolioTop capital={capital} /> : null}
      {empty ? (
        <p className={styles.empty}>
          Nothing here yet · <Link href="/app">Browse baskets</Link>
        </p>
      ) : null}
      {holdings.length > 0 ? (
        <section className={styles.section} aria-label="Basket holdings">
          <div className={styles.title}>
            <h2>Basket holdings</h2>
            <span>Valued at the pool price</span>
          </div>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Basket holdings, value and result</caption>
            <thead>
              <tr>
                <th>Basket</th>
                <th className={styles.right}>Value</th>
                <th className={styles.right}>
                  Cost <Help topic="cost" />
                </th>
                <th className={styles.right}>
                  Unrealized <Help topic="pnl" />
                </th>
                <th className={styles.right}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map(({ key, symbol, balance, value, buyHref, sellHref }) => (
                <tr key={key}>
                  <td>
                    <strong>{symbol}</strong>
                    <div className={styles.meta}>{balance}</div>
                  </td>
                  <td className={styles.right}>{value}</td>
                  <td className={styles.right}>Unknown</td>
                  <td className={styles.right}>Unknown</td>
                  <td className={styles.right}>
                    <span className={styles.links}>
                      <Link href={sellHref} aria-label={`Sell ${symbol}`}>
                        Sell
                      </Link>
                      <Link href={buyHref} aria-label={`Buy more ${symbol}`}>
                        Buy more
                      </Link>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={styles.foot}>Cost basis and result stay Unknown: earlier trades and transfers are not read, so no profit or loss is shown.</p>
        </section>
      ) : null}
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
      {children ? (
        <section className={styles.section} aria-label="Earnings and claims">
          <h2>Earnings and claims</h2>
          <p className={styles.meta}>Claiming moves assets you already earned to your wallet; it does not add income.</p>
          <div className={styles.earnings}>
            <div className={styles.group}>
              <h3>Pending bid escrow</h3>
              <p className={styles.meta}>A bid is not an active seat or a rent expense. An outbid bid comes back as a refund below.</p>
            </div>
          </div>
          {children}
        </section>
      ) : null}
      {status ? <TxStatus {...status} /> : null}
    </div>
  );
}

// LLD §14 seed: synthetic, never merged with account reads
const EXAMPLE: CapitalView = {
  total: '$10,174.32',
  note: '+$174.32 vs $10,000 example capital',
  up: true,
  result: '+$161.52',
  earnings: '$12.80',
  parts: [
    { label: 'Cash', amount: '$4,080.00', share: 40.1 },
    { label: 'Baskets', amount: '$4,081.52', share: 40.1 },
    { label: 'LP capital', amount: '$2,000.00', share: 19.7 },
    { label: 'Unclaimed', amount: '$12.80', share: 0.1 },
  ],
};
const EXAMPLE_ROWS = [
  ['TECH', '2', '$2,488.28', '$2,420.00', '+$68.28'],
  ['MEGA', '2', '$1,593.24', '$1,500.00', '+$93.24'],
] as const;
const EARNINGS = [
  { title: 'Investing', lines: [['Unrealized basket result', '+$161.52'], ['Realized basket result', '$0.00'], ['Recorded swap fees', '$0.00']], foot: 'Fees are already included in cost or net proceeds, not deducted again.' },
  { title: 'Liquidity provision', lines: [['Swap fees earned', '$12.80'], ['Rent received', '$0.00'], ['Unclaimed fees', '$12.80']], foot: 'Illustrative earned LP fees; nothing can be claimed from an example.' },
  { title: 'Fee rights', lines: [['Swap fees received', '$0.00'], ['Seat rent paid', '$0.00'], ['Pending-bid escrow', '$0.00']], foot: 'A bid is not an active seat or a rent expense.' },
] as const;

export function ExamplePortfolio({ onExit }: { onExit: () => void }) {
  return (
    <div className={styles.portfolio} aria-label="Example portfolio">
      <PortfolioTop capital={EXAMPLE} />
      <section className={styles.section} aria-label="Example basket holdings">
        <div className={styles.title}>
          <h2>Basket holdings</h2>
          <span>Valued at reference value</span>
        </div>
        <table className={styles.table}>
          <caption className={styles.srOnly}>Example basket holdings, acquisition cost and unrealized result</caption>
          <thead>
            <tr>
              <th>Basket</th>
              <th className={`${styles.right} ${styles.secondary}`}>Shares</th>
              <th className={styles.right}>Value</th>
              <th className={`${styles.right} ${styles.secondary}`}>
                Cost <Help topic="cost" />
              </th>
              <th className={styles.right}>
                Unrealized <Help topic="pnl" />
              </th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLE_ROWS.map(([symbol, shares, value, cost, result]) => (
              <tr key={symbol}>
                <td>
                  <strong>{symbol}</strong>
                  <div className={styles.sub}>{shares} shares</div>
                </td>
                <td className={`${styles.right} ${styles.secondary}`}>{shares}</td>
                <td className={styles.right}>{value}</td>
                <td className={`${styles.right} ${styles.secondary}`}>{cost}</td>
                <td className={`${styles.right} ${styles.up}`}>{result}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.foot}>Average-cost example ledger. Reference valuation is not an executable liquidation quote.</p>
      </section>
      <section className={styles.section} aria-label="Example earnings">
        <div className={styles.title}>
          <h2>Returns and earnings</h2>
          <Help topic="earnings" />
        </div>
        <div className={styles.earnings}>
          {EARNINGS.map(({ title, lines, foot }) => (
            <div key={title} className={styles.group}>
              <h3>{title}</h3>
              {lines.map(([label, value]) => (
                <div key={label} className={styles.line}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
              <p className={styles.foot}>{foot}</p>
            </div>
          ))}
        </div>
      </section>
      <button type="button" className={styles.exit} onClick={onExit}>
        Leave example and show my account
      </button>
    </div>
  );
}
