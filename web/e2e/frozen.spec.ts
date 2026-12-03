import { expect, test } from '@playwright/test';
import { openTicket } from './helpers';

test.describe('F3 Frozen', () => {
  test('a stale grade pauses swaps and keeps exits open', async ({ page }, info) => {
    test.fail(true, 'Demo cannot freeze a basket from the app: Advance days keeps sampling, and the stale-feed event has no control');
    await page.goto('/app/protocol');
    const simulator = page.getByRole('region', { name: 'Scenario simulator' });
    await simulator.getByText('Scenario simulator').click();
    await simulator.getByRole('button', { name: 'Advance 5 days' }).click();

    // client-side navigation keeps the demo engine, so the basket sees the stale grade
    await page.getByRole('link', { name: 'Baskets' }).first().click();
    await page.getByRole('link', { name: 'TECH', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'TECH' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Basket status' })).toContainText('Swaps paused', { timeout: 5_000 });

    const ticket = await openTicket(page, info, 'Buy');
    await expect(ticket.getByText('Paused for safety · exits stay open')).toBeVisible();
    await expect(ticket.getByRole('button', { name: 'Buy paused' })).toBeDisabled();
    await expect(ticket.getByRole('button', { name: 'Refresh grade' })).toBeVisible();
    await ticket.getByRole('button', { name: 'Trade in kind instead' }).click();
    await expect(ticket.getByRole('heading', { name: 'Mint TECH' })).toBeVisible();
  });
});
