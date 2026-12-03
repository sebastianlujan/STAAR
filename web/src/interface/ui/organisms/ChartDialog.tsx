'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../atoms/Icon';
import styles from './ChartDialog.module.css';

export type ChartDialogProps = { open: boolean; title: string; note: string; onClose: () => void; children: ReactNode };

// native modal dialog: showModal makes the page inert (focus trap) and Esc fires close
export function ChartDialog({ open, title, note, onClose, children }: ChartDialogProps) {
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
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={onClose}>
      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <button type="button" className={styles.close} aria-label="Close full view" onClick={onClose}>
          <Icon name="close" aria-hidden="true" />
        </button>
      </header>
      {shown ? children : null}
      <p className={styles.note}>{note}</p>
    </dialog>
  );
}
