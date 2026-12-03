import { formatUnits, parseAbi } from 'viem';
import { basketOf, rpc } from './chain';
import { expect, test } from './wallet';

const riskAbi = parseAbi(['function riskOf(address basket) view returns (uint8 notch, bool frozen)']);
const seatAbi = parseAbi(['function minRent(uint8 notch) view returns (uint256)', 'function lvrRent(address basket) view returns (uint256)']);

// read-only: the shared fork's seat stays free for reviewers, so no bid is ever sent
test('Curate: the TECH seat shows the on-chain floor and an open bid form', async ({ page, fork }) => {
  const { vault, seat } = basketOf(fork.config, 'TECH');
  const [notch] = await rpc().readContract({ address: fork.config.oracle, abi: riskAbi, functionName: 'riskOf', args: [vault] });
  const [minRent, lvrRent] = await Promise.all([
    rpc().readContract({ address: seat, abi: seatAbi, functionName: 'minRent', args: [notch] }),
    rpc().readContract({ address: seat, abi: seatAbi, functionName: 'lvrRent', args: [vault] }),
  ]);
  const floor = Number(formatUnits(minRent > lvrRent ? minRent : lvrRent, 6));

  await page.goto('/app/curate');
  await page.getByRole('combobox', { name: 'Basket' }).selectOption({ label: 'TECH · Tech' });
  const card = page.getByRole('article', { name: 'TECH fee-rights seat' });
  const shown = card.getByRole('definition').filter({ hasText: /USDG per day$/ });
  await expect(shown).toHaveText(/^[\d,.]+ USDG per day$/);
  expect(Number((await shown.innerText()).replace(/[^\d.]/g, ''))).toBeCloseTo(floor, 1);

  const bid = card.getByRole('region', { name: 'Bid for the seat' });
  const rent = bid.getByRole('textbox', { name: /^Rent per day/ });
  await expect(rent).toHaveAccessibleName(new RegExp(`Minimum ${(await shown.innerText()).replace(' per day', '')}`));
  await expect(bid.getByRole('button', { name: 'Place bid' })).toBeDisabled();
  await rent.fill(String(floor * 2));
  await expect(bid.getByRole('button', { name: 'Place bid' })).toBeEnabled();
  expect(fork.sent).toHaveLength(0);
});
