import Link from 'next/link';
import type { GradeView } from '../../../../../domain/grade';
import { Constellation } from '../../../atoms/Constellation/Constellation';
import { GradeBadge } from '../../../atoms/GradeBadge/GradeBadge';
import { Label } from '../../../atoms/Label/Label';
import { ComingSoon } from '../../../atoms/ComingSoon/ComingSoon';
import { StatusPill, type StatusState } from '../../../atoms/StatusPill/StatusPill';
import styles from './MarketsTable.module.css';

type SortKey = 'symbol' | 'nav' | 'fee';
type Band = 'all' | 'A' | 'B' | 'C' | 'D';

export type MarketsTableRow =
  | {
      kind: 'basket';
      key: string;
      symbol: string;
      href: string;
      legs: readonly { symbol: string; weight: number }[];
      nav: string;
      grade: GradeView;
      fee: string;
      feeTo: string;
      state: StatusState;
    }
  | { kind: 'unreadable'; key: string; symbol: string }
  | { kind: 'illustrative'; key: string; symbol: string };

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

function SortHead({ id, label, sort, onSort }: { id: SortKey; label: string; sort: MarketsTableProps['sort']; onSort: (key: SortKey) => void }) {
  const active = sort.key === id;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={styles.sort} onClick={() => onSort(id)}>
        {label}
      </button>
    </th>
  );
}

function RowCells({ row }: { row: MarketsTableRow }) {
  if (row.kind === 'illustrative') {
    return (
      <>
        <th scope="row">
          <span className={styles.symbol}>{row.symbol}</span>
        </th>
        <td colSpan={5}>
          <Label kind="Illustrative" /> <ComingSoon capability="comingSoon" />
        </td>
      </>
    );
  }
  if (row.kind === 'unreadable') {
    return (
      <>
        <th scope="row">
          <span className={styles.symbol}>{row.symbol}</span>
        </th>
        <td colSpan={5}>Unavailable right now</td>
      </>
    );
  }
  return (
    <>
      <th scope="row">
        <div className={styles.name}>
          <Constellation legs={row.legs} size={40} />
          <span>
            <Link href={row.href} className={styles.symbol}>
              {row.symbol}
            </Link>
            <span className={styles.legs}>{row.legs.map((leg) => leg.symbol).join(' · ')}</span>
          </span>
        </div>
      </th>
      <td className={styles.num}>{row.nav}</td>
      <td>
        <GradeBadge grade={row.grade} />
      </td>
      <td className={styles.num}>{row.fee}</td>
      <td className={styles.wide}>{row.feeTo}</td>
      <td>
        <StatusPill state={row.state} />
      </td>
    </>
  );
}

export function MarketsTable({ rows, sort, band, text, onSort, onBand, onText }: MarketsTableProps) {
  return (
    <section className={styles.section} aria-label="Markets">
      <div className={styles.tools}>
        <label className={styles.field}>
          <span>Search</span>
          <input type="search" value={text} onChange={(e) => onText(e.target.value)} placeholder="Basket or token" />
        </label>
        <label className={styles.field}>
          <span>Grade</span>
          <select value={band} onChange={(e) => onBand(BANDS.find((b) => b === e.target.value) ?? 'all')}>
            {BANDS.map((b) => (
              <option key={b} value={b}>
                {b === 'all' ? 'All grades' : `${b} band`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>No markets match. Clear the search or pick all grades.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <SortHead id="symbol" label="Basket" sort={sort} onSort={onSort} />
              <SortHead id="nav" label="NAV" sort={sort} onSort={onSort} />
              <th scope="col">Grade</th>
              <SortHead id="fee" label="Fee" sort={sort} onSort={onSort} />
              <th scope="col" className={styles.wide}>
                Fee goes to
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <RowCells row={row} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
