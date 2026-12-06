'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../../atoms/Icon/Icon';
import styles from './ChartDialog.module.css';

export type ChartDialogProps = { open: boolean; title: string; note: string; eyebrow?: string; onClose: () => void; closeLabel?: string; narrow?: boolean; dismissible?: boolean; review?: boolean; variant?: 'chart' | 'analytics' | 'asset' | 'create' | 'kind' | 'action'; children: ReactNode };

// Native close events from a nested review must not dismiss its editable parent.
export function closeOwnDialog(event: { target: EventTarget | null; currentTarget: EventTarget }, onClose: () => void) {
  if (event.target === event.currentTarget) onClose();
}

// native modal dialog: showModal makes the page inert (focus trap) and Esc fires close
export function ChartDialog({ open, title, note, eyebrow, onClose, closeLabel = 'Close full view', narrow = false, dismissible = true, review = false, variant = 'chart', children }: ChartDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // children mount only once the dialog is laid out, so a chart inside measures its real width
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    setShown(open);
  }, [open]);

  return (
    <dialog ref={ref} className={styles.dialog} data-narrow={narrow} data-variant={variant} data-review={review} aria-labelledby={titleId} onCancel={(event) => { if (!dismissible) event.preventDefault(); }} onClose={(event) => { if (dismissible) closeOwnDialog(event, onClose); }}>
      <header className={styles.header}>
        <div>{eyebrow ? <div className={styles.eyebrow}>{eyebrow}</div> : null}<h2 id={titleId} className={styles.title}>
          {title}
        </h2></div>
        <button type="button" className={styles.close} aria-label={closeLabel} disabled={!dismissible} onClick={onClose}>
          <Icon name="close" aria-hidden="true" />
        </button>
      </header>
      {shown ? children : null}
      {note ? <p className={styles.note}>{note}</p> : null}
    </dialog>
  );
}
