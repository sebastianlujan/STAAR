import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KeeperPanel } from './KeeperPanel';

const noop = () => undefined;

describe('KeeperPanel', () => {
  it('offers the three keeper functions to anyone and marks rewards coming soon', () => {
    const html = renderToStaticMarkup(
      <KeeperPanel
        symbol="TECH"
        rewards="comingSoon"
        busy={false}
        tx={{ icon: 'check', text: 'Confirmed', tone: 'good' }}
        actions={[
          { name: 'sample', title: 'Record prices', status: 's', button: null, hint: 'Run by the keeper each weekday after 21:05 UTC with verified round hints; one-click sampling is coming soon.' },
          { name: 'poke', title: 'Refresh grade', status: 's', button: { label: 'Refresh grade', onClick: noop, disabled: false } },
          { name: 'drip', title: 'Pay out rent', status: 's', button: { label: 'Pay out rent', onClick: noop, disabled: true } },
        ]}
      />,
    );
    expect(html).toContain('Anyone can call these');
    expect(html).toContain('aria-label="TECH keeper functions"');
    expect(['sample', 'poke', 'drip'].every((name) => html.includes(`<code>${name}</code>`))).toBe(true);
    expect(html.match(/Coming soon/g)).toHaveLength(1);
    expect(html).toContain('Confirmed');
  });
});
