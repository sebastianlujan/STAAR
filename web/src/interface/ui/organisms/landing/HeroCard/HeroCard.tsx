import type { GradeView } from '../../../../../domain/grade';
import { Badge } from '../../../atoms/Badge/Badge';
import { Constellation, type ConstellationLeg } from '../../../atoms/Constellation/Constellation';
import { GradeRing } from '../../../atoms/GradeRing/GradeRing';
import { DataSourceBadge } from '../../../atoms/DataSourceBadge/DataSourceBadge';
import { Label } from '../../../atoms/Label/Label';
import { Odometer } from '../../../atoms/Odometer/Odometer';
import { StatusPill, type StatusState } from '../../../atoms/StatusPill/StatusPill';
import { Sparkline } from '../../../atoms/Sparkline/Sparkline';
import { TickerOrb } from '../../../atoms/TickerOrb/TickerOrb';
import styles from './HeroCard.module.css';

export type HeroCardProps = {
  symbol: string;
  legs: readonly ConstellationLeg[];
  grade: GradeView;
  fee: string;
  nav: string;
  change: { text: string; direction: 'up' | 'down' | 'flat' };
  index: readonly number[];
  source?: 'demo' | 'live';
  status?: StatusState;
};

export function HeroCard({ symbol, legs, grade, fee, nav, change, index, source = 'demo', status }: HeroCardProps) {
  return (
    <aside className={styles.card} aria-label={`${symbol} basket, ${source === 'live' ? 'live data' : 'sample data'}`}>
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
        {source === 'live' ? <DataSourceBadge status="fork-live" /> : <Label kind="DEMO DATA" />}
      </header>
      <div className={styles.grade}>
        <GradeRing grade={grade} />
        <div className={styles.fee}>
          <span className={styles.caption}>Grade fee</span>
          <Badge tone="accent">{fee}</Badge>
          {status ? <StatusPill state={status} /> : null}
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
