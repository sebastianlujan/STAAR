'use client';

import { useEffect, useState } from 'react';
import type { EarnRow } from '../../../application/use-cases/listEarn';
import type { Position } from '../../../application/ports/pool';
import type { Hex } from '../../../domain/types';
import { depositLiquidity, type DepositCheckpoint } from '../../../application/use-cases/depositLiquidity';
import { withdrawLiquidity, type WithdrawalCheckpoint } from '../../../application/use-cases/withdrawLiquidity';
import { formatAmount, parseAmount } from '../../../domain/amount';
import { depositEstimate, principalInQuote, splitDepositBudget, withdrawalPlan } from '../../../domain/liquidityDeposit';
import { readDeposit, writeDeposit } from '../../../infrastructure/browser/liquidityDepositStore';
import { readWithdrawal, writeWithdrawal } from '../../../infrastructure/browser/liquidityWithdrawalStore';
import { useServices } from '../../ServicesProvider';
import { ChartDialog } from '../../ui/organisms/shared/ChartDialog/ChartDialog';
import { LiquidityActionForm } from '../../ui/organisms/earn/LiquidityActionForm/LiquidityActionForm';
import { WalletHelp } from '../../ui/organisms/shared/WalletHelp/WalletHelp';
import { useWalletState } from '../shared/useWalletState';
import { useBalance } from '../shared/useHoldings';
import { useQuote } from '../shared/useQuote';
import { LiquidityContainer } from './LiquidityContainer';

export function LiquidityActionContainer({ row, mode, positions, onClose, onMint, onComplete }: {
  row: EarnRow; mode: 'Add' | 'Remove'; positions: readonly Position[]; onClose: () => void;
  onMint: (hash: Hex) => Promise<unknown>; onComplete: () => void;
}) {
  const services = useServices();
  const ready = services.status === 'ready' ? services.services : null;
  const wallet = useWalletState();
  const owner = wallet.kind === 'connected' && wallet.onForkChain ? wallet.address : null;
  const chainId = ready?.source.kind === 'fork' ? ready.source.chainId : 0;
  const decimals = row.pool.currencies[1].decimals;
  const principal = positions.reduce((sum, position) => sum + principalInQuote(row.pool, position), 0n);
  const initialWithdrawal = principal < 250n * 10n ** BigInt(decimals) ? principal : 250n * 10n ** BigInt(decimals);
  const [amount, setAmount] = useState(() => mode === 'Add' ? '500' : formatAmount(initialWithdrawal, decimals, decimals).replaceAll(',', ''));
  const [deposit, setDeposit] = useState<DepositCheckpoint | null>(null);
  const [withdrawal, setWithdrawal] = useState<WithdrawalCheckpoint | null>(null);
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const cash = useBalance(row.pool.currencies[1].address, owner, refresh);
  const parsed = parseAmount(amount, decimals);
  const split = parsed === null ? null : splitDepositBudget(parsed);
  const withdrawalEstimate = parsed === null ? null : withdrawalPlan(row.pool, positions, parsed);
  const quoteAmount = mode === 'Add' ? split?.purchase ?? 0n : withdrawalEstimate?.amount0 ?? 0n;
  const quoteState = useQuote(deposit !== null || withdrawal !== null || quoteAmount === 0n ? null : { basket: row.address, side: mode === 'Add' ? 'buy' : 'sell', amountIn: quoteAmount });
  const quote = quoteState.status === 'ready' && quoteState.quote.status === 'ok' ? quoteState.quote : null;
  const estimate = mode === 'Add' && parsed !== null && quote !== null ? depositEstimate(row.pool, parsed, quote.quote.amountOut) : null;
  const needsWallet = owner === null;
  const saved = mode === 'Add' ? deposit : withdrawal;
  const valid = parsed !== null && parsed > 0n && (mode === 'Add' ? split !== null && (cash === null || parsed <= cash) : withdrawalEstimate !== null);
  const quoteReady = mode === 'Add' ? estimate !== null : withdrawalEstimate !== null && (withdrawalEstimate.amount0 === 0n || quote !== null);
  const money = (value: bigint) => `$${formatAmount(value, decimals, 2)}`;

  useEffect(() => {
    setRestored(false); setDeposit(null); setWithdrawal(null); setError(null);
    if (owner === null || chainId === 0) { setRestored(true); return; }
    try {
      const pending = mode === 'Add' ? readDeposit(window.sessionStorage, chainId, owner, row.address) : readWithdrawal(window.sessionStorage, chainId, owner, row.address);
      if (mode === 'Add') setDeposit(pending as DepositCheckpoint | null);
      else setWithdrawal(pending as WithdrawalCheckpoint | null);
      if (pending) setAmount(formatAmount(pending.budget, decimals, decimals).replaceAll(',', ''));
      setRestored(true);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'The saved operation could not be read.'); }
  }, [owner, chainId, row.address, mode, decimals]);

  if (ready === null) return null;
  const connect = () => {
    if (wallet.kind === 'unavailable') setHelp(true);
    else if (wallet.kind === 'connected') void ready.wallet.switchToFork().catch(() => undefined);
    else void ready.wallet.connect().catch(() => undefined);
  };
  const confirm = async () => {
    if (needsWallet) { connect(); return; }
    if (owner === null || parsed === null || ready.source.kind !== 'fork' || !restored || busy) return;
    setBusy(true); setError(null); setProgress('Checking balances and saved receipts…');
    const identity = { chainId, owner, basket: row.address, budget: parsed };
    try {
      if (mode === 'Add') {
        const result = await depositLiquidity({ ports: ready.ports, wallet: ready.wallet,
          persist: (value) => { writeDeposit(window.sessionStorage, identity, value); setDeposit(value); },
          onProgress: ({ stage, transaction }) => setProgress(stage === 'refresh' ? 'Purchase confirmed. Checking the assets for your position…' : `${stage === 'purchase' ? `Buying ${row.symbol} shares` : 'Adding liquidity'} · ${transaction?.kind === 'pending' ? 'Transaction submitted; waiting for confirmation.' : transaction?.kind === 'confirmed' ? 'Confirmed.' : 'Confirm in your wallet.'}`),
        }, identity, deposit);
        if (result.kind === 'complete') {
          // Position discovery is a refresh after confirmation, not another transaction stage.
          await onMint(result.hash).catch(() => undefined);
          onComplete(); onClose();
        }
        else { setError(result.message); setProgress(null); }
      } else {
        const result = await withdrawLiquidity({ ports: ready.ports, wallet: ready.wallet,
          persist: (value) => { writeWithdrawal(window.sessionStorage, identity, value); setWithdrawal(value); },
          onProgress: (stage, text) => setProgress(text ?? (stage === 'convert' ? 'Converting received shares to USDG. Confirm in your wallet.' : 'Checking confirmed withdrawal receipts…')),
        }, identity, positions.map((position) => position.tokenId), withdrawal);
        if (result.kind === 'complete') { onComplete(); onClose(); }
        else { setError(result.message); setProgress(null); }
      }
    } catch { setError('The operation could not continue. Its saved stage remains available for recovery.'); setProgress(null); }
    finally { setBusy(false); setRefresh((value) => value + 1); onComplete(); }
  };

  const cashAfter = saved !== null || cash === null ? null : mode === 'Add' ? estimate === null ? null : cash - estimate.cashUsed : withdrawalEstimate === null || !quoteReady ? null : cash + withdrawalEstimate.amount1 + (quote?.quote.amountOut ?? 0n);
  const principalAfter = saved !== null || owner === null ? null : mode === 'Add' ? estimate === null ? null : principal + estimate.principal : withdrawalEstimate === null ? null : principal - withdrawalEstimate.removed;
  const quoteBlocked = quoteState.status === 'ready' && quoteState.quote.status === 'blocked';
  const validation = parsed === null || parsed <= 0n ? 'Enter a valid amount.' : mode === 'Add' && cash !== null && parsed > cash ? 'Enter an amount within your available USDG balance.' : mode === 'Remove' && withdrawalEstimate === null && saved === null ? 'Enter an amount within your available liquidity.' : quoteBlocked ? 'The required share trade is unavailable. Your existing assets and liquidity remain unchanged.' : quoteState.status === 'error' ? 'The live quote is unavailable. Try again when the connection recovers.' : null;
  const note = saved !== null ? 'Confirmed stages are saved. Retrying continues only unfinished transactions.' : mode === 'Add' ? 'Full-range deposit. Each step must confirm; unused assets stay in your wallet.' : 'Withdraw then convert to USDG. Each step must confirm; fees may be collected.';

  return <>
    <ChartDialog open variant={advanced ? 'kind' : 'action'} eyebrow="Liquidity" title={`${mode === 'Add' ? 'Add' : 'Withdraw'} ${row.symbol} liquidity`} closeLabel="Close liquidity" dismissible={!busy} note="" onClose={onClose}>
      {advanced ? <LiquidityContainer row={row} tab={mode} onClose={onClose} /> : <LiquidityActionForm
        mode={mode} amount={amount} onAmount={(value) => { setAmount(value); setError(null); }} amountLocked={saved !== null}
        available={mode === 'Add' ? cash === null ? '— · connect to see balance' : `${money(cash)} USDG` : `${money(principal)} USDG · current position value`}
        rows={[
          ['Pool', `${row.symbol} / USDG`],
          ['Cash after', cashAfter === null ? '—' : `≈ ${money(cashAfter)} USDG`],
          ['LP position value after', principalAfter === null ? '—' : `≈ ${money(principalAfter)} USDG`],
          ['LP income source now', row.seated ? 'Rent · active seat' : 'Swap fees · no active seat'],
        ]}
        note={note} error={error ?? (saved === null ? validation : null)} progress={progress} busy={busy} onClose={onClose}
        confirm={{ label: needsWallet ? 'Connect to continue' : saved !== null ? saved.phase === 'purchasing' || saved.phase === 'minting' || saved.phase === 'selling' || saved.phase === 'sale-confirmed' ? 'Check receipt' : `Finish ${mode === 'Add' ? 'deposit' : 'withdrawal'}` : `Confirm ${mode === 'Add' ? 'deposit' : 'withdrawal'}`, disabled: busy || !restored || (!needsWallet && (ready.source.kind !== 'fork' || owner === null || saved === null && (!valid || !quoteReady || cash === null))), onClick: () => { void confirm(); } }}
        alternative={quoteBlocked && saved === null ? { label: mode === 'Add' ? 'Use paired assets instead' : 'Withdraw as assets instead', onClick: () => setAdvanced(true) } : undefined}
      />}
    </ChartDialog>
    <WalletHelp open={help} onClose={() => setHelp(false)} />
  </>;
}
