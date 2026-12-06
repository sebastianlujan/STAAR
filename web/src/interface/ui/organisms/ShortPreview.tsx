import { Button } from '../atoms/Button';
import { Label } from '../atoms/Label';
import { RowList } from '../molecules/RowList';
import { TokenField } from '../molecules/TokenField';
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
      <div className={styles.boxes}>
        <TokenField label="Collateral" token="USDG" value={collateral} onChange={onCollateral} />
        <TokenField label="Short size" token={symbol} value={size} onChange={onSize} />
      </div>
      {rows ? <RowList rows={rows} /> : <p className={styles.note}>{quoteNote}</p>}
      <Button disabled={cta.disabled} onClick={cta.onClick}>
        {cta.label}
      </Button>
    </div>
  );
}
