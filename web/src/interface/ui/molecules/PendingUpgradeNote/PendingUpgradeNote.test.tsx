import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PendingUpgradeNote } from './PendingUpgradeNote';

const text = (html: string) => html.replace(/<!-- -->|<[^>]+>/g, '');

describe('PendingUpgradeNote', () => {
  it('states the pending grade, the new fee and the wait', () => {
    expect(text(renderToStaticMarkup(<PendingUpgradeNote letter="A" percent="0.10%" remaining="3 days" />))).toBe('Grade A pending · fee drops to 0.10% in 3 days');
  });

  it('labels an estimated wait', () => {
    expect(renderToStaticMarkup(<PendingUpgradeNote letter="A" percent="0.10%" remaining="5 days" estimate />)).toContain('>estimate<');
  });
});
