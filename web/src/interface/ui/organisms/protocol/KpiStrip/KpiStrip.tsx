import { StatTile, type StatTileProps } from '../../../molecules/StatTile/StatTile';
import styles from './KpiStrip.module.css';

export function KpiStrip({ tiles }: { tiles: readonly StatTileProps[] }) {
  return (
    <ul className={styles.strip} aria-label="Protocol at a glance">
      {tiles.map((tile) => (
        <li key={tile.label}>
          <StatTile {...tile} />
        </li>
      ))}
    </ul>
  );
}
