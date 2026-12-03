import { expect, test } from '@playwright/test';
import { BASKETS, gotoBasket, isPhone, openTicket } from './helpers';

test.describe('Basket page explainers', () => {
  test('How it works starts closed and holds the grade, money flow and FAQ', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    const flow = page.getByRole('figure').filter({ hasText: 'Where the money goes' });
    await expect(flow).toBeHidden();
    await page.getByText('How it works', { exact: true }).click();
    await expect(flow).toBeVisible();
    await expect(page.getByRole('heading', { name: /Risk grade/ })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Questions' })).toBeVisible();
  });

  test('money flow states the seat state in words', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    await page.getByText('How it works', { exact: true }).click();
    const flow = page.getByRole('figure').filter({ hasText: 'Where the money goes' });
    await expect(flow).toContainText(/Unseated|Seated/);
    await expect(flow).toContainText('LP exits never freeze');
  });

  test('FAQ chips open and close an answer', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    await page.getByText('How it works', { exact: true }).click();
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

  test('links to Earn and to the Curate seat of this basket', async ({ page }) => {
    await gotoBasket(page, 'MEGA');
    const more = page.getByRole('navigation', { name: 'More for MEGA' });
    await expect(more.getByRole('link', { name: 'Earn on this pool' })).toHaveAttribute('href', `/app/earn?basket=${BASKETS.MEGA}`);
    await more.getByRole('link', { name: 'Curate this basket' }).click();
    await expect(page).toHaveURL(`/app/curate?basket=${BASKETS.MEGA}`);
    await expect(page.getByRole('article', { name: 'MEGA fee-rights seat' })).toBeVisible();
  });

  test('the phone Buy / Sell bar sits on the bottom tabs without covering them', async ({ page }, info) => {
    test.skip(!isPhone(info), 'phone layout only');
    await gotoBasket(page, 'TECH');
    const tabs = await page.getByRole('navigation', { name: 'App sections' }).boundingBox();
    const bar = await page.getByRole('button', { name: 'Buy', exact: true }).locator('..').boundingBox();
    if (tabs === null || bar === null) throw new Error('bar or tabs not rendered');
    expect(Math.abs(bar.y + bar.height - tabs.y)).toBeLessThanOrEqual(1);
    await page.getByRole('navigation', { name: 'App sections' }).getByRole('link', { name: 'Portfolio' }).click();
    await expect(page).toHaveURL(/\/app\/portfolio$/);
  });
});
