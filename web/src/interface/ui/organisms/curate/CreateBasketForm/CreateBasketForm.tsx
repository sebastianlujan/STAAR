'use client';

import { useState } from 'react';
import { ASSET_NAMES } from '../../../../../domain/assetInfo';
import { Button } from '../../../atoms/Button/Button';
import { Icon } from '../../../atoms/Icon/Icon';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus/TxStatus';
import { ChartDialog } from '../../basket/ChartDialog/ChartDialog';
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
  onCancel?: () => void;
  draftOnly?: boolean;
};

export function CreateBasketForm(props: CreateBasketFormProps) {
  const { query, onQuery, options, onAdd, legs, onUnits, onRemove, name, onName, symbol, onSymbol, nav, steps, cta, status, onCancel, draftOnly = false } = props;
  const [reviewing, setReviewing] = useState(false);
  return (
    <section className={styles.form} aria-label="New basket">
      <div className={styles.names}>
        <label className={styles.field}><span>Name</span><input autoComplete="off" maxLength={32} placeholder="Future compute" value={name} onChange={(e) => onName(e.target.value)} /></label>
        <label className={styles.field}><span>Symbol</span><input autoComplete="off" maxLength={32} placeholder="COMP" value={symbol} onChange={(e) => onSymbol(e.target.value.toUpperCase())} /></label>
      </div>
      <div className={styles.fieldLabel}><span>Choose underlying assets</span><span>{options.length + legs.length} registered assets</span></div>
      <label className={styles.field}>
        <span className={styles.srOnly}>Search ticker or asset name</span>
        <input type="search" autoComplete="off" placeholder="Search ticker or name" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
      <ul className={styles.options} aria-label="Listed assets">
        {options.map((o) => <li key={o.address}><div><strong>{o.symbol}</strong><span className={styles.assetName}>{ASSET_NAMES[o.symbol] ?? 'Registered asset'}</span></div><span className={styles.registryPrice}>{o.price}</span><button type="button" onClick={() => onAdd(o.address)} aria-label={`Add ${o.symbol}`}>Add</button></li>)}
        {options.length === 0 ? <li className={styles.note}>No unselected assets match your search.</li> : null}
      </ul>
      <div className={styles.fieldLabel}><span>Selected assets</span><span>Units per basket share</span></div>
      <ul className={styles.legs} aria-label="Legs">
        {legs.map((leg) => <li key={leg.address}><strong>{leg.symbol}</strong><input inputMode="decimal" autoComplete="off" aria-label={`${leg.symbol} units per share`} value={leg.units} onChange={(e) => onUnits(leg.address, e.target.value)} /><button type="button" className={styles.remove} aria-label={`Remove ${leg.symbol}`} onClick={() => onRemove(leg.address)}><Icon name="close" size={16} /></button></li>)}
        {legs.length === 0 ? <li className={styles.note}>Add an asset to set its fixed units per share.</li> : null}
      </ul>
      <p className={styles.nav}>
        Value per share <strong>{nav.replace(/ per share$/, '')}</strong>
      </p>
      <p className={styles.note}>Fixed units define what one share holds. Creation does not add market liquidity.</p>
      <div className={styles.actions}>
        {onCancel ? <Button variant="ghost" onClick={onCancel}>Cancel</Button> : null}
        <Button disabled={cta.disabled} loading={cta.busy} onClick={() => setReviewing(true)}>Review draft</Button>
      </div>
      {cta.reason ? <p className={styles.note}>{cta.reason}</p> : null}
      {status && !reviewing ? <TxStatus {...status} /> : null}
      <ChartDialog open={reviewing} title={name.trim() || 'Review basket'} eyebrow={draftOnly ? 'Draft only · Review' : 'Launch basket · Review'} closeLabel="Back" variant="create" review note="" onClose={() => setReviewing(false)}>
        <p className={styles.reviewNote}>{`${symbol.trim()} · ${legs.length} underlying ${legs.length === 1 ? 'asset' : 'assets'}`}</p>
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
        <p className={`${styles.nav} ${styles.reviewValue}`}>
          Reference value per share <strong>{nav.replace(/ per share$/, '')}</strong>
        </p>
        <p className={styles.reviewNote}>Check the fixed units above, or go Back to edit. Saving this draft keeps this composition for the current session only; launching and funding a real market are separate steps.</p>
        <div className={`${styles.actions} ${styles.reviewActions}`}>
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
