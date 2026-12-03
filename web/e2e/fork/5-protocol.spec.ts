import { isAddressEqual } from 'viem';
import { rpc } from './chain';
import { expect, test } from './wallet';

test('Protocol: Refresh grade sends a permissionless poke that lands on the oracle', async ({ page, fork }) => {
  await page.goto('/app/protocol');
  await page.getByRole('combobox', { name: 'Basket' }).selectOption({ label: 'TECH · Tech' });
  const keeper = page.getByRole('region', { name: 'TECH keeper functions' });
  await keeper.getByRole('button', { name: 'Refresh grade' }).click();

  await expect.poll(() => fork.sent.length, { timeout: 60_000 }).toBe(1);
  const receipt = await rpc().waitForTransactionReceipt({ hash: fork.sent[0] ?? '0x' });
  expect(receipt.status).toBe('success');
  expect(isAddressEqual(receipt.to ?? '0x0000000000000000000000000000000000000000', fork.config.oracle)).toBe(true);
  await expect(keeper.getByRole('status').filter({ hasText: 'Confirmed' })).toBeVisible();
});
