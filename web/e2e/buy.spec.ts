import { expect, test } from '@playwright/test';
import { gotoBasket, openTicket } from './helpers';

test.describe('F1 Buy', () => {
  test('quotes an amount and simulates the buy', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await expect(ticket.getByRole('heading', { name: 'Buy TECH' })).toBeVisible();

    const amount = ticket.getByLabel('You pay');
    await amount.fill('250');
    await expect(ticket.getByRole('textbox', { name: /^You receive.*TECH$/ })).toHaveValue(/\d/);
    // the details sit under a one-line fee and impact summary
    await ticket.getByText(/^Fee .* · Price impact/).click();
    await expect(ticket.getByRole('term').filter({ hasText: 'Fee' })).toBeVisible();
    // the fee row names the grade letter and the recipient
    await expect(ticket.getByRole('definition').filter({ hasText: /^[A-D][+-]? · [\d.]+% to (LPs|the seat holder)/ })).toBeVisible();
    await expect(ticket.getByRole('term').filter({ hasText: 'Price impact' })).toBeVisible();
    await expect(ticket.getByRole('term').filter({ hasText: 'Min received' })).toBeVisible();

    await ticket.getByRole('button', { name: 'Simulate buy' }).click();
    await expect(ticket.getByRole('status').filter({ hasText: 'Simulated, no funds moved' })).toBeVisible();
  });

  test('blocks the CTA without an amount', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByLabel('You pay').fill('');
    // the blocked button says why
    await expect(ticket.getByRole('button', { name: 'Enter an amount', exact: true })).toBeDisabled();
  });

  test('50% and Max fill the amount from the demo balance', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await expect(ticket.getByText('Balance 2,500 USDG')).toBeVisible();
    await ticket.getByRole('button', { name: '50%' }).click();
    await expect(ticket.getByLabel('You pay')).toHaveValue('1250');
    await ticket.getByRole('button', { name: 'Max' }).click();
    await expect(ticket.getByLabel('You pay')).toHaveValue('2500');
  });

  test('success states the holding and links to Portfolio', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByRole('button', { name: 'Simulate buy' }).click();
    await expect(ticket.getByText(/You hold [\d.,]+ TECH/)).toBeVisible();
    await ticket.getByRole('link', { name: 'View in Portfolio' }).click();
    await expect(page).toHaveURL(/\/app\/portfolio$/);
  });
});
