import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../ServicesProvider';
import { DataSourceBadge, type BadgeStatus } from '../../ui/atoms/DataSourceBadge/DataSourceBadge';
import { DataSourceBadgeContainer, badgeOf } from './DataSourceBadgeContainer';

const fork = { kind: 'fork', chainId: 466399, chainName: 'STARR fork', watchHealth: () => () => undefined } as const;

describe('DataSourceBadge', () => {
  it('shows one label per status', () => {
    const labels = (['checking', 'fork-live', 'fork-offline', 'demo'] as BadgeStatus[]).map((status) =>
      renderToStaticMarkup(<DataSourceBadge status={status} />).replace(/<[^>]+>/g, ''),
    );
    expect(labels).toEqual(['CHECKING', 'FORK LIVE', 'FORK OFFLINE', 'DEMO DATA']);
  });

  it('is visible while the source is still being detected', () => {
    const html = renderToStaticMarkup(<ServicesProvider><DataSourceBadgeContainer /></ServicesProvider>);
    expect(html).toContain('CHECKING');
  });
});

describe('badgeOf', () => {
  it('maps the source and fork health to a status', () => {
    expect(badgeOf(null, 'live')).toEqual({ status: 'checking' });
    expect(badgeOf({ kind: 'demo', reason: 'chain-mismatch', seed: 42 }, 'live')).toMatchObject({ status: 'demo' });
    expect(badgeOf(fork, 'live')).toMatchObject({ status: 'fork-live' });
    expect(badgeOf(fork, 'offline')).toMatchObject({ status: 'fork-offline' });
  });
});
