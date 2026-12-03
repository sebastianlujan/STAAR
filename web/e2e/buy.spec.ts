import { expect, test } from '@playwright/test';
import { gotoBasket, openTicket } from './helpers';

test.describe('F1 Buy', () => {
  test('quotes an amount and simulates the buy', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await expect(ticket.getByRole('heading', { name: 'Buy TECH' })).toBeVisible();

    const amount = ticket.getByLabel('You pay');
    await amount.fill('250');
    await expect(ticket.getByText(/You'll receive ≈/)).toContainText('TECH');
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
    await expect(ticket.getByRole('button', { name: 'Buy', exact: true }).last()).toBeDisabled();
    await expect(ticket.getByText('Enter an amount', { exact: true })).toBeVisible();
  });

  test('Half and Max fill the amount from the balance', async ({ page }, info) => {
    test.fail(true, 'Demo has no wallet, so the USDG balance is unknown and Half / Max never render');
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByRole('button', { name: 'Half' }).click({ timeout: 3_000 });
    await ticket.getByRole('button', { name: 'Max' }).click({ timeout: 3_000 });
  });

  test('success states the holding and links to Portfolio', async ({ page }, info) => {
    test.fail(true, 'F1 result "You hold N BASKET · View in Portfolio" is not implemented; success only says "Simulated"');
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await ticket.getByRole('button', { name: 'Simulate buy' }).click();
    await expect(ticket.getByRole('link', { name: /View in Portfolio/ })).toBeVisible({ timeout: 3_000 });
  });
});
