import type { GradeView } from '../../../domain/grade';
import { Badge } from '../atoms/Badge';
import { Constellation, type ConstellationLeg } from '../atoms/Constellation';
import { GradeRing } from '../atoms/GradeRing';
import { DataSourceBadge } from '../atoms/DataSourceBadge';
import { Label } from '../atoms/Label';
import { Odometer } from '../atoms/Odometer';
import { StatusPill, type StatusState } from '../atoms/StatusPill';
import { TickerOrb } from '../atoms/TickerOrb';
import { MiniPriceChart } from '../molecules/MiniPriceChart';
import styles from './HeroCard.module.css';

export type HeroCardProps = {
  symbol: string;
  legs: readonly ConstellationLeg[];
  grade: GradeView;
  fee: string;
  nav: string;
  change: { text: string; direction: 'up' | 'down' | 'flat' };
  // USD per share over the past week, oldest first
  prices: readonly number[];
  source?: 'demo' | 'live';
  status?: StatusState;
};

export function HeroCard({ symbol, legs, grade, fee, nav, change, prices, source = 'demo', status }: HeroCardProps) {
  return (
    <aside className={styles.card} aria-label={`${symbol} basket, ${source === 'live' ? 'live data' : 'sample data'}`}>
      <header className={styles.head}>
        <Constellation legs={legs} size={40} />
        <div className={styles.name}>
          <span className={styles.symbol}>{symbol}</span>
          <span className={styles.orbs}>
            {legs.map((leg) => (
              <TickerOrb key={leg.symbol} symbol={leg.symbol} size={22} />
            ))}
          </span>
        </div>
        {source === 'live' ? <DataSourceBadge status="fork-live" /> : <Label kind="DEMO DATA" />}
      </header>

      <div className={styles.top}>
        <div className={styles.nav}>
          <span className={styles.caption}>Basket value per share</span>
          <Odometer value={`$${nav}`} direction={change.direction} />
          <span className={styles.change} data-direction={change.direction}>
            {change.text} <span className={styles.window}>past week</span>
          </span>
        </div>
        <div className={styles.grade}>
          <GradeRing grade={grade} />
          <dl className={styles.facts}>
            <div>
              <dt className={styles.caption}>Grade fee</dt>
              <dd>
                <Badge tone="accent">{fee}</Badge>
              </dd>
            </div>
            {status ? (
              <div>
                <dt className={styles.caption}>Swaps</dt>
                <dd>
                  <StatusPill state={status} />
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </div>

      <MiniPriceChart prices={prices} label={`${symbol} basket value per share, one week`} direction={change.direction} />
    </aside>
  );
}
