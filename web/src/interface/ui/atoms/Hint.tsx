'use client';

import { useId, useState } from 'react';
import styles from './Hint.module.css';

// a dotted-underline term with a short explanation: hover, keyboard focus, or a tap shows it
export function Hint({ term, text }: { term: string; text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className={styles.hint} data-open={open}>
      <button
        type="button"
        className={styles.term}
        aria-describedby={id}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
      >
        {term}
      </button>
      <span role="tooltip" id={id} className={styles.tip}>
        {text}
      </span>
    </span>
  );
}
