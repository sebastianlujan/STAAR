import type { FeeRecipient } from '../../../../domain/fee';
import { SLIPPAGE_BPS } from '../../../../domain/amount';
import type { Letter } from '../../../../domain/types';
import { Help } from '../../atoms/Help/Help';
import styles from './QuoteRows.module.css';

export type QuoteRowsProps = {
  receive: string;
  fee: { letter: Letter | null; percent: string; amount: string; recipient: FeeRecipient };
  priceImpact: string;
  minReceived: string;
  vsNav?: string | null;
};

const SLIPPAGE = `${(SLIPPAGE_BPS / 100).toFixed(2)}%`;

export function QuoteRows({ receive, fee, priceImpact, minReceived, vsNav }: QuoteRowsProps) {
  return (
    <>
      <div className={styles.receive}>
        <div className={styles.small}>You receive, estimated</div>
        <div className={styles.value}>{receive}</div>
        {vsNav ? <span className={styles.quiet}>{vsNav}</span> : null}
      </div>
      <dl className={styles.lines}>
        <div>
          <dt>
            Swap fee · {fee.percent} <Help topic="fees" />
          </dt>
          <dd>{fee.amount}</dd>
        </div>
        <div>
          <dt>Price impact</dt>
          <dd>{priceImpact}</dd>
        </div>
        <div>
          <dt>
            Slippage tolerance <Help topic="slippage" />
          </dt>
          <dd>{SLIPPAGE}</dd>
        </div>
        <div>
          <dt>Minimum received</dt>
          <dd>{minReceived}</dd>
        </div>
      </dl>
    </>
  );
}
