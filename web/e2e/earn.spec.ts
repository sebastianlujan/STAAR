import { expect, test, type Page } from '@playwright/test';
import { BASKETS } from './helpers';

// the Add / Remove forms sit in a collapsed "Add liquidity" disclosure on each pool card
async function openLiquidity(page: Page, symbol: string) {
  const pool = page.getByRole('article', { name: `${symbol} pool` });
  await pool.getByText('Add liquidity', { exact: true }).first().click();
  return pool;
}

test.describe('F6 Earn', () => {
  test('shows one pool card per basket with exits stated open', async ({ page }) => {
    await page.goto('/app/earn');
    await expect(page.getByRole('heading', { level: 1, name: 'Earn' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Questions' }).getByRole('button')).toHaveCount(3);
    for (const symbol of Object.keys(BASKETS)) {
      const pool = page.getByRole('article', { name: `${symbol} pool` });
      await expect(pool.getByRole('heading', { level: 2 })).toContainText(`${symbol} / USDG`);
      for (const term of ['Fee now', 'Pool liquidity', 'Seat']) await expect(pool.getByRole('term').filter({ hasText: term })).toBeVisible();
      await expect(pool.getByText('Exits never freeze', { exact: true })).toBeVisible();
      await expect(pool.getByRole('figure', { name: /^Where the money goes/ })).toBeVisible();
    }
  });

  test('add and remove are offered, and demo says why they are off', async ({ page }) => {
    await page.goto('/app/earn');
    const pool = await openLiquidity(page, 'TECH');
    const add = pool.getByRole('region', { name: 'Add liquidity' });
    await expect(add.getByRole('combobox', { name: 'Range' })).toBeVisible();
    await expect(add.getByRole('textbox', { name: /^TECH to deposit/ })).toBeVisible();
    await expect(add.getByRole('textbox', { name: /^USDG to deposit/ })).toBeVisible();
    await expect(add.getByRole('button', { name: 'Add liquidity' })).toBeDisabled();

    const remove = pool.getByRole('region', { name: 'Remove liquidity' });
    await expect(remove.getByText(/Exits never freeze: removal stays open/)).toBeVisible();
    await expect(remove.getByRole('button', { name: 'Remove all' })).toBeDisabled();
    await expect(pool.getByText('Demo data · connect to the fork to do this for real')).toBeVisible();
  });

  test('demo lets you try an LP amount, like Buy simulates', async ({ page }) => {
    test.fail(true, 'Demo makes the whole LP form inert: range and amounts cannot even be typed');
    await page.goto('/app/earn');
    const add = (await openLiquidity(page, 'TECH')).getByRole('region', { name: 'Add liquidity' });
    await add.getByRole('combobox', { name: 'Range' }).selectOption({ label: 'Full range' }, { timeout: 3_000 });
    await add.getByRole('textbox', { name: /^TECH to deposit/ }).fill('1', { timeout: 3_000 });
  });

  test('Remove is reachable without opening Add liquidity', async ({ page }) => {
    test.fail(true, 'Remove liquidity (an exit that never freezes) is hidden inside the collapsed "Add liquidity" disclosure');
    await page.goto('/app/earn');
    const pool = page.getByRole('article', { name: 'TECH pool' });
    await expect(pool.getByRole('region', { name: 'Remove liquidity' })).toBeVisible({ timeout: 3_000 });
  });
});
