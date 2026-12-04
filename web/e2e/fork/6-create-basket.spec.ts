import { encodeAbiParameters, keccak256, parseAbi, parseEventLogs } from 'viem';
import { basketOf, legAddress, rpc } from './chain';
import { expect, test } from './wallet';

const factoryAbi = parseAbi([
  'event BasketCreated(address indexed _basket, address indexed _predecessor, string _name, string _symbol, address[] _legs, uint256[] _units)',
  'function isBasket(address token) view returns (bool)',
  'function basketCount() view returns (uint256)',
]);
const hookAbi = parseAbi(['function poolKeyOf(address basket) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks))']);
const stateViewAbi = parseAbi(['function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)']);
const KEY_TYPES = [{ type: 'address' }, { type: 'address' }, { type: 'uint24' }, { type: 'int24' }, { type: 'address' }] as const;
const STEPS = ['create', 'initialize the pool', 'poke the grade'];

// every run leaves a basket on the shared fork (the factory has no delete), so each run picks a fresh symbol
test('Create a basket: the Curate sheet creates it, initializes its pool at NAV and pokes its grade', async ({ page, fork }) => {
  const { factory, periphery } = fork.config;
  const read = rpc();
  const countBefore = await read.readContract({ address: factory, abi: factoryAbi, functionName: 'basketCount' });
  const symbol = `E2E${Date.now().toString(36).slice(-5).toUpperCase()}`;

  await page.goto('/app/curate');
  await page.getByRole('region', { name: 'Create a basket' }).getByRole('button', { name: 'Create a basket' }).click();
  const sheet = page.getByRole('dialog', { name: 'Create a basket' });
  await expect(sheet.getByText('Fork only. The contracts are unaudited.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Add QQQ' }).click();
  await sheet.getByRole('button', { name: 'Add NVDA' }).click();
  await sheet.getByRole('textbox', { name: 'NVDA units per share' }).fill('2');
  await expect(sheet.getByText(/^\$[\d,.]+ per share$/)).toBeVisible();
  await sheet.getByRole('textbox', { name: 'Name' }).fill('E2E chips');
  await sheet.getByRole('textbox', { name: 'Symbol' }).fill(symbol);
  await sheet.getByRole('button', { name: 'Review draft' }).click();
  await sheet.getByRole('button', { name: 'Create basket' }).click();

  // each step shows Confirmed, so only Confirmed after the third send, or any revert, ends the flow
  const status = sheet.getByRole('status');
  const tone = () => status.getAttribute('data-tone', { timeout: 1000 }).catch(() => null);
  await expect.poll(async () => ((await tone()) === 'bad' || (fork.sent.length === STEPS.length && (await tone()) === 'good') ? 'settled' : 'running'), { timeout: 150_000 }).toBe('settled');
  const shown = await status.innerText();
  const receipts = await Promise.all(fork.sent.map((hash) => read.waitForTransactionReceipt({ hash })));
  receipts.forEach((receipt, i) => expect(receipt.status, `${STEPS[i]} reverted in ${receipt.transactionHash}`).toBe('success'));
  expect(STEPS.slice(0, receipts.length), `the flow stopped with "${shown}"`).toEqual(STEPS);
  expect(shown).toBe('Confirmed');

  const [created] = parseEventLogs({ abi: factoryAbi, eventName: 'BasketCreated', logs: receipts[0]?.logs ?? [] });
  if (!created) throw new Error('the create receipt has no BasketCreated log');
  expect(created.args._symbol).toBe(symbol);
  expect(created.args._legs.map((leg) => leg.toLowerCase())).toEqual([legAddress(fork.config, 'QQQ'), legAddress(fork.config, 'NVDA')].map((a) => a.toLowerCase()));
  const basket = created.args._basket;
  expect(await read.readContract({ address: factory, abi: factoryAbi, functionName: 'isBasket', args: [basket] })).toBe(true);
  expect(await read.readContract({ address: factory, abi: factoryAbi, functionName: 'basketCount' })).toBe(countBefore + 1n);

  const key = await read.readContract({ address: basketOf(fork.config, 'TECH').hook, abi: hookAbi, functionName: 'poolKeyOf', args: [basket] });
  expect(key.currency0.toLowerCase()).toBe(basket.toLowerCase());
  const poolId = keccak256(encodeAbiParameters(KEY_TYPES, [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks]));
  const [sqrtPriceX96] = await read.readContract({ address: periphery.stateView, abi: stateViewAbi, functionName: 'getSlot0', args: [poolId] });
  expect(sqrtPriceX96, 'the pool is initialized').toBeGreaterThan(0n);
});
