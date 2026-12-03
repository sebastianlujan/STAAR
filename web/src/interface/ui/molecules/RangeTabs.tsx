import styles from './RangeTabs.module.css';

export type RangeTabsProps<R extends string> = { ranges: readonly R[]; active: R | null; onSelect: (range: R) => void; label?: string };

export function RangeTabs<R extends string>({ ranges, active, onSelect, label = 'Chart range' }: RangeTabsProps<R>) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {ranges.map((range) => (
        <button key={range} type="button" className={styles.tab} aria-pressed={range === active} onClick={() => onSelect(range)}>
          {range}
        </button>
      ))}
    </div>
  );
}
