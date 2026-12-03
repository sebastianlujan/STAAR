import styles from './MoneyFlow.module.css';

type Tone = 'trade' | 'fee' | 'rent';
type Step = { node: string } | { edge: string; tone: Tone };

export type MoneyFlowProps = { symbol: string; seated: boolean };

export function flowOf(symbol: string, seated: boolean): { lanes: readonly (readonly Step[])[]; description: string } {
  const trade: Step[] = [{ node: 'You' }, { edge: 'USDG', tone: 'trade' }, { node: 'Pool' }, { edge: symbol, tone: 'trade' }, { node: 'You' }];
  const fees: Step[] = seated
    ? [{ node: 'Pool' }, { edge: 'fee', tone: 'fee' }, { node: 'Seat holder' }, { edge: 'rent', tone: 'rent' }, { node: 'LPs' }]
    : [{ node: 'Pool' }, { edge: 'fee', tone: 'fee' }, { node: 'LPs' }];
  const who = seated ? 'Seated: the seat holder collects the swap fee and pays rent to the LPs.' : 'Unseated: the swap fee goes to the LPs.';
  return { lanes: [trade, fees], description: `You pay USDG to the pool and receive ${symbol}. ${who}` };
}

export function MoneyFlow({ symbol, seated }: MoneyFlowProps) {
  const { lanes, description } = flowOf(symbol, seated);
  return (
    <figure className={styles.flow} data-seated={seated}>
      <figcaption className={styles.eyebrow}>Where the money goes · {seated ? 'Seated' : 'Unseated'}</figcaption>
      <p className={styles.hidden}>{description}</p>
      <div className={styles.lanes}>
        {lanes.map((lane, i) => (
          <div key={i} className={styles.lane} aria-hidden>
            {lane.map((step, j) =>
              'node' in step ? (
                <span key={j} className={styles.node}>
                  {step.node}
                </span>
              ) : (
                <span key={j} className={styles.edge} data-tone={step.tone}>
                  <b>{step.edge}</b>
                </span>
              ),
            )}
          </div>
        ))}
      </div>
      <p className={styles.note}>Selling runs the other way. LP exits never freeze.</p>
    </figure>
  );
}
