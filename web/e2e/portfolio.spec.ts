import { expect, test } from '@playwright/test';
import { BASKETS, gotoBasket, openTicket } from './helpers';

test.describe('F4 Portfolio', () => {
  test('lists every basket held with Sell and Buy more deep links', async ({ page }) => {
    await page.goto('/app/portfolio');
    await expect(page.getByRole('heading', { level: 1, name: 'Portfolio' })).toBeVisible();
    // one demo label: the top bar pill; no floating badge, no per-page badge
    await expect(page.getByRole('banner').getByText('Simulation', { exact: true })).toBeVisible();
    await expect(page.getByText(/^demo data$/i)).toHaveCount(0);
    const held = page.getByRole('region', { name: 'Baskets held' }).getByRole('listitem');
    await expect(held).toHaveCount(5);
    for (const [symbol, address] of Object.entries(BASKETS)) {
      await expect(page.getByRole('link', { name: `Sell ${symbol}` })).toHaveAttribute('href', `/app/b/${address}?side=sell`);
      await expect(page.getByRole('link', { name: `Buy more ${symbol}` })).toHaveAttribute('href', `/app/b/${address}?side=buy`);
    }
  });

  test('the Sell link lands on the Sell ticket', async ({ page }) => {
    await page.goto('/app/portfolio');
    await page.getByRole('link', { name: 'Sell TECH' }).click();
    await expect(page.getByRole('complementary', { name: 'Sell TECH ticket' })).toBeVisible({ timeout: 3_000 });
  });

  test('a demo buy shows up in the holdings', async ({ page }, info) => {
    test.fail(true, 'Demo holdings are a fixed 25 per basket; a simulated buy never changes them');
    await page.goto('/app/portfolio');
    const tech = page.getByRole('region', { name: 'Baskets held' }).getByRole('listitem').filter({ hasText: 'TECH' });
    const before = await tech.textContent();
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByRole('button', { name: 'Simulate buy' }).click();
    await page.getByRole('link', { name: 'Portfolio' }).first().click();
    await expect(tech).not.toHaveText(before ?? '', { timeout: 3_000 });
  });

  test('Owed legs, seat refunds and curator fees have sections', async ({ page }) => {
    await page.goto('/app/portfolio');
    await expect(page.getByRole('region', { name: /owed/i })).toBeVisible({ timeout: 3_000 });
    for (const [name, empty] of [
      ['Owed legs', 'Nothing owed to you.'],
      ['Seat refunds', 'No outbid bids to refund.'],
      ['Curator fees', 'No seat fees to claim.'],
    ] as const) await expect(page.getByRole('region', { name }).getByText(empty)).toBeVisible();
  });
});
