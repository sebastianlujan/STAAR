'use client';

import type { TxProgress } from '../../application/ports/wallet';
import { listPortfolio } from '../../application/use-cases/listPortfolio';
import { poll } from '../../application/use-cases/poll';
import { MAX_UINT128 } from '../../domain/liquidity';
import { useServices } from '../ServicesProvider';
import { Skeleton } from '../ui/atoms/Skeleton';
import { CapabilityGate } from '../ui/molecules/CapabilityGate';
import { CollectList, type CollectItem } from '../ui/organisms/CollectList';
import { Portfolio } from '../ui/organisms/Portfolio';
import { collectRowsOf, holdingRowOf, isEmptyPortfolio, viewerOf, type CollectWrite } from './portfolioView';
import { positionItemOf } from './positionView';
import { useGateOf } from './useGateOf';
import { useTxFlow } from './useTxFlow';
import { useWalletState } from './useWalletState';
import { useWatched } from './useWatched';

const PORTFOLIO_REFRESH_MS = 10_000;
const idle = () => () => undefined;

export function PortfolioContainer() {
  const services = useServices();
  const wallet = useWalletState();
  const flow = useTxFlow();
  const gateOf = useGateOf();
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
      <CapabilityGate capability={gateOf('preview')}>
        <p>Connect a wallet to see your holdings.</p>
      </CapabilityGate>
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
    return { ...row, gate, onClick: () => flow.run(send) };
  });
  return (
    <Portfolio
      demo={viewer.kind === 'demo'}
      empty={isEmptyPortfolio(value)}
      holdings={value.holdings.map(holdingRowOf)}
      positions={value.positions.map((group) => ({
        key: group.basket,
        symbol: group.symbol,
        positions: group.positions.map((position) => ({
          ...positionItemOf(position, group.tick),
          disabled: flow.busy,
          onRemove: () => flow.run((onState) => pool.removeLiquidity(position.tokenId, MAX_UINT128, onState)),
        })),
      }))}
      positionsGate={gateOf(pool.capability('addRemove'))}
      status={flow.status}
    >
      <CollectList items={collect} busy={flow.busy} />
    </Portfolio>
  );
}
