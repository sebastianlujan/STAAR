import Link from 'next/link';
import type { ReactNode } from 'react';
import type { GateState } from '../atoms/ComingSoon';
import { CapabilityGate } from '../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './Portfolio.module.css';

export type HoldingRow = { key: string; symbol: string; balance: string; value: string; buyHref: string; sellHref: string };
export type PositionGroupView = { key: string; symbol: string; positions: readonly PositionItemProps[] };
export type CapitalView = { total: string; note: string; parts: readonly { label: string; amount: string; share: number }[] };
export type PortfolioProps = {
  empty: boolean;
  capital?: CapitalView;
  holdings: readonly HoldingRow[];
  positions: readonly PositionGroupView[];
  positionsGate: GateState;
  status: TxStatusProps | null;
  children?: ReactNode;
};

const BAND = ['var(--copper)', 'var(--mint)', 'var(--sub)'];

export function PortfolioTop({ capital, eyebrow }: { capital: CapitalView; eyebrow?: string }) {
  return (
    <>
      <div className={styles.headline}>
        <div>
          {eyebrow ? <div className={styles.mark}>{eyebrow}</div> : null}
          <div className={styles.label}>Account value</div>
          <div className={styles.price}>{capital.total}</div>
          <p className={styles.meta}>{capital.note}</p>
        </div>
        <div className={styles.results}>
          <div>
            <div className={styles.label}>Basket result</div>
            <div className={styles.result}>Unknown</div>
          </div>
          <div>
            <div className={styles.label}>Net earnings</div>
            <div className={styles.result}>Unknown</div>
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
            {capital.parts.map((part, i) => (
              <i key={part.label} style={{ width: `${part.share}%`, background: BAND[i % BAND.length] }} />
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
          <h2>Basket holdings</h2>
          <p className={styles.meta}>Shares at the current pool price. Cost basis and result stay Unknown: earlier trades and transfers are not read, so no profit or loss is shown.</p>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Basket holdings, value and result</caption>
            <thead>
              <tr>
                <th>Basket</th>
                <th className={styles.right}>Value</th>
                <th className={styles.right}>Cost</th>
                <th className={styles.right}>Unrealized</th>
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
  total: '10,174.32 USDG',
  note: '+174.32 USDG vs 10,000 USDG example capital',
  parts: [
    { label: 'Cash', amount: '4,080.00 USDG', share: 40.1 },
    { label: 'Basket holdings', amount: '4,081.52 USDG', share: 40.1 },
    { label: 'LP principal', amount: '2,000.00 USDG', share: 19.7 },
    { label: 'Unclaimed fees', amount: '12.80 USDG', share: 0.1 },
  ],
};
const EXAMPLE_ROWS = [
  ['TECH', '2 shares', '2,488.28', '2,420.00', '+68.28'],
  ['MEGA', '2 shares', '1,593.24', '1,500.00', '+93.24'],
] as const;

export function ExamplePortfolio({ onExit }: { onExit: () => void }) {
  return (
    <div className={styles.portfolio} aria-label="Example portfolio">
      <PortfolioTop capital={EXAMPLE} eyebrow="EXAMPLE · SYNTHETIC FUNDED ACCOUNT · NOT YOUR BALANCES" />
      <section className={styles.section} aria-label="Example basket holdings">
        <h2>Basket holdings</h2>
        <table className={styles.table}>
          <caption className={styles.srOnly}>Example basket holdings, acquisition cost and unrealized result</caption>
          <thead>
            <tr>
              <th>Basket</th>
              <th className={styles.right}>Value</th>
              <th className={styles.right}>Cost</th>
              <th className={styles.right}>Unrealized</th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLE_ROWS.map(([symbol, shares, value, cost, result]) => (
              <tr key={symbol}>
                <td>
                  <strong>{symbol}</strong>
                  <div className={styles.meta}>{shares}</div>
                </td>
                <td className={styles.right}>{value}</td>
                <td className={styles.right}>{cost}</td>
                <td className={styles.right}>{result}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.meta}>Average-cost example ledger. Reference valuation is not an executable liquidation quote.</p>
      </section>
      <section className={styles.section} aria-label="Example earnings">
        <h2>Returns and earnings</h2>
        <div className={styles.earnings}>
          <div className={styles.group}>
            <h3>Investing</h3>
            <p className={styles.meta}>Unrealized basket result +161.52 · Realized 0.00</p>
          </div>
          <div className={styles.group}>
            <h3>Liquidity provision</h3>
            <p className={styles.meta}>Swap fees earned 12.80 · Rent received 0.00 · Unclaimed 12.80</p>
          </div>
          <div className={styles.group}>
            <h3>Fee rights</h3>
            <p className={styles.meta}>Pending-bid escrow 0.00. A bid is not an active seat or a rent expense.</p>
          </div>
        </div>
      </section>
      <button type="button" className={styles.exit} onClick={onExit}>
        Leave example and show my account
      </button>
    </div>
  );
}
