import { Button } from '../atoms/Button';
import type { GateState } from '../atoms/ComingSoon';
import { AmountField } from '../molecules/AmountField';
import { CapabilityGate } from '../molecules/CapabilityGate';
import { PositionItem, type PositionItemProps } from '../molecules/PositionItem';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import styles from './LiquidityForm.module.css';

export type RangeOption = { value: string; label: string };
export type LiquidityFormProps = {
  tab: 'Add' | 'Remove';
  capability: GateState;
  symbols: readonly [string, string];
  ranges: readonly RangeOption[];
  range: string;
  onRange: (value: string) => void;
  amounts: readonly [string, string];
  onAmount: (index: 0 | 1, value: string) => void;
  rangeNote: { text: string; inRange: boolean };
  add: { disabled: boolean; onClick: () => void };
  positions: readonly PositionItemProps[];
  positionId: string;
  onPositionId: (value: string) => void;
  remove: { disabled: boolean; onClick: () => void };
  busy: boolean;
  status: TxStatusProps | null;
};

export function LiquidityForm({ tab, capability, symbols, ranges, range, onRange, amounts, onAmount, rangeNote, add, positions, positionId, onPositionId, remove, busy, status }: LiquidityFormProps) {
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
            <AmountField label={`${symbols[0]} to deposit (max)`} unit={symbols[0]} value={amounts[0]} onChange={(value) => onAmount(0, value)} />
            <AmountField label={`${symbols[1]} to deposit (max)`} unit={symbols[1]} value={amounts[1]} onChange={(value) => onAmount(1, value)} />
            <p className={styles.range} data-in-range={rangeNote.inRange}>
              {rangeNote.text}
            </p>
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
              Remove all
            </Button>
          </section>
        )}
      </div>
      {status ? <TxStatus {...status} /> : null}
    </CapabilityGate>
  );
}
