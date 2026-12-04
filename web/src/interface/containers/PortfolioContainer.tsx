'use client';

import { useEffect, useState } from 'react';
import type { TxProgress } from '../../application/ports/wallet';
import { listPortfolio } from '../../application/use-cases/listPortfolio';
import { poll } from '../../application/use-cases/poll';
import { MAX_UINT128 } from '../../domain/liquidity';
import { useServices } from '../ServicesProvider';
import { Button } from '../ui/atoms/Button';
import { Icon } from '../ui/atoms/Icon';
import { Skeleton } from '../ui/atoms/Skeleton';
import { CapabilityGate } from '../ui/molecules/CapabilityGate';
import { CollectList, type CollectItem } from '../ui/organisms/CollectList';
import { Portfolio } from '../ui/organisms/Portfolio';
import { Arrow, ws } from '../ui/organisms/Workspace';
import { collectRowsOf, holdingRowOf, isEmptyPortfolio, maskFigures, viewerOf, type CollectWrite } from './portfolioView';
import { positionItemOf } from './positionView';
import { useGateOf } from './useGateOf';
import { useTxFlow } from './useTxFlow';
import { useWalletState } from './useWalletState';
import { useWatched } from './useWatched';

const PORTFOLIO_REFRESH_MS = 10_000;
const idle = () => () => undefined;
const HIDE_KEY = 'starr:hide-balances';

function useHiddenBalances(): [boolean, () => void] {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(HIDE_KEY) === '1');
    } catch {
      // storage blocked: the toggle still works for this page view
    }
  }, []);
  const toggle = () => {
    setHidden(!hidden);
    try {
      sessionStorage.setItem(HIDE_KEY, hidden ? '0' : '1');
    } catch {
      // storage blocked: keep the in-memory state only
    }
  };
  return [hidden, toggle];
}

export function PortfolioContainer() {
  const services = useServices();
  const wallet = useWalletState();
  const flow = useTxFlow();
  const gateOf = useGateOf();
  const [hidden, toggleHidden] = useHiddenBalances();
  const mask = (text: string) => (hidden ? maskFigures(text) : text);
  const ready = services.status === 'ready' ? services.services : null;
  const viewer = ready === null ? null : viewerOf(ready.source, wallet);
  const owner = viewer === null || viewer.kind === 'connect' ? null : viewer.owner;
  const chainId = ready?.source.kind === 'fork' ? ready.source.chainId : 0;
  const portfolio = useWatched(
    (ports) => (owner === null || ready === null ? idle : poll(() => listPortfolio(ports, owner, ready.positions.read(chainId, owner)), PORTFOLIO_REFRESH_MS)),
    `portfolio:${chainId}:${owner}`,
  );

  if (ready === null || viewer === null) return <Skeleton lines={4} label="Loading portfolio" />;
  if (viewer.kind === 'connect') {
    return (
      <div className={ws.empty}>
        <div className={ws.orbit} aria-hidden="true" />
        <h2 className={ws.sans}>Connect to see your account</h2>
        <p>Connect a wallet on the fork to see your basket holdings, liquidity positions and the fees you can claim.</p>
        <button type="button" className={`${ws.button} ${ws.primary}`} onClick={() => void ready.wallet.connect().catch(() => undefined)}>
          Connect wallet <Arrow />
        </button>
      </div>
    );
  }
  if (portfolio.status === 'loading') return <Skeleton lines={4} label="Loading portfolio" />;
  if (portfolio.status === 'error') return <p role="alert">Your portfolio could not be read. Retrying.</p>;

  const { pool, trade, seat } = ready.ports;
  const { value } = portfolio;
  const writeOf = (write: CollectWrite) => {
    if (write.kind === 'owed') return { gate: gateOf(trade.capability('claimOwed')), send: (onState: TxProgress) => trade.claimOwed(write.basket, write.token, onState) };
    const gate = gateOf(seat.capability('claim'));
    return write.kind === 'refund' ? { gate, send: (onState: TxProgress) => seat.withdrawRefund(onState) } : { gate, send: (onState: TxProgress) => seat.claimFees(write.token, write.amount, onState) };
  };
  const collect = collectRowsOf(value).map(({ write, ...row }): CollectItem => {
    const { gate, send } = writeOf(write);
    return { ...row, action: mask(row.action), kind: write.kind, gate, onClick: () => flow.run(send) };
  });
  return (
    <>
      <Button variant="ghost" aria-pressed={hidden} aria-label="Hide balances" onClick={toggleHidden}>
        <Icon name={hidden ? 'eyeOff' : 'eye'} />
      </Button>
      <Portfolio
        empty={isEmptyPortfolio(value)}
        holdings={value.holdings.map(holdingRowOf).map((row) => ({ ...row, balance: mask(row.balance), value: mask(row.value) }))}
        positions={value.positions.map((group) => ({
          key: group.basket,
          symbol: group.symbol,
          positions: group.positions.map((position) => {
            const item = positionItemOf(position, group.tick);
            return {
              ...item,
              liquidity: mask(item.liquidity),
              disabled: flow.busy,
              onRemove: () => flow.run((onState) => pool.removeLiquidity(position.tokenId, MAX_UINT128, onState)),
            };
          }),
        }))}
        positionsGate={gateOf(pool.capability('addRemove'))}
        status={flow.status}
      >
        <CollectList items={collect} busy={flow.busy} />
      </Portfolio>
    </>
  );
}
