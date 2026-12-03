import { expect, test } from '@playwright/test';

test.describe('F8 Protocol', () => {
  test('fee ladder marks the applied grade', async ({ page }) => {
    await page.goto('/app/protocol');
    await expect(page.getByRole('heading', { level: 1, name: 'Protocol' })).toBeVisible();
    const ladder = page.getByRole('region', { name: 'TECH fee ladder' });
    await expect(ladder.getByRole('listitem')).toHaveCount(12);
    await expect(ladder.getByRole('listitem').filter({ hasText: 'applied' })).toHaveCount(1);
  });

  test('keeper functions offer refresh grade and pay out rent', async ({ page }) => {
    await page.goto('/app/protocol');
    const keeper = page.getByRole('region', { name: 'Keeper functions' }).first();
    for (const [name, fn] of [
      ['Refresh grade', 'poke'],
      ['Pay out rent', 'drip'],
    ] as const) {
      const item = keeper.getByRole('listitem').filter({ hasText: name });
      await expect(item.getByRole('code')).toHaveText(fn);
      // no wallet in demo: the button stays visible and names what it needs
      await expect(item.getByRole('button', { name: 'Connect a wallet on the fork' })).toBeDisabled();
    }
  });

  test('keeper functions name their basket', async ({ page }) => {
    test.fail(true, 'Protocol repeats an unnamed "Keeper functions" region per basket, so the five are indistinguishable');
    await page.goto('/app/protocol');
    await expect(page.getByRole('region', { name: 'TECH keeper functions' })).toBeVisible({ timeout: 3_000 });
  });
});
