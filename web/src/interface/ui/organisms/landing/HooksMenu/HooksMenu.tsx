import styles from './HooksMenu.module.css';

import { HOOK_ITEMS } from '../hookItems';

export function HooksMenu() {
  return (
    <div className={styles.menu}>
      <button type="button" className={styles.trigger} popoverTarget="hooks-menu">
        Hooks
      </button>
      <div id="hooks-menu" popover="auto" className={styles.panel}>
        <ul className={styles.list}>
          {HOOK_ITEMS.map((item) => (
            <li key={item.id}>
              <a className={styles.item} href={`#${item.id}`}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
