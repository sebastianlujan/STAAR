'use client';

import { useState } from 'react';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';
import { TxStatus, type TxStatusProps } from '../molecules/TxStatus';
import { ChartDialog } from './ChartDialog';
import styles from './CreateBasketForm.module.css';

type Option = { address: string; symbol: string; price: string };

export type CreateBasketFormProps = {
  query: string;
  onQuery: (value: string) => void;
  options: readonly Option[];
  onAdd: (address: string) => void;
  legs: readonly (Option & { units: string })[];
  onUnits: (address: string, units: string) => void;
  onRemove: (address: string) => void;
  name: string;
  onName: (value: string) => void;
  symbol: string;
  onSymbol: (value: string) => void;
  nav: string;
  steps: readonly string[];
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

export function CreateBasketForm(props: CreateBasketFormProps) {
  const { query, onQuery, options, onAdd, legs, onUnits, onRemove, name, onName, symbol, onSymbol, nav, steps, cta, status } = props;
  const [reviewing, setReviewing] = useState(false);
  return (
    <section className={styles.form} aria-label="New basket">
      <label className={styles.field}>
        <span>Find a listed asset</span>
        <input type="search" autoComplete="off" placeholder="NVDA, QQQ…" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
      <ul className={styles.options} aria-label="Listed assets">
        {options.map((o) => (
          <li key={o.address}>
            <button type="button" onClick={() => onAdd(o.address)} aria-label={`Add ${o.symbol}`}>
              {o.symbol} <span>{o.price}</span>
            </button>
          </li>
        ))}
        {options.length === 0 ? <li className={styles.note}>No listed asset matches.</li> : null}
      </ul>
      <ul className={styles.legs} aria-label="Legs">
        {legs.map((leg) => (
          <li key={leg.address}>
            <span className={styles.symbol}>
              {leg.symbol} <span>{leg.price}</span>
            </span>
            <input inputMode="decimal" autoComplete="off" aria-label={`${leg.symbol} units per share`} value={leg.units} onChange={(e) => onUnits(leg.address, e.target.value)} />
            <button type="button" className={styles.remove} aria-label={`Remove ${leg.symbol}`} onClick={() => onRemove(leg.address)}>
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.names}>
        <label className={styles.field}>
          <span>Name</span>
          <input autoComplete="off" value={name} onChange={(e) => onName(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Symbol</span>
          <input autoComplete="off" value={symbol} onChange={(e) => onSymbol(e.target.value.toUpperCase())} />
        </label>
      </div>
      <p className={styles.nav}>
        Basket value <strong>{nav}</strong>
      </p>
      <ol className={styles.steps} aria-label="Steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Button disabled={cta.disabled} loading={cta.busy} onClick={() => setReviewing(true)}>
        Review draft
      </Button>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {status && !reviewing ? <TxStatus {...status} /> : null}
      <ChartDialog open={reviewing} title={name.trim() || 'Review basket'} closeLabel="Back" narrow note="Create, initialize at reference value, then poke. This does not seed liquidity." onClose={() => setReviewing(false)}>
        <p className={styles.note}>{`${symbol.trim()} · ${legs.length} underlying ${legs.length === 1 ? 'asset' : 'assets'}`}</p>
        <table className={styles.review}>
          <thead>
            <tr>
              <th>Asset</th>
              <th>Fixed units / share</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg) => (
              <tr key={leg.address}>
                <td>{leg.symbol}</td>
                <td>{leg.units}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.nav}>
          Value per share <strong>{nav}</strong>
        </p>
        <p className={styles.note}>Check the fixed units above, or go Back to edit. Units cannot change after creation.</p>
        <div className={styles.names}>
          <Button variant="ghost" onClick={() => setReviewing(false)}>
            Back
          </Button>
          <Button disabled={cta.disabled} loading={cta.busy} onClick={cta.onClick}>
            {cta.label}
          </Button>
        </div>
        {status ? <TxStatus {...status} /> : null}
      </ChartDialog>
    </section>
  );
}
