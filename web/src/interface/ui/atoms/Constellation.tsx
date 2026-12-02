import styles from './Constellation.module.css';

export type ConstellationLeg = { symbol: string; weight: number };

const CENTER = 50;
const RING = 30;

function starsOf(legs: readonly ConstellationLeg[]) {
  const total = legs.reduce((sum, leg) => sum + leg.weight, 0) || 1;
  return legs.map((leg, i) => {
    const angle = (2 * Math.PI * i) / legs.length - Math.PI / 2;
    const reach = i % 2 === 0 ? RING : RING * 0.65;
    return {
      symbol: leg.symbol,
      x: CENTER + reach * Math.cos(angle),
      y: CENTER + reach * Math.sin(angle),
      r: 2.5 + 7 * Math.sqrt(leg.weight / total),
    };
  });
}

export function Constellation({ legs, size = 64 }: { legs: readonly ConstellationLeg[]; size?: number }) {
  const stars = starsOf(legs);
  return (
    <svg className={styles.constellation} viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={legs.map((leg) => leg.symbol).join(', ')}>
      <polyline className={styles.line} points={stars.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(' ')} />
      {stars.map((s) => (
        <circle key={s.symbol} className={styles.star} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.r.toFixed(1)} />
      ))}
    </svg>
  );
}
