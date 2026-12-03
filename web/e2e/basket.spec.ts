import { expect, test } from '@playwright/test';
import { gotoBasket, openTicket } from './helpers';

test.describe('Basket page explainers', () => {
  test('money flow states the seat state in words', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    const flow = page.getByRole('figure').filter({ hasText: 'Where the money goes' });
    await expect(flow).toContainText(/Unseated|Seated/);
    await expect(flow).toContainText('LP exits never freeze');
  });

  test('FAQ chips open and close an answer', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    const chips = page.getByRole('list', { name: 'Questions' });
    await expect(chips.getByRole('button')).toHaveCount(3);
    await chips.getByRole('button', { name: 'Can I always exit?' }).click();
    const answer = page.getByRole('dialog', { name: 'Can I always exit?' });
    await expect(answer).toBeVisible();
    await answer.getByRole('button', { name: 'Close' }).click();
    await expect(answer).toBeHidden();
  });

  test('the trade card rates its difficulty', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const ticket = await openTicket(page, info, 'Buy');
    await expect(ticket.getByText('Difficulty: Easy')).toBeVisible();
    await expect(ticket.getByRole('button', { name: /Trade in kind.*Advanced$/ })).toBeVisible();
  });
});
