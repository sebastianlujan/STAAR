import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, screenshot } from './helpers';

async function openSheet(page: Page) {
  await page.goto('/app/curate');
  await page.getByRole('region', { name: 'Create a basket' }).getByRole('button', { name: 'Create a basket' }).click();
  const sheet = page.getByRole('dialog', { name: 'Create a basket' });
  await expect(sheet.getByRole('region', { name: 'New basket' })).toBeVisible();
  return sheet;
}

test.describe('G17 Create a basket', () => {
  test('picks legs with search, previews NAV and simulates the create in demo', async ({ page }, info) => {
    const sheet = await openSheet(page);
    await expect(sheet.getByText('Demo: a create is simulated and nothing is sent.')).toBeVisible();
    await expect(sheet.getByRole('list', { name: 'Steps' }).getByRole('listitem')).toHaveText(['Create', 'Initialize pool at NAV', 'Refresh grade']);
    await expect(sheet.getByRole('button', { name: 'Review draft' })).toBeDisabled();
    await expect(sheet.getByText('Add at least one leg')).toBeVisible();

    const search = sheet.getByRole('searchbox', { name: 'Find a listed asset' });
    await search.fill('nv');
    await expect(sheet.getByRole('list', { name: 'Listed assets' }).getByRole('button')).toHaveCount(1);
    await sheet.getByRole('button', { name: 'Add NVDA' }).click();
    await search.fill('');
    await sheet.getByRole('button', { name: 'Add QQQ' }).click();
    await expect(sheet.getByRole('button', { name: 'Add NVDA' })).toHaveCount(0);
    await sheet.getByRole('textbox', { name: 'NVDA units per share' }).fill('2');
    await expect(sheet.getByText(/^\$[\d,.]+ per share$/)).toBeVisible();

    await sheet.getByRole('textbox', { name: 'Name' }).fill('My chips');
    await sheet.getByRole('textbox', { name: 'Symbol' }).fill('mine');
    await expect(sheet.getByRole('textbox', { name: 'Symbol' })).toHaveValue('MINE');
    await expectNoHorizontalScroll(page);
    await screenshot(page, info, 'create-sheet');

    await sheet.getByRole('button', { name: 'Review draft' }).click();
    await sheet.getByRole('button', { name: 'Simulate create' }).click();
    await expect(sheet.getByRole('status')).toHaveText('Simulated, no funds moved');
    await sheet.getByRole('button', { name: 'Back' }).first().click();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByText('Simulated this session: MINE')).toBeVisible();
  });

  test('removing the last leg blocks the CTA again', async ({ page }) => {
    const sheet = await openSheet(page);
    await sheet.getByRole('button', { name: 'Add QQQ' }).click();
    await sheet.getByRole('textbox', { name: 'Name' }).fill('One');
    await sheet.getByRole('textbox', { name: 'Symbol' }).fill('ONE');
    await expect(sheet.getByRole('button', { name: 'Review draft' })).toBeEnabled();
    await sheet.getByRole('button', { name: 'Remove QQQ' }).click();
    await expect(sheet.getByRole('button', { name: 'Review draft' })).toBeDisabled();
  });

  test('a simulated basket joins the Curate seat list', async ({ page }) => {
    test.fail(true, 'demo keeps a fixed set of five baskets: a simulated create has no pool, seat or grade to list');
    const sheet = await openSheet(page);
    await sheet.getByRole('button', { name: 'Add QQQ' }).click();
    await sheet.getByRole('textbox', { name: 'Name' }).fill('One');
    await sheet.getByRole('textbox', { name: 'Symbol' }).fill('ONE');
    await sheet.getByRole('button', { name: 'Review draft' }).click();
    await sheet.getByRole('button', { name: 'Simulate create' }).click();
    await sheet.getByRole('button', { name: 'Back' }).first().click();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('combobox', { name: 'Basket' }).getByRole('option')).toHaveCount(6, { timeout: 3000 });
  });
});
