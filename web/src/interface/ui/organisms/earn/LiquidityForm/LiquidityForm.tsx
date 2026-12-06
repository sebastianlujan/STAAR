import type { GateState } from '../../../atoms/ComingSoon';
import { AmountField } from '../../../molecules/AmountField';
import { CapabilityGate } from '../../../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../../../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus';
import { DialogActions, DialogError, DialogHead, DialogNote } from '../../shared/TradeTicketDialog/TradeTicketDialog';
import styles from './LiquidityForm.module.css';

export type RangeOption = { value: string; label: string };
export type Funds = { balance: string; half: () => void; max: () => void };
export type LiquidityFormProps = {
  tab: 'Add' | 'Remove';
  pool: string;
  onClose: () => void;
  capability: GateState;
  simulated?: boolean;
  symbols: readonly [string, string];
  ranges: readonly RangeOption[];
  range: string;
  onRange: (value: string) => void;
  amounts: readonly [string, string];
  onAmount: (index: 0 | 1, value: string) => void;
  funds?: readonly [Funds | null, Funds | null];
  rangeNote: { text: string; inRange: boolean };
  add: { disabled: boolean; onClick: () => void };
  positions: readonly PositionItemProps[];
  positionId: string;
  onPositionId: (value: string) => void;
  remove: { disabled: boolean; onClick: () => void };
  busy: boolean;
  status: TxStatusProps | null;
  preview?: { lines: readonly { label: string; value: string }[]; error: string | null };
};

function Deposit({ symbol, value, onChange, funds }: { symbol: string; value: string; onChange: (value: string) => void; funds: Funds | null }) {
  return (
    <>
      <AmountField label={`${symbol} to deposit (max)`} unit={symbol} value={value} onChange={onChange} hint={funds?.balance} />
      {funds ? (
        <div className={styles.fill}>
          <button type="button" onClick={funds.half}>
            Half
          </button>
          <button type="button" onClick={funds.max}>
            Max
          </button>
        </div>
      ) : null}
    </>
  );
}

// the Add / Withdraw liquidity dialog body, laid out as the prototype's liquidity modal
export function LiquidityForm(props: LiquidityFormProps) {
  const { tab, pool, onClose, capability, simulated = false, symbols, ranges, range, onRange, amounts, onAmount, funds = [null, null], rangeNote, add, positions, positionId, onPositionId, remove, busy, status, preview } = props;
  const mark = simulated ? 'SIMULATION' : 'LIQUIDITY';
  const cancel = { label: 'Cancel', onClick: onClose };
  if (tab === 'Remove')
    return (
      <>
        <DialogHead mark={mark} title={`Withdraw ${pool} liquidity`} closeLabel="Close withdrawal" onClose={onClose} />
        <CapabilityGate capability={capability}>
          <div className={styles.form}>
            <DialogNote>{simulated ? 'Move example LP principal back to cash. Earned fees remain separate.' : 'Withdraw a position in full to your wallet, with its collected fees.'}</DialogNote>
            {positions.length === 0 ? (
              <p className={styles.hint}>Positions you add from this browser are listed here.</p>
            ) : (
              <ul className={styles.positions} aria-label="Your positions">
                {positions.map((position) => (
                  <PositionItem key={position.id} {...position} disabled={position.disabled || busy} />
                ))}
              </ul>
            )}
            <label className={styles.field}>
              <span>Position token id</span>
              <input inputMode="numeric" autoComplete="off" placeholder="e.g. 42" value={positionId} onChange={(event) => onPositionId(event.target.value)} />
            </label>
            <p className={styles.hint}>Withdrawals stay open even when swaps are paused.</p>
            {status ? <TxStatus {...status} /> : null}
            <DialogActions back={cancel} next={{ label: simulated ? 'Simulate withdrawal' : busy ? 'Withdrawing…' : 'Withdraw', ...remove }} />
          </div>
        </CapabilityGate>
      </>
    );
  return (
    <>
      <DialogHead mark={mark} title={`Add ${pool} liquidity`} closeLabel="Close deposit" onClose={onClose} />
      <CapabilityGate capability={capability}>
        <div className={styles.form}>
          <DialogNote>{simulated ? 'Choose an amount, check the example transfer below, then simulate your deposit.' : 'Choose a range and amounts, check the transfer below, then confirm in your wallet.'}</DialogNote>
          <label className={styles.field}>
            <span>1. Range</span>
            <select value={range} onChange={(event) => onRange(event.target.value)}>
              {ranges.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Deposit symbol={symbols[0]} value={amounts[0]} onChange={(value) => onAmount(0, value)} funds={funds[0]} />
          <Deposit symbol={symbols[1]} value={amounts[1]} onChange={(value) => onAmount(1, value)} funds={funds[1]} />
          <p className={styles.range} data-in-range={rangeNote.inRange}>
            {rangeNote.text}
          </p>
          {preview ? (
            <>
              <div className={styles.reviewTitle}>2. Review the {simulated ? 'example ' : ''}transfer</div>
              <dl className={styles.review}>
                {preview.lines.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p className={styles.hint}>This moves principal only. It does not generate income by itself.</p>
              {preview.error ? <DialogError>{preview.error}</DialogError> : null}
            </>
          ) : null}
          {status ? <TxStatus {...status} /> : null}
          <DialogActions back={cancel} next={{ label: simulated ? 'Simulate deposit' : busy ? 'Adding…' : 'Add liquidity', ...add }} />
        </div>
      </CapabilityGate>
    </>
  );
}
