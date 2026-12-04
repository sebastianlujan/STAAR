import styles from './DataSourceBadge.module.css';

export type BadgeStatus = 'checking' | 'fork-live' | 'fork-offline' | 'demo';
export type DataSourceBadgeProps = { status: BadgeStatus; detail?: string };

const LABELS: Record<BadgeStatus, string> = {
  checking: 'CHECKING',
  'fork-live': 'FORK LIVE',
  'fork-offline': 'FORK OFFLINE',
  demo: 'DEMO DATA',
};

export function DataSourceBadge({ status, detail }: DataSourceBadgeProps) {
  return (
    <span className={styles.badge} data-status={status} title={detail}>
      {LABELS[status]}
    </span>
  );
}
