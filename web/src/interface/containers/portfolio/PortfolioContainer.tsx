'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import type { TxProgress } from '../../../application/ports/wallet';
import { listPortfolio } from '../../../application/use-cases/listPortfolio';
import { poll } from '../../../application/use-cases/poll';
import { useServices } from '../../ServicesProvider';
import { Button } from '../../ui/atoms/Button';
import { Icon } from '../../ui/atoms/Icon';
import { Skeleton } from '../../ui/atoms/Skeleton';
import { CapabilityGate } from '../../ui/molecules/CapabilityGate';
import type { CollectItem } from '../../ui/organisms/shared/CollectList/CollectList';
import { ChartDialog } from '../../ui/organisms/shared/ChartDialog/ChartDialog';
import { ExamplePortfolio, Portfolio } from '../../ui/organisms/shared/Portfolio/Portfolio';
import { Arrow, PageHead, ws } from '../../ui/organisms/shared/Workspace/Workspace';
import { formatAmount } from '../../../domain/amount';
import { capitalOf, collectRowsOf, holdingRowOf, maskFigures, viewerOf, type Capital, type CollectWrite } from '../shared/portfolioView';
import { LiquidityExitContainer, type LiquidityExit } from '../shared/LiquidityExitContainer';
import { positionItemOf } from '../shared/positionView';
import { useGateOf } from '../shared/useGateOf';
import { useTxFlow } from '../shared/useTxFlow';
import { useWalletState } from '../shared/useWalletState';
import { useWatched } from '../shared/useWatched';

const maskCapital = (capital: Capital, mask: (text: string) => string): Capital => ({ ...capital, total: mask(capital.total), parts: capital.parts.map((part) => ({ ...part, amount: mask(part.amount) })) });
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

function LoadExample({ onLoad }: { onLoad: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={ws.textButton} onClick={() => setOpen(true)}>
        Load example portfolio
      </button>
      <ChartDialog open={open} eyebrow="SYNTHETIC FUNDED ACCOUNT" title="Load example portfolio?" closeLabel="Cancel" narrow note="" onClose={() => setOpen(false)}>
        <p>This replaces the account view with a labeled example: two TECH shares, two MEGA shares, a 2,000 USDG example LP position and 12.80 USDG of illustrative earned LP fees. Your real balances are not changed or mixed in.</p>
        <div className={ws.flowLine}>
          <span>Opening example capital</span>
          <strong>10,000 USDG</strong>
        </div>
        <div className={ws.flowLine}>
          <span>Example account value</span>
          <strong>10,174.32 USDG</strong>
        </div>
        <p>The increase is 161.52 of unrealized basket result plus 12.80 of earned fees. There is no assumed APY or real account history.</p>
        <div className={ws.rowAction}>
          <button type="button" className={ws.button} onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button type="button" className={`${ws.button} ${ws.primary}`} onClick={() => (setOpen(false), onLoad())}>
            Replace with example
          </button>
        </div>
      </ChartDialog>
    </>
  );
}

export function PortfolioContainer() {
  const [example, setExample] = useState(false);
  useEffect(() => {
    // In-memory state remains usable without storage.
    try { setExample(sessionStorage.getItem('starr:example-portfolio') === '1'); } catch { return; }
  }, []);
  const choose = (next: boolean) => {
    setExample(next);
    try { sessionStorage.setItem('starr:example-portfolio', next ? '1' : '0'); if (next) sessionStorage.removeItem('starr:example-fees-claimed'); } catch { return; }
  };
  return example ? (
    <>
      <PageHead title="Portfolio" lede="Funded example portfolio · no real assets or income"><ExploreMarkets /></PageHead>
      <ExamplePortfolio onExit={() => choose(false)} />
    </>
  ) : <AccountPortfolio onExample={() => choose(true)} />;
}

const ExploreMarkets = () => <Link href="/app" className={ws.button}>Explore markets <Arrow /></Link>;
const LEDE = 'Your capital, positions and earnings in one place.';

function AccountHead({ demo, children }: { demo: boolean; children?: ReactNode }) {
  return <PageHead title="Portfolio" lede={demo ? 'Simulation account · no real assets or income' : LEDE}>{children}</PageHead>;
}

function AccountPortfolio({ onExample }: { onExample: () => void }) {
  const services = useServices();
  const wallet = useWalletState();
  const flow = useTxFlow();
  const [exit, setExit] = useState<LiquidityExit | null>(null);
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

  if (ready === null || viewer === null) return <><PageHead title="Portfolio" lede={LEDE} /><Skeleton lines={4} label="Loading portfolio" /></>;
  const demo = viewer.kind === 'demo';
  const head = (
    <AccountHead demo={demo}>
      <Button variant="ghost" aria-pressed={hidden} aria-label="Hide balances" onClick={toggleHidden}>
        <Icon name={hidden ? 'eyeOff' : 'eye'} />
      </Button>
      <ExploreMarkets />
    </AccountHead>
  );
  if (viewer.kind === 'connect') {
    return (
      <>
      <AccountHead demo={false} />
      <div className={ws.empty}>
        <div className={ws.orbit} aria-hidden="true" />
        <h2 className={ws.sans}>Connect to see your account</h2>
        <p>Connect a wallet on the fork to see your basket holdings, liquidity positions and the fees you can claim.</p>
        <button type="button" className={`${ws.button} ${ws.primary}`} onClick={() => void ready.wallet.connect().catch(() => undefined)}>
          Connect wallet <Arrow />
        </button>
        <div>
          <LoadExample onLoad={onExample} />
        </div>
      </div>
      </>
    );
  }
  if (portfolio.status === 'loading') return <>{head}<Skeleton lines={4} label="Loading portfolio" /></>;
  if (portfolio.status === 'error') return <>{head}<p role="alert">Your portfolio could not be read. Retrying.</p></>;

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
      {head}
      <Portfolio
        capital={maskCapital(capitalOf(value), mask)}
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
              onRemove: () => setExit({ basket: group.basket, symbol: group.symbol, tokenId: position.tokenId, mode: 'withdraw' }),
              onClaim: position.liquidity > 0n ? () => setExit({ basket: group.basket, symbol: group.symbol, tokenId: position.tokenId, mode: 'claim' }) : undefined,
            };
          }),
        }))}
        positionsGate={gateOf(pool.capability('addRemove'))}
        escrow={mask((value.escrow ?? []).map(({ amount, token }) => `${formatAmount(amount, token.decimals, 2)} ${token.symbol}`).join(' · ') || 'None')}
        collect={collect}
        busy={flow.busy}
        status={flow.status}
      />
      {exit ? <LiquidityExitContainer selection={exit} onClose={() => setExit(null)} /> : null}
    </>
  );
}
