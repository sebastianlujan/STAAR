import { expect, test } from '@playwright/test';

test.describe('F7 Curate', () => {
  test('shows the seat, its floor and switches basket', async ({ page }) => {
    await page.goto('/app/curate');
    await expect(page.getByRole('heading', { level: 1, name: 'Curate' })).toBeVisible();
    const select = page.getByRole('combobox', { name: 'Basket' });
    await expect(select.getByRole('option')).toHaveCount(5);

    const tech = page.getByRole('article', { name: 'TECH fee-rights seat' });
    await expect(tech.getByText('Open seat', { exact: true })).toBeVisible();
    await expect(tech.getByRole('term').filter({ hasText: 'Holder' })).toBeVisible();
    const floor = tech.getByRole('definition').filter({ hasText: /USDG per day$/ }).first();
    await expect(floor).toBeVisible();
    await expect(tech.getByRole('definition').filter({ hasText: "Floor set by the pool's LVR" })).toBeVisible();

    const bid = tech.getByRole('region', { name: 'Bid for the seat' });
    await bid.getByRole('textbox', { name: /Rent per day/ }).fill('100');
    await expect(bid.getByRole('button', { name: 'Place bid' })).toBeDisabled();
    await expect(bid.getByText('Bidding needs a wallet on the fork')).toBeVisible();

    const techFloor = await floor.textContent();
    await select.selectOption({ label: 'MOONSHOT · Moonshots' });
    const moon = page.getByRole('article', { name: 'MOONSHOT fee-rights seat' });
    await expect(moon).toBeVisible();
    // a wilder basket has a higher LVR, so a higher floor
    await expect(moon.getByRole('definition').filter({ hasText: /USDG per day$/ }).first()).not.toHaveText(techFloor ?? '');
  });
});
