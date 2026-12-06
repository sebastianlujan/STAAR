import Link from 'next/link';
import type { MarketCategory } from '../../../../../domain/basketInfo';
import { Help } from '../../../atoms/Help/Help';
import type { GradeView } from '../../../../../domain/grade';
import { StatusPill, type StatusState } from '../../../atoms/StatusPill/StatusPill';
import styles from './MarketsTable.module.css';

type SortKey = 'reference' | 'symbol' | 'nav' | 'fee';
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
  category?: MarketCategory;
  onCategory?: (category: MarketCategory) => void;
  onSort: (key: SortKey) => void;
  onBand: (band: Band) => void;
  onText: (text: string) => void;
};

const CATEGORIES: readonly MarketCategory[] = ['All', 'Technology', 'Diversifiers'];
const SEARCH_ICON = 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15 15l6 6';
const ARROW_ICON = 'M5 12h14M14 7l5 5-5 5';

function Glyph({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={className ?? styles.icon} aria-hidden="true" viewBox="0 0 24 24">
      <path d={d} />
    </svg>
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

export function MarketsTable({ rows, text, onText, category = 'All', onCategory }: MarketsTableProps) {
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
        <div className={styles.filterGroup} role="group" aria-label="Market category">
          {CATEGORIES.map((b) => (
            <button key={b} type="button" className={b === category ? styles.active : undefined} aria-pressed={b === category} onClick={() => onCategory?.(b)}>
              {b}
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
              <th scope="col">Basket</th>
              <th scope="col" className={styles.right}>Value / share <Help topic="nav" /></th>
              <th scope="col" className={styles.right}>
                Grade <Help topic="grade" />
              </th>
              <th scope="col" className={`${styles.right} ${styles.wide}`}>Swap fee</th>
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
