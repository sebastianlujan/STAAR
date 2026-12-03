import { erc721Abi } from 'viem';
import { basketOf, rpc, tokenBalance } from './chain';
import { expect, test } from './wallet';

test('F6: add liquidity on TECH, then remove it', async ({ page, fork }) => {
  const { vault } = basketOf(fork.config, 'TECH');
  const usdg = fork.config.tokens.USDG;
  const positions = () => rpc().readContract({ address: fork.config.periphery.positionManager, abi: erc721Abi, functionName: 'balanceOf', args: [fork.address] });
  const balances = () => Promise.all([tokenBalance(vault, fork.address), tokenBalance(usdg, fork.address)]);
  const [techBefore, usdgBefore] = await balances();
  expect(techBefore, 'the trade spec left some TECH to deposit').toBeGreaterThan(0n);
  const positionsBefore = await positions();

  await page.goto('/app/earn');
  const pool = page.getByRole('article', { name: 'TECH pool' });
  const tabs = pool.getByRole('group', { name: 'TECH liquidity' });
  await tabs.getByRole('button', { name: 'Add', exact: true }).click();
  const add = pool.getByRole('region', { name: 'Add liquidity' });
  await add.getByRole('combobox', { name: 'Range' }).selectOption({ label: 'Wide (100 ticks of spacing)' });
  await add.getByRole('textbox', { name: /^TECH to deposit/ }).fill('0.001');
  await add.getByRole('textbox', { name: /^USDG to deposit/ }).fill('5');
  await add.getByRole('button', { name: 'Add liquidity' }).click();
  await expect.poll(positions, { timeout: 90_000 }).toBe(positionsBefore + 1n);
  const [techAdded, usdgAdded] = await balances();
  expect(techAdded).toBeLessThan(techBefore);
  expect(usdgAdded).toBeLessThan(usdgBefore);

  await tabs.getByRole('button', { name: 'Remove', exact: true }).click();
  const remove = pool.getByRole('region', { name: 'Remove liquidity' });
  await expect(remove.getByRole('list', { name: 'Your positions' }).getByRole('listitem')).toHaveCount(1);
  await remove.getByRole('list', { name: 'Your positions' }).getByRole('button', { name: 'Remove' }).click();
  await expect.poll(async () => (await balances())[0], { timeout: 90_000 }).toBeGreaterThan(techAdded);
  expect((await balances())[1]).toBeGreaterThan(usdgAdded);
});
