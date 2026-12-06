import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FAQ_CHIPS, FaqChips } from './FaqChips';
import { FAQ_ITEMS } from '../../landing/faqItems';
import { STORY_COPY } from '../../landing/storyCopy';

describe('FaqChips', () => {
  it('answers with the existing explainers only', () => {
    const existing: readonly string[] = [...FAQ_ITEMS.map((item) => item.a), STORY_COPY.freeze.body];
    for (const chip of FAQ_CHIPS) expect(existing).toContain(chip.a);
    expect(FAQ_CHIPS.map((chip) => chip.q)).toEqual(['What sets the fee?', 'What if it freezes?', 'Can I always exit?']);
  });

  it('opens each answer in its own popover', () => {
    const html = renderToStaticMarkup(<FaqChips />);
    for (const { id } of FAQ_CHIPS) {
      expect(html).toContain(`popoverTarget="faq-chip-${id}"`);
      expect(html).toContain(`id="faq-chip-${id}" popover="auto"`);
    }
  });
});
