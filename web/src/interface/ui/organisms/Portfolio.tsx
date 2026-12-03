import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from '../atoms/Badge';
import type { GateState } from '../atoms/ComingSoon';
import { CapabilityGate } from '../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './Portfolio.module.css';

export type HoldingRow = { key: string; symbol: string; balance: string; value: string; buyHref: string; sellHref: string };
export type PositionGroupView = { key: string; symbol: string; positions: readonly PositionItemProps[] };
export type PortfolioProps = {
  demo: boolean;
  empty: boolean;
  holdings: readonly HoldingRow[];
  positions: readonly PositionGroupView[];
  positionsGate: GateState;
  status: TxStatusProps | null;
  children?: ReactNode;
};

export function Portfolio({ demo, empty, holdings, positions, positionsGate, status, children }: PortfolioProps) {
  return (
    <div className={styles.portfolio}>
      {demo ? <Badge tone="accent">Demo data</Badge> : null}
      {empty ? (
        <p className={styles.empty}>
          Nothing here yet · <Link href="/app">Browse baskets</Link>
        </p>
      ) : null}
      {holdings.length > 0 ? (
        <section className={styles.section} aria-label="Baskets held">
          <h2>Baskets held</h2>
          <ul className={styles.list}>
            {holdings.map(({ key, symbol, balance, value, buyHref, sellHref }) => (
              <li key={key} className={styles.row}>
                <span className={styles.body}>
                  <span>{balance}</span>
                  <span className={styles.meta}>{value}</span>
                </span>
                <span className={styles.links}>
                  <Link href={sellHref} aria-label={`Sell ${symbol}`}>
                    Sell
                  </Link>
                  <Link href={buyHref} aria-label={`Buy more ${symbol}`}>
                    Buy more
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {positions.length > 0 ? (
        <section className={styles.section} aria-label="Liquidity positions">
          <h2>Liquidity positions</h2>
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
      {children}
      {status ? <TxStatus {...status} /> : null}
    </div>
  );
}
