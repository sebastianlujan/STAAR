import Link from 'next/link';
import type { GradeView } from '../../../domain/grade';
import { StatusPill, type StatusState } from '../atoms/StatusPill';
import styles from './MarketsTable.module.css';

type SortKey = 'symbol' | 'nav' | 'fee';
type Band = 'all' | 'A' | 'B' | 'C' | 'D';

export type MarketsTableRow =
  | {
      kind: 'basket';
      key: string;
      symbol: string;
      name: string | null;
      href: string;
      legs: readonly { symbol: string; weight: number }[];
      nav: string;
      grade: GradeView;
      fee: string;
      feeTo: string;
      state: StatusState;
    }
  | { kind: 'unreadable'; key: string; symbol: string };

export type MarketsTableProps = {
  rows: readonly MarketsTableRow[];
  sort: { key: SortKey; dir: 'asc' | 'desc' };
  band: Band;
  text: string;
  onSort: (key: SortKey) => void;
  onBand: (band: Band) => void;
  onText: (text: string) => void;
};

const BANDS: readonly Band[] = ['all', 'A', 'B', 'C', 'D'];
const SEARCH_ICON = 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15 15l6 6';
const ARROW_ICON = 'M5 12h14M14 7l5 5-5 5';

function Glyph({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={className ?? styles.icon} aria-hidden="true" viewBox="0 0 24 24">
      <path d={d} />
    </svg>
  );
}

function SortHead({ id, label, sort, onSort, className }: { id: SortKey; label: string; sort: MarketsTableProps['sort']; onSort: (key: SortKey) => void; className?: string }) {
  const active = sort.key === id;
  return (
    <th scope="col" className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={styles.sort} onClick={() => onSort(id)}>
        {label}
      </button>
    </th>
  );
}

function RowCells({ row }: { row: MarketsTableRow }) {
  if (row.kind === 'unreadable') {
    return (
      <>
        <th scope="row">
          <span className={styles.symbol}>{row.symbol}</span>
        </th>
        <td colSpan={4}>Unavailable right now</td>
      </>
    );
  }
  return (
    <>
      <th scope="row">
        <div className={styles.name}>
          <span className={styles.monogram} aria-hidden="true">
            {row.symbol[0]}
          </span>
          <div>
            <div className={styles.symbol}>
              <Link href={row.href} className={styles.rowLink}>
                {row.symbol}
              </Link>
              {row.name ? <span className={styles.label}>{row.name}</span> : null}
              {row.state === 'live' ? null : <StatusPill state={row.state} />}
            </div>
            <div className={styles.legs}>{row.legs.map((leg) => leg.symbol).join(' · ')}</div>
          </div>
        </div>
      </th>
      <td className={`${styles.right} ${styles.num}`}>{row.nav}</td>
      <td className={styles.right}>
        <span className={styles.grade}>{row.grade.kind === 'graded' ? row.grade.letter : 'Not graded'}</span>
      </td>
      <td className={`${styles.right} ${styles.num} ${styles.wide}`}>{row.fee}</td>
      <td className={`${styles.right} ${styles.wide}`}>
        <Glyph d={ARROW_ICON} className={styles.arrow} />
      </td>
    </>
  );
}

export function MarketsTable({ rows, sort, band, text, onSort, onBand, onText }: MarketsTableProps) {
  const count = rows.filter((row) => row.kind === 'basket').length;
  return (
    <section aria-label="Markets">
      <div className={styles.filters}>
        <div className={styles.search}>
          <Glyph d={SEARCH_ICON} />
          <label className={styles.srOnly} htmlFor="marketSearch">
            Search baskets or assets
          </label>
          <input id="marketSearch" className={styles.input} type="search" value={text} onChange={(e) => onText(e.target.value)} placeholder="Search basket or asset" />
        </div>
        <div className={styles.filterGroup} role="group" aria-label="Risk grade">
          {BANDS.map((b) => (
            <button key={b} type="button" className={b === band ? styles.active : undefined} aria-pressed={b === band} onClick={() => onBand(b)}>
              {b === 'all' ? 'All' : `Grade ${b}`}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>No markets match. Clear the search or pick all grades.</p>
      ) : (
        <table className={styles.table}>
          <caption className={styles.srOnly}>Baskets with value per share, volatility grade and swap fee</caption>
          <thead>
            <tr>
              <SortHead id="symbol" label="Basket" sort={sort} onSort={onSort} />
              <SortHead id="nav" label="Value / share" sort={sort} onSort={onSort} className={styles.right} />
              <th scope="col" className={styles.right}>
                Grade
              </th>
              <SortHead id="fee" label="Swap fee" sort={sort} onSort={onSort} className={`${styles.right} ${styles.wide}`} />
              <th scope="col" className={styles.wide}>
                <span className={styles.srOnly}>Open market</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className={styles.row}>
                <RowCells row={row} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className={styles.summary}>
        <span>
          <b>{count}</b> reference baskets
        </span>
        <span>
          Quote currency <b>USDG</b>
        </span>
        <span>Share values are references, not executable quotes</span>
      </div>
    </section>
  );
}
