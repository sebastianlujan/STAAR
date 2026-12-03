import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreateBasketForm, type CreateBasketFormProps } from './CreateBasketForm';

const noop = () => undefined;
const props: CreateBasketFormProps = {
  query: '',
  onQuery: noop,
  options: [{ address: '0xa1', symbol: 'QQQ', price: '$500' }],
  onAdd: noop,
  legs: [{ address: '0xa2', symbol: 'NVDA', price: '$150', units: '2' }],
  onUnits: noop,
  onRemove: noop,
  name: 'Mine',
  onName: noop,
  symbol: 'MINE',
  onSymbol: noop,
  nav: '$300 per share',
  steps: ['Create', 'Initialize pool at NAV', 'Refresh grade'],
  cta: { label: 'Create basket', reason: 'Connect a wallet on the fork to create', disabled: true, busy: false, onClick: noop },
  status: null,
};

describe('CreateBasketForm', () => {
  it('renders the pickable assets, the legs with units, NAV, the steps and the blocked reason', () => {
    const html = renderToStaticMarkup(<CreateBasketForm {...props} />);
    for (const text of ['aria-label="Add QQQ"', 'aria-label="NVDA units per share"', 'aria-label="Remove NVDA"', '$300 per share', '<li>Initialize pool at NAV</li>', 'Connect a wallet on the fork to create']) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Create basket<\/button>/);
  });

  it('says so when the search matches nothing', () => {
    expect(renderToStaticMarkup(<CreateBasketForm {...props} options={[]} />)).toContain('No listed asset matches.');
  });
});
