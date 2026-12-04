import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Label, type LabelKind } from './Label';

describe('Label', () => {
  it('shows each honesty label as visible text', () => {
    for (const kind of ['DEMO DATA', 'Illustrative', 'Placeholder', 'estimate', 'simulation'] as LabelKind[]) {
      expect(renderToStaticMarkup(<Label kind={kind} />)).toContain(`>${kind}<`);
    }
  });
});
