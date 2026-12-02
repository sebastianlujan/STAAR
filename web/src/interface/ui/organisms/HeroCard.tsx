import type { GradeView } from '../../../domain/grade';
import { Badge } from '../atoms/Badge';
import { Constellation, type ConstellationLeg } from '../atoms/Constellation';
import { GradeRing } from '../atoms/GradeRing';
import { Label } from '../atoms/Label';
import { Odometer } from '../atoms/Odometer';
import { Sparkline } from '../atoms/Sparkline';
import { TickerOrb } from '../atoms/TickerOrb';
import styles from './HeroCard.module.css';

export type HeroCardProps = {
  symbol: string;
  legs: readonly ConstellationLeg[];
  grade: GradeView;
  fee: string;
  nav: string;
  change: { text: string; direction: 'up' | 'down' | 'flat' };
  index: readonly number[];
};

export function HeroCard({ symbol, legs, grade, fee, nav, change, index }: HeroCardProps) {
  return (
    <aside className={styles.card} aria-label={`${symbol} basket, sample data`}>
      <header className={styles.head}>
        <Constellation legs={legs} size={56} />
        <div className={styles.name}>
          <span className={styles.symbol}>{symbol}</span>
          <span className={styles.orbs}>
            {legs.map((leg) => (
              <TickerOrb key={leg.symbol} symbol={leg.symbol} size={28} />
            ))}
          </span>
        </div>
        <Label kind="DEMO DATA" />
      </header>
      <div className={styles.grade}>
        <GradeRing grade={grade} />
        <div className={styles.fee}>
          <span className={styles.caption}>Grade fee</span>
          <Badge tone="accent">{fee}</Badge>
        </div>
      </div>
      <div className={styles.nav}>
        <Odometer value={nav} direction={change.direction} />
        <span className={styles.change} data-direction={change.direction}>
          {change.text} over 1 week
        </span>
      </div>
      <div className={styles.line}>
        <Sparkline points={index} label={`${symbol} index, one week`} width={320} height={56} />
      </div>
    </aside>
  );
}
