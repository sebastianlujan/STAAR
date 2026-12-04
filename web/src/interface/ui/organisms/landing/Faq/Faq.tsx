import { FAQ_ITEMS } from '../faqItems';
import { Plate } from '../Plate/Plate';
import styles from '../HookLifecycle/HookLifecycle.module.css';

export function Faq() {
  return (
    <Plate index={8} numeral="VIII" title="Questions.">
      <ul className={styles.list}>
        {FAQ_ITEMS.map((item) => (
          <li key={item.id}>
            <details id={`faq-${item.id}`} className={styles.node}>
              <summary className={styles.summary}>{item.q}</summary>
              <p className={styles.body}>{item.a}</p>
            </details>
          </li>
        ))}
      </ul>
    </Plate>
  );
}
