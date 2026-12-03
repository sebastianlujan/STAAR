import { parseAbi, parseUnits } from 'viem';
import { basketOf, rpc, tokenBalance } from './chain';
import { expect, test } from './wallet';

const vaultAbi = parseAbi(['function legs() view returns (address[] tokens, uint256[] units)', 'function owed(address token, address account) view returns (uint256)']);

test('F5: mint one TECH share in kind, redeem it, and claim any owed leg', async ({ page, fork }) => {
  const { vault } = basketOf(fork.config, 'TECH');
  const [legs] = await rpc().readContract({ address: vault, abi: vaultAbi, functionName: 'legs' });
  const legBalances = () => Promise.all(legs.map((leg) => tokenBalance(leg, fork.address)));
  const owed = () => Promise.all(legs.map((leg) => rpc().readContract({ address: vault, abi: vaultAbi, functionName: 'owed', args: [leg, fork.address] })));
  const [sharesBefore, legsBefore] = await Promise.all([tokenBalance(vault, fork.address), legBalances()]);

  await page.goto('/app/b/TECH');
  const card = page.getByRole('complementary', { name: /TECH ticket$/ });
  await card.getByRole('button', { name: /^Trade in kind/ }).click();
  await card.getByLabel('Shares to mint').fill('1');
  await card.getByRole('button', { name: 'Mint', exact: true }).last().click();
  await expect.poll(() => tokenBalance(vault, fork.address), { timeout: 90_000 }).toBe(sharesBefore + parseUnits('1', 18));
  const legsMinted = await legBalances();
  legsMinted.forEach((balance, i) => expect(balance, `mint pulled leg ${legs[i]}`).toBeLessThan(legsBefore[i] ?? 0n));

  await card.getByRole('group', { name: 'In-kind side' }).getByRole('button', { name: 'Redeem' }).click();
  await card.getByLabel('Shares to redeem').fill('1');
  await card.getByRole('button', { name: 'Redeem', exact: true }).last().click();
  await expect.poll(() => tokenBalance(vault, fork.address), { timeout: 90_000 }).toBe(sharesBefore);
  // redeem pays each leg out, or holds it as owed when the transfer fails
  const [legsRedeemed, owedAfter] = await Promise.all([legBalances(), owed()]);
  legsRedeemed.forEach((balance, i) => expect(balance + (owedAfter[i] ?? 0n), `redeem returned leg ${legs[i]}`).toBeGreaterThan(legsMinted[i] ?? 0n));

  if (owedAfter.every((amount) => amount === 0n)) return;
  await page.goto('/app/portfolio');
  const collect = page.getByRole('region', { name: 'To collect' });
  for (const claim of await collect.getByRole('button', { name: /^Claim / }).all()) await claim.click();
  await expect.poll(owed, { timeout: 90_000 }).toEqual(legs.map(() => 0n));
});
