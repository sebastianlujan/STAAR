import { Fragment } from 'react';
import { Hint } from '../atoms/Hint';
import styles from './Glossary.module.css';

export const GLOSSARY = {
  grade: 'A letter from A+ to D- that the onchain oracle sets from market risk. It sets the swap fee and can pause swaps.',
  notch: 'One step on the grade scale: 12 notches, A+ to D-. Each notch has its own fee and its own rent floor.',
  'basket value': 'Basket value (NAV, net asset value): what one basket share is worth in the stocks behind it, in USD.',
  seat: 'The fee-rights seat: auctioned per basket. The holder earns the grade fee for the term and pays LPs rent.',
  rent: 'What the seat holder pays for the seat. It streams to in-range LPs with every swap and liquidity change.',
  'in kind': 'Mint or redeem with the stocks themselves, at basket value, instead of trading in the pool. Stays open when swaps pause.',
} as const;

export type GlossaryTerm = keyof typeof GLOSSARY;

// the protocol words a page uses, each one tap away from a plain explanation; tips anchor to the line so none overflow a phone
export function Glossary({ terms }: { terms: readonly GlossaryTerm[] }) {
  return (
    <p className={styles.glossary}>
      Terms:{' '}
      {terms.map((term, index) => (
        <Fragment key={term}>
          {index > 0 ? ' · ' : null}
          <Hint term={term} text={GLOSSARY[term]} />
        </Fragment>
      ))}
    </p>
  );
}
