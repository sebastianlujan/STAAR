import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CreateBasketForm, type CreateBasketFormProps } from './CreateBasketForm';

const noop = () => undefined;
const props: CreateBasketFormProps = {
  simulated: false,
  onClose: noop,
  query: '',
  onQuery: noop,
  total: 2,
  options: [{ address: '0xa1', symbol: 'QQQ', name: 'Invesco QQQ', price: '$500' }],
  onAdd: noop,
  legs: [{ address: '0xa2', symbol: 'NVDA', name: 'NVIDIA', price: '$150', units: '2' }],
  onUnits: noop,
  onRemove: noop,
  name: 'Mine',
  onName: noop,
  symbol: 'MINE',
  onSymbol: noop,
  nav: '$300',
  valid: true,
  cta: { label: 'Create basket', reason: 'Connect a wallet on the fork to create', disabled: true, busy: false, onClick: noop },
  status: null,
};

describe('CreateBasketForm', () => {
  it('renders the searchable assets, the selected units and the value per share', () => {
    const html = renderToStaticMarkup(<CreateBasketForm {...props} />);
    for (const text of ['NEW BASKET · LISTED ASSETS', '2 listed tickers', 'Invesco QQQ', 'aria-label="Add QQQ"', 'aria-label="NVDA units per share"', 'aria-label="Remove NVDA"', '$300', 'Value per share']) {
      expect(html).toContain(text);
    }
    expect(html).not.toMatch(/Example|Draft only/i);
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Review draft<\/button>/);
  });

  it('keeps Review draft disabled until the draft is valid, and says so when the search matches nothing', () => {
    const html = renderToStaticMarkup(<CreateBasketForm {...props} valid={false} options={[]} legs={[]} />);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Review draft<\/button>/);
    expect(html).toContain('No unselected assets match your search.');
    expect(html).toContain('Add an asset to set its fixed units per share.');
  });

  it('labels demo drafts as examples', () => {
    expect(renderToStaticMarkup(<CreateBasketForm {...props} simulated />)).toContain('BASKET DRAFT · EXAMPLE ASSETS');
  });
});
