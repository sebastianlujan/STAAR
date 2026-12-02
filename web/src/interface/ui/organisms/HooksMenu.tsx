import styles from './HooksMenu.module.css';

export const HOOK_ITEMS = [
  { id: 'beforeInitialize', label: 'beforeInitialize' },
  { id: 'beforeSwap', label: 'beforeSwap' },
  { id: 'afterSwap', label: 'afterSwap + return delta' },
] as const;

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
          <li className={styles.note}>Not hooked: liquidity</li>
        </ul>
      </div>
    </div>
  );
}
