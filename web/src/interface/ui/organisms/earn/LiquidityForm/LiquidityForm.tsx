import { Button } from '../../../atoms/Button/Button';
import { ComingSoon, type GateState } from '../../../atoms/ComingSoon/ComingSoon';
import { AmountField } from '../../../molecules/AmountField/AmountField';
import { CapabilityGate } from '../../../molecules/CapabilityGate/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../../../molecules/PositionItem/PositionItem';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import styles from './LiquidityForm.module.css';

export type RangeOption = { value: string; label: string };
export type Funds = { balance: string; half: () => void; max: () => void };
export type LiquidityFormProps = {
  tab: 'Add' | 'Remove';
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
          <Button variant="ghost" onClick={funds.half}>
            Half
          </Button>
          <Button variant="ghost" onClick={funds.max}>
            Max
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function LiquidityForm({ tab, capability, simulated = false, symbols, ranges, range, onRange, amounts, onAmount, funds = [null, null], rangeNote, add, positions, positionId, onPositionId, remove, busy, status, preview }: LiquidityFormProps) {
  return (
    <CapabilityGate capability={capability}>
      <div className={styles.form}>
        {tab === 'Add' ? (
          <section className={styles.column} aria-label="Add liquidity">
            <h3>Add liquidity</h3>
            <label className={styles.select}>
              <span>Range</span>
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
                <div className={styles.reviewTitle}>Review the transfer</div>
                <dl className={styles.review}>
                  {preview.lines.map(({ label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.hint}>This moves principal only. It does not generate income by itself.</p>
                {preview.error ? (
                  <p className={styles.error} role="alert">
                    {preview.error}
                  </p>
                ) : null}
              </>
            ) : null}
            <Button disabled={add.disabled} loading={busy} onClick={add.onClick}>
              Add liquidity
            </Button>
          </section>
        ) : (
          <section className={styles.column} aria-label="Remove liquidity">
            <h3>Remove liquidity</h3>
            {positions.length === 0 ? (
              <p className={styles.hint}>Positions you add from this browser are listed here.</p>
            ) : (
              <ul className={styles.positions} aria-label="Your positions">
                {positions.map((position) => (
                  <PositionItem key={position.id} {...position} disabled={position.disabled || busy} />
                ))}
              </ul>
            )}
            <label className={styles.select}>
              <span>Or enter a position token id</span>
              <input inputMode="numeric" autoComplete="off" placeholder="e.g. 42" value={positionId} onChange={(event) => onPositionId(event.target.value)} />
            </label>
            <p className={styles.hint}>Exits never freeze: removal stays open even when swaps are paused.</p>
            <Button variant="ghost" disabled={remove.disabled} loading={busy} onClick={remove.onClick}>
              Review withdrawal
            </Button>
          </section>
        )}
      </div>
      {status ? <TxStatus {...status} /> : null}
      {simulated ? <ComingSoon capability="demo" /> : null}
    </CapabilityGate>
  );
}
