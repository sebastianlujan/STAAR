import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';

// demo basket vaults, seeded in src/infrastructure/demo
export const BASKETS = {
  TECH: '0x0000000000000000000000000000000000000b01',
  MEGA: '0x0000000000000000000000000000000000000b02',
  CHIPS: '0x0000000000000000000000000000000000000b03',
  BALLAST: '0x0000000000000000000000000000000000000b04',
  MOONSHOT: '0x0000000000000000000000000000000000000b05',
} as const;

export type BasketSymbol = keyof typeof BASKETS;

export const basketPath = (symbol: BasketSymbol, side?: 'buy' | 'sell'): string => `/app/b/${BASKETS[symbol]}${side ? `?side=${side}` : ''}`;

export const isPhone = (info: TestInfo): boolean => info.project.name === 'phone';

export async function gotoBasket(page: Page, symbol: BasketSymbol, side?: 'buy' | 'sell'): Promise<void> {
  await page.goto(basketPath(symbol, side));
  await expect(page.getByRole('heading', { level: 1, name: symbol })).toBeVisible();
}

// desktop shows the ticket as a sticky card; phones open it as a sheet from the Buy / Sell bar
export async function openTicket(page: Page, info: TestInfo, side: 'Buy' | 'Sell' = 'Buy'): Promise<Locator> {
  const ticket = page.getByRole('complementary', { name: /ticket$/ });
  if (isPhone(info)) await page.getByRole('button', { name: side, exact: true }).click();
  else await ticket.getByRole('group', { name: 'Trade side' }).getByRole('button', { name: side }).click();
  await expect(ticket).toBeVisible();
  return ticket;
}

// mobile emulation widens innerWidth to fit overflowing content, so compare against the configured viewport too
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const width = Math.min(await page.evaluate(() => window.innerWidth), page.viewportSize()?.width ?? Infinity);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll, 'page is wider than the viewport').toBeLessThanOrEqual(width);
}

export async function screenshot(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: `e2e/screenshots/${info.project.name}-${name}.png`, fullPage: true, animations: 'disabled' });
}
