import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WalletControls } from './WalletControls';

const noop = () => undefined;

describe('WalletControls', () => {
  it('renders nothing but a button per offered action', () => {
    expect(renderToStaticMarkup(<WalletControls action={null} faucet={null} note={null} />)).not.toContain('button');
    const html = renderToStaticMarkup(<WalletControls action={{ label: 'Connect wallet', busy: false, onClick: noop }} faucet={{ busy: true, onClick: noop }} note={{ text: 'try again in 24 hours', icon: 'clock' }} />);
    expect(html).toContain('Connect wallet');
    expect(html).toContain('Get test funds');
    expect(html).toContain('try again in 24 hours');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('<svg');
  });
});
