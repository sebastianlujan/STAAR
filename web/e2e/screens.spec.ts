import { expect, test } from '@playwright/test';
import { basketPath, openTicket, screenshot } from './helpers';

// full-page captures for the UI audit; e2e/screenshots is git-ignored
const SCREENS: [string, string][] = [
  ['landing', '/'],
  ['baskets', '/app'],
  ['basket-tech', basketPath('TECH')],
  ['basket-moonshot', basketPath('MOONSHOT')],
  ['earn', '/app/earn'],
  ['curate', '/app/curate'],
  ['portfolio', '/app/portfolio'],
  ['protocol', '/app/protocol'],
];

test.describe('Screens', () => {
  for (const [name, path] of SCREENS) {
    test(name, async ({ page }, info) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await screenshot(page, info, name);
    });
  }

  test('trade ticket open', async ({ page }, info) => {
    await page.goto(basketPath('TECH'));
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByText(/^Fee .* · Price impact/).click();
    await expect(ticket.getByRole('term').filter({ hasText: 'Min received' })).toBeVisible();
    await page.screenshot({ path: `e2e/screenshots/${info.project.name}-ticket.png`, animations: 'disabled' });
    await ticket.getByRole('button', { name: /^Trade in kind \(mint \/ redeem\)/ }).click();
    await page.screenshot({ path: `e2e/screenshots/${info.project.name}-ticket-in-kind.png`, animations: 'disabled' });
  });
});
