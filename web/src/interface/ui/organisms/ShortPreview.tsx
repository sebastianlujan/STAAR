import { Button } from '../atoms/Button';
import { Label } from '../atoms/Label';
import { AmountField } from '../molecules/AmountField';
import { RowList } from '../molecules/RowList';
import styles from './ShortPreview.module.css';

export type ShortPreviewProps = {
  symbol: string;
  collateral: string;
  size: string;
  onCollateral: (value: string) => void;
  onSize: (value: string) => void;
  rows: readonly (readonly [string, string])[] | null;
  quoteNote: string;
  cta: { label: string; disabled: boolean; onClick: () => void };
};

// the Short ticket body, shown inline in the trade card's Short tab
export function ShortPreview({ symbol, collateral, size, onCollateral, onSize, rows, quoteNote, cta }: ShortPreviewProps) {
  return (
    <div className={styles.body}>
      <span className={styles.tag}>
        <Label kind="Illustrative" />
      </span>
      <AmountField label="Collateral" unit="USDG" value={collateral} onChange={onCollateral} />
      <AmountField label="Short size" unit={symbol} value={size} onChange={onSize} />
      {rows ? <RowList rows={rows} /> : <p className={styles.note}>{quoteNote}</p>}
      <Button disabled={cta.disabled} onClick={cta.onClick}>
        {cta.label}
      </Button>
    </div>
  );
}
