import { expect, test } from '@playwright/test';
import { BASKETS, type BasketSymbol, expectNoHorizontalScroll, gotoBasket, isPhone } from './helpers';

const SECTIONS = ['Baskets', 'Portfolio', 'Earn', 'Curate', 'Protocol'];

test.describe('Navigation', () => {
  test('the viewport covers the notch so safe-area insets apply', async ({ page }) => {
    await page.goto('/app');
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  });

  test('top bar on desktop, bottom tabs on phone, reach every section', async ({ page }, info) => {
    await page.goto('/app');
    const top = page.getByRole('banner').getByRole('navigation', { name: 'App' });
    const tabs = page.getByRole('navigation', { name: 'App sections' });
    const nav = isPhone(info) ? tabs : top;
    await expect(isPhone(info) ? top : tabs).toBeHidden();
    for (const name of SECTIONS) {
      await nav.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    }
  });

  test('each of the five baskets opens from the list', async ({ page }) => {
    for (const symbol of Object.keys(BASKETS)) {
      await page.goto('/app');
      await page.getByRole('link', { name: symbol, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: symbol })).toBeVisible();
    }
  });

  test('the chart compares against SPY by default', async ({ page }) => {
    await gotoBasket(page, 'TECH');
    const chart = page.getByRole('region', { name: 'TECH price chart' });
    await chart.getByRole('button', { name: 'More' }).click();
    await expect(chart.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'true');
    await expect(chart.getByRole('button', { name: 'vs S&P 500' })).toHaveAttribute('aria-pressed', 'true');
    await expect(chart.getByRole('list', { name: /against SPY/ })).toContainText('SPY');
  });

  test('a basket symbol in the URL opens the basket', async ({ page }) => {
    await page.goto('/app/b/TECH');
    await expect(page.getByRole('heading', { level: 1, name: 'TECH' })).toBeVisible({ timeout: 3_000 });
    await page.goto('/app/b/moonshot');
    await expect(page.getByRole('heading', { level: 1, name: 'MOONSHOT' })).toBeVisible({ timeout: 3_000 });
  });

  test('no horizontal scroll on the main screens', async ({ page }) => {
    for (const path of ['/', '/app', '/app/earn', '/app/curate', '/app/portfolio', '/app/protocol']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  });

  for (const symbol of Object.keys(BASKETS) as BasketSymbol[]) {
    test(`no horizontal scroll on the ${symbol} page`, async ({ page }) => {
      await gotoBasket(page, symbol);
      await expect(page.getByRole('figure').first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }
});
