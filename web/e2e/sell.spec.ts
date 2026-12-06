import { expect, test } from '@playwright/test';
import { gotoBasket, openTicket } from './helpers';

test.describe('F2 Sell', () => {
  test('?side=sell opens the Sell ticket', async ({ page }) => {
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
    await expect(ticket.getByRole('textbox', { name: /^You pay.*TECH$/ })).toBeVisible();
    await ticket.getByLabel('You pay').fill('2');
    await expect(ticket.getByRole('textbox', { name: /^You receive.*USDG$/ })).toHaveValue(/\d/);
    await ticket.getByText(/^Fee .* · Price impact/).click();
    await expect(ticket.getByRole('term').filter({ hasText: 'Min received' })).toBeVisible();
    await ticket.getByRole('button', { name: 'Simulate sell' }).click();
    await expect(ticket.getByRole('status').filter({ hasText: 'Simulated, no funds moved' })).toBeVisible();
    await expect(ticket.getByText(/You hold [\d.,]+ TECH/)).toBeVisible();
    await expect(ticket.getByRole('link', { name: 'View in Portfolio' })).toHaveAttribute('href', '/app/portfolio');
  });

  test('50% and Max fill the amount from the demo holding', async ({ page }) => {
    await gotoBasket(page, 'TECH', 'sell');
    const ticket = page.getByRole('complementary', { name: 'Sell TECH ticket' });
    await ticket.getByRole('button', { name: '50%' }).click();
    await expect(ticket.getByLabel('You pay')).toHaveValue('12.5');
    await ticket.getByRole('button', { name: 'Max' }).click();
    await expect(ticket.getByLabel('You pay')).toHaveValue('25');
  });
});
