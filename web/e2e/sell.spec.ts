import { expect, test } from '@playwright/test';
import { gotoBasket, isPhone, openTicket } from './helpers';

test.describe('F2 Sell', () => {
  test('?side=sell opens the Sell ticket', async ({ page }, info) => {
    test.fail(isPhone(info), 'Phone: the deep link preselects Sell but leaves the trade sheet closed');
    await gotoBasket(page, 'TECH', 'sell');
    const ticket = page.getByRole('complementary', { name: 'Sell TECH ticket' });
    await expect(ticket).toBeVisible({ timeout: 3_000 });
    await expect(ticket.getByRole('group', { name: 'Trade side' }).getByRole('button', { name: 'Sell' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('the Sell tab quotes USDG out and simulates', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByRole('group', { name: 'Trade side' }).getByRole('button', { name: 'Sell' }).click();
    await expect(ticket.getByRole('heading', { name: 'Sell TECH' })).toBeVisible();
    await expect(ticket.getByRole('textbox', { name: 'You pay TECH' })).toBeVisible();
    await ticket.getByLabel('You pay').fill('2');
    await expect(ticket.getByText(/You'll receive ≈/)).toContainText('USDG');
    await expect(ticket.getByRole('term').filter({ hasText: 'Min received' })).toBeVisible();
    await ticket.getByRole('button', { name: 'Simulate sell' }).click();
    await expect(ticket.getByRole('status').filter({ hasText: 'Simulated, no funds moved' })).toBeVisible();
  });
});
