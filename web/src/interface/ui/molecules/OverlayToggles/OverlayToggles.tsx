import styles from './OverlayToggles.module.css';

export type OverlayToggle = { id: string; label: string; on: boolean; disabled?: boolean; note?: string };

export function OverlayToggles({ toggles, onToggle }: { toggles: readonly OverlayToggle[]; onToggle: (id: string) => void }) {
  return (
    <div className={styles.toggles} role="group" aria-label="Chart overlays">
      {toggles.map(({ id, label, on, disabled, note }) => (
        <button key={id} type="button" className={styles.toggle} aria-pressed={on} disabled={disabled} title={note} onClick={() => onToggle(id)}>
          {label}
          {disabled && note ? <small>{note}</small> : null}
        </button>
      ))}
    </div>
  );
}
