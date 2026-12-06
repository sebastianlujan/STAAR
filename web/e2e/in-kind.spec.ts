import { expect, test } from '@playwright/test';
import { gotoBasket, openTicket } from './helpers';

const LEGS = ['QQQ', 'NVDA', 'TSLA'];

test.describe('F5 In kind', () => {
  test('mint and redeem list one row per leg', async ({ page }, info) => {
    await gotoBasket(page, 'TECH');
    const card = await openTicket(page, info, 'Buy');
    await card.getByRole('button', { name: /^Trade in kind \(mint \/ redeem\)/ }).click();

    const kinds = card.getByRole('group', { name: 'In-kind side' });
    await expect(kinds.getByRole('button', { name: 'Mint' })).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('heading', { name: 'Mint TECH' })).toBeVisible();
    await card.getByLabel('Shares to mint').fill('2');
    for (const leg of LEGS) await expect(card.getByRole('term').filter({ hasText: `${leg} you deposit` })).toBeVisible();
    await expect(card.getByRole('definition').filter({ hasText: 'In kind, at basket value' })).toBeVisible();
    // demo data cannot mint, and the button says so
    await expect(card.getByRole('button', { name: 'Demo data · connect to the fork to do this for real' })).toBeDisabled();

    await kinds.getByRole('button', { name: 'Redeem' }).click();
    await expect(card.getByRole('heading', { name: 'Redeem TECH' })).toBeVisible();
    for (const leg of LEGS) await expect(card.getByRole('term').filter({ hasText: `${leg} you receive` })).toBeVisible();

    await card.getByRole('button', { name: 'Back to Buy / Sell' }).click();
    await expect(card.getByRole('group', { name: 'Trade side' })).toBeVisible();
  });
});
