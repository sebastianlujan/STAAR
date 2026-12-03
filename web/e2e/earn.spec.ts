import { expect, test, type Page } from '@playwright/test';
import { BASKETS } from './helpers';

// each pool row opens a panel on its Add or Remove tab
async function openLiquidity(page: Page, symbol: string, tab: 'Add' | 'Remove' = 'Add') {
  const pool = page.getByRole('article', { name: `${symbol} pool` });
  await pool.getByRole('group', { name: `${symbol} liquidity` }).getByRole('button', { name: tab, exact: true }).click();
  return pool;
}

test.describe('F6 Earn', () => {
  test('shows one compact pool row per basket with exits stated open', async ({ page }) => {
    await page.goto('/app/earn');
    await expect(page.getByRole('heading', { level: 1, name: 'Earn' })).toBeVisible();
    await expect(page.getByText(/Exits never freeze/).first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'Questions' }).getByRole('button')).toHaveCount(3);
    for (const symbol of Object.keys(BASKETS)) {
      const pool = page.getByRole('article', { name: `${symbol} pool` });
      await expect(pool.getByRole('heading', { level: 2 })).toContainText(`${symbol} / USDG`);
      for (const term of ['Fee now', 'Pool liquidity', 'Seat']) await expect(pool.getByRole('term').filter({ hasText: term })).toBeVisible();
      await expect(pool.getByRole('figure', { name: /^Where the money goes/ })).toBeHidden();
    }
    const tech = await openLiquidity(page, 'TECH');
    await expect(tech.getByRole('figure', { name: /^Where the money goes/ })).toBeVisible();
  });

  test('add and remove are offered, and demo says it only simulates', async ({ page }) => {
    await page.goto('/app/earn');
    const pool = await openLiquidity(page, 'TECH');
    const add = pool.getByRole('region', { name: 'Add liquidity' });
    await expect(add.getByRole('combobox', { name: 'Range' })).toBeVisible();
    await expect(add.getByRole('textbox', { name: /^TECH to deposit/ })).toBeVisible();
    await expect(add.getByRole('textbox', { name: /^USDG to deposit/ })).toBeVisible();
    await expect(add.getByRole('button', { name: 'Add liquidity' })).toBeDisabled();
    await expect(pool.getByText('Demo data · connect to the fork to do this for real')).toBeVisible();

    await openLiquidity(page, 'TECH', 'Remove');
    await expect(add).toBeHidden();
    const remove = pool.getByRole('region', { name: 'Remove liquidity' });
    await expect(remove.getByText(/Exits never freeze: removal stays open/)).toBeVisible();
    await expect(remove.getByRole('button', { name: 'Remove all' })).toBeDisabled();
    await remove.getByRole('textbox', { name: /position token id/ }).fill('42');
    await remove.getByRole('button', { name: 'Remove all' }).click();
    await expect(pool.getByText('Simulated, no funds moved')).toBeVisible();
  });

  test('demo lets you try an LP amount, like Buy simulates', async ({ page }) => {
    await page.goto('/app/earn');
    const pool = await openLiquidity(page, 'TECH');
    const add = pool.getByRole('region', { name: 'Add liquidity' });
    await add.getByRole('combobox', { name: 'Range' }).selectOption({ label: 'Full range' });
    await add.getByRole('textbox', { name: /^TECH to deposit/ }).fill('1');
    await add.getByRole('button', { name: 'Half' }).last().click();
    await expect(add.getByRole('textbox', { name: /^USDG to deposit/ })).toHaveValue('1250');
    await add.getByRole('button', { name: 'Add liquidity' }).click();
    await expect(pool.getByText('Simulated, no funds moved')).toBeVisible();
  });

  test('Remove is reachable without opening Add liquidity', async ({ page }) => {
    await page.goto('/app/earn');
    const pool = await openLiquidity(page, 'TECH', 'Remove');
    await expect(pool.getByRole('region', { name: 'Remove liquidity' })).toBeVisible({ timeout: 3_000 });
    await expect(pool.getByRole('region', { name: 'Add liquidity' })).toBeHidden();
  });

  test('?basket= opens that pool and scrolls it into view', async ({ page }) => {
    await page.goto(`/app/earn?basket=${BASKETS.MOONSHOT}`);
    const pool = page.getByRole('article', { name: 'MOONSHOT pool' });
    await expect(pool.getByRole('region', { name: 'Add liquidity' })).toBeVisible();
    await expect(pool).toBeInViewport();
    await expect(page.getByRole('article', { name: 'TECH pool' }).getByRole('region', { name: 'Add liquidity' })).toBeHidden();
  });
});
