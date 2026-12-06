import { FAQ_ITEMS } from '../../landing/faqItems';
import { STORY_COPY } from '../../landing/storyCopy';
import styles from './FaqChips.module.css';

const answerOf = (id: (typeof FAQ_ITEMS)[number]['id']): string => FAQ_ITEMS.find((item) => item.id === id)?.a ?? '';

// the answers are the landing explainers, reused so the app makes no new claims
export const FAQ_CHIPS = [
  { id: 'fee', q: 'What sets the fee?', a: answerOf('price') },
  { id: 'freeze', q: 'What if it freezes?', a: STORY_COPY.freeze.body },
  { id: 'exit', q: 'Can I always exit?', a: answerOf('lp') },
] as const;

export function FaqChips() {
  return (
    <ul className={styles.chips} aria-label="Questions">
      {FAQ_CHIPS.map(({ id, q, a }) => (
        <li key={id}>
          <button type="button" className={styles.chip} popoverTarget={`faq-chip-${id}`}>
            {q}
          </button>
          <div id={`faq-chip-${id}`} popover="auto" role="dialog" aria-label={q} className={styles.panel}>
            <h3>{q}</h3>
            <p>{a}</p>
            <button type="button" className={styles.close} popoverTarget={`faq-chip-${id}`} popoverTargetAction="hide">
              Close
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
