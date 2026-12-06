import { HOOK_ITEMS } from '../hookItems';
import { Plate } from '../Plate/Plate';
import styles from './HookLifecycle.module.css';

export function HookLifecycle() {
  return (
    <Plate index={4} numeral="IV" title="Four callbacks do the work.">
      <p>The pool calls the STARR hook at four points. Open each one to see what it does.</p>
      <ol className={styles.list}>
        {HOOK_ITEMS.map((item) => (
          <li key={item.id}>
            <details id={item.id} className={styles.node}>
              <summary className={styles.summary}>{item.label}</summary>
              <p className={styles.body}>{item.body}</p>
            </details>
          </li>
        ))}
      </ol>
    </Plate>
  );
}
