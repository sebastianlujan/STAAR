'use client';

import { useState } from 'react';
import { Icon } from '../../../atoms/Icon';
import { TxStatus, type TxStatusProps } from '../../../molecules/TxStatus';
import { DialogActions, DialogHead, DialogNote } from '../../shared/TradeTicketDialog/TradeTicketDialog';
import styles from './CreateBasketForm.module.css';

type Option = { address: string; symbol: string; name: string; price: string };

export type CreateBasketFormProps = {
  simulated: boolean;
  onClose: () => void;
  query: string;
  onQuery: (value: string) => void;
  total: number;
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
  valid: boolean;
  cta: { label: string; reason: string | null; disabled: boolean; busy: boolean; onClick: () => void };
  status: TxStatusProps | null;
};

// the prototype's two-step basket dialog: define (search assets, set units) then review
export function CreateBasketForm(props: CreateBasketFormProps) {
  const { simulated, onClose, query, onQuery, total, options, onAdd, legs, onUnits, onRemove, name, onName, symbol, onSymbol, nav, valid, cta, status } = props;
  const [reviewing, setReviewing] = useState(false);
  const valueLabel = simulated ? 'Example value per share' : 'Value per share';
  if (reviewing)
    return (
      <>
        <DialogHead mark={simulated ? 'DRAFT ONLY · REVIEW' : 'REVIEW'} title={name.trim()} closeLabel="Close review" onClose={onClose} />
        <DialogNote>{`${symbol.trim()} · ${legs.length} underlying ${legs.length === 1 ? 'asset' : 'assets'}`}</DialogNote>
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
        <div className={styles.value}>
          <span>{valueLabel}</span>
          <strong>{nav}</strong>
        </div>
        <DialogNote>
          {simulated
            ? 'Check the fixed units above, or go Back to edit. Save example draft keeps this composition for the session only; launching and funding a real market are separate steps.'
            : 'Check the fixed units above, or go Back to edit. Create basket creates it, initializes its pool at reference value, then refreshes the grade. It does not seed liquidity, and units cannot change later.'}
        </DialogNote>
        {cta.reason ? <p className={styles.reason}>{cta.reason}</p> : null}
        {status ? <TxStatus {...status} /> : null}
        <DialogActions back={{ label: 'Back', onClick: () => setReviewing(false) }} next={{ label: cta.busy ? 'Creating…' : cta.label, disabled: cta.disabled || cta.busy, onClick: cta.onClick }} />
      </>
    );
  return (
    <>
      <DialogHead mark={simulated ? 'BASKET DRAFT · EXAMPLE ASSETS' : 'NEW BASKET · LISTED ASSETS'} title="Define your basket" closeLabel="Close basket draft" onClose={onClose} />
      <DialogNote>{`Name the basket, search for assets, then set fixed units per share. Review before ${simulated ? 'saving' : 'creating'}.`}</DialogNote>
      <div className={styles.names}>
        <label className={styles.field}>
          <span>Name</span>
          <input autoComplete="off" maxLength={32} placeholder="Future compute" value={name} onChange={(e) => onName(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Symbol</span>
          <input autoComplete="off" maxLength={32} placeholder="COMP" value={symbol} onChange={(e) => onSymbol(e.target.value.toUpperCase())} />
        </label>
      </div>
      <div className={styles.label}>
        <span>Choose underlying assets</span>
        <span>{`${total} ${simulated ? 'reference' : 'listed'} tickers`}</span>
      </div>
      <div className={styles.search}>
        <Icon name="search" size={16} aria-hidden="true" />
        <input type="search" autoComplete="off" aria-label="Search ticker or asset name" placeholder="Search ticker or name" value={query} onChange={(e) => onQuery(e.target.value)} />
        {query ? (
          <button type="button" aria-label="Clear search" onClick={() => onQuery('')}>
            <Icon name="close" size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <ul className={styles.options} aria-label="Listed assets">
        {options.map((o) => (
          <li key={o.address}>
            <div>
              <strong>{o.symbol}</strong>
              <small>{o.name}</small>
            </div>
            <span>{o.price}</span>
            <button type="button" onClick={() => onAdd(o.address)} aria-label={`Add ${o.symbol}`}>
              Add
            </button>
          </li>
        ))}
        {options.length === 0 ? <li className={styles.empty}>No unselected assets match your search.</li> : null}
      </ul>
      <div className={styles.label}>
        <span>Selected assets</span>
        <span>Units per basket share</span>
      </div>
      {legs.length === 0 ? (
        <p className={styles.empty}>Add an asset to set its fixed units per share.</p>
      ) : (
        <ul className={styles.legs} aria-label="Selected assets">
          {legs.map((leg) => (
            <li key={leg.address}>
              <strong>{leg.symbol}</strong>
              <input inputMode="decimal" autoComplete="off" aria-label={`${leg.symbol} units per share`} value={leg.units} onChange={(e) => onUnits(leg.address, e.target.value)} />
              <button type="button" aria-label={`Remove ${leg.symbol}`} onClick={() => onRemove(leg.address)}>
                <Icon name="close" size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.value}>
        <span>{valueLabel}</span>
        <strong>{nav}</strong>
      </div>
      <p className={styles.foot}>
        {simulated
          ? 'Fixed units define what one share holds. Example prices are illustrative; creation does not add market liquidity.'
          : "Fixed units define what one share holds. Prices are the oracle's reference values; creation does not add market liquidity."}
      </p>
      {status ? <TxStatus {...status} /> : null}
      <DialogActions back={{ label: 'Cancel', onClick: onClose }} next={{ label: 'Review draft', disabled: !valid, onClick: () => setReviewing(true) }} />
    </>
  );
}
