import { erc20Abi, maxUint256, parseUnits } from 'viem';
import { basketOf, rpc, tokenBalance } from './chain';
import { expect, test } from './wallet';

test('F1 / F2: buy TECH with USDG through the approvals, see it in Portfolio, then sell some', async ({ page, fork }) => {
  const { vault } = basketOf(fork.config, 'TECH');
  const usdg = fork.config.tokens.USDG;
  const [usdgBefore, techBefore] = await Promise.all([tokenBalance(usdg, fork.address), tokenBalance(vault, fork.address)]);
  expect(usdgBefore, 'the faucet funded the test account').toBeGreaterThan(0n);
  const allowance = () => rpc().readContract({ address: usdg, abi: erc20Abi, functionName: 'allowance', args: [fork.address, fork.config.periphery.permit2] });
  const approved = (await allowance()) > 0n;

  await page.goto('/app/b/TECH');
  const buy = page.getByRole('complementary', { name: 'Buy TECH ticket' });
  await buy.getByLabel('You pay').fill('10');
  await expect(buy.getByRole('textbox', { name: /^You receive.*TECH$/ })).toHaveValue(/\d/);
  await buy.getByRole('button', { name: /^Buy [\d.,]+ TECH$/ }).click();

  await expect.poll(() => tokenBalance(vault, fork.address), { timeout: 90_000 }).toBeGreaterThan(techBefore);
  expect(await tokenBalance(usdg, fork.address)).toBe(usdgBefore - parseUnits('10', 6));
  // step 1 (once) approves USDG to Permit2, step 2 grants the router through Permit2, step 3 swaps
  expect(await allowance()).toBeGreaterThan(maxUint256 / 2n);
  expect(fork.sent).toHaveLength(approved ? 2 : 3);
  await expect(buy.getByRole('status').filter({ hasText: 'Confirmed' })).toBeVisible();

  await page.goto('/app/portfolio');
  const holding = page.getByRole('region', { name: 'Baskets held' }).getByRole('listitem').filter({ hasText: /TECH\s*≈\s*[\d,.]+ USDG/ });
  await expect(holding).toBeVisible();

  const held = await tokenBalance(vault, fork.address);
  await holding.getByRole('link', { name: 'Sell TECH' }).click();
  const sell = page.getByRole('complementary', { name: 'Sell TECH ticket' });
  await sell.getByRole('button', { name: '50%' }).click();
  await sell.getByRole('button', { name: /^Sell [\d.,]+ TECH$/ }).click();
  await expect.poll(() => tokenBalance(vault, fork.address), { timeout: 90_000 }).toBeLessThan(held);
  expect(await tokenBalance(usdg, fork.address)).toBeGreaterThan(usdgBefore - parseUnits('10', 6));
});
