import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShortPreview, type ShortPreviewProps } from './ShortPreview';

const props: ShortPreviewProps = {
  symbol: 'TECH',
  collateral: '1000',
  size: '1',
  onCollateral: () => undefined,
  onSize: () => undefined,
  rows: [['Max LTV', '49%']],
  quoteNote: 'Enter collateral and a size',
  cta: { label: 'Coming soon', disabled: true, onClick: () => undefined },
};

describe('ShortPreview', () => {
  it('is labelled Illustrative with a disabled Coming soon action', () => {
    const html = renderToStaticMarkup(<ShortPreview {...props} />);
    expect(html).toContain('Illustrative');
    expect(html).toContain('Max LTV');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Coming soon/);
  });

  it('enables the action when the view model says live, with no component change', () => {
    expect(renderToStaticMarkup(<ShortPreview {...props} cta={{ label: 'Open short', disabled: false, onClick: () => undefined }} />)).not.toContain('disabled=""');
  });
});
