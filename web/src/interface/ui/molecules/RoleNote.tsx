import type { ReactNode } from 'react';
import styles from './RoleNote.module.css';

export type RoleNoteProps = { title: string; art?: string; children: ReactNode };

// compact, always-visible role context; the art is decorative and hides on narrow screens
export function RoleNote({ title, art, children }: RoleNoteProps) {
  return (
    <aside className={styles.note} aria-label={title}>
      <div className={styles.body}>
        <h2 className={styles.title}>{title}</h2>
        {children}
      </div>
      {art ? <img className={styles.art} src={art} alt="" aria-hidden="true" width={294} height={140} loading="lazy" decoding="async" /> : null}
    </aside>
  );
}
