import { describe, expect, it, vi } from 'vitest';
import type { TxState } from '../../application/ports/wallet';
import { createForkWallet } from './wallet';
import { ACCOUNT, TX_HASH, createFakeWallet, type FakeWallet, type FakeWalletOptions } from './testing/fakeWallet';

const CHAIN = { chainId: 466399, chainName: 'STARR fork', rpcUrl: 'https://starr.test/rpc' };
const FROZEN = '0xaaa1ec40';

function build(options: FakeWalletOptions = {}, overrides: Partial<Parameters<typeof createForkWallet>[0]> = {}) {
  const provider = createFakeWallet(options);
  const client = { call: vi.fn(async () => ({ data: '0x' as const })), estimateGas: vi.fn(async () => 200_000n), waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' as const })) };
  const fetcher = vi.fn(async () => Response.json({ hashes: [TX_HASH] }));
  const wallet = createForkWallet({ provider, chain: CHAIN, client: client as never, fetch: fetcher as never, faucetUrl: 'https://starr.test/faucet', ...overrides });
  return { provider, client, fetcher, wallet };
}
const methods = (provider: FakeWallet) => provider.calls.map((c) => c.method);

describe('createForkWallet', () => {
  it('is unavailable without an injected provider', async () => {
    const wallet = createForkWallet({ provider: undefined, chain: CHAIN, client: {} as never, fetch, faucetUrl: '' });
    expect(wallet.state()).toEqual({ kind: 'unavailable' });
    expect(await wallet.connect()).toEqual({ kind: 'unavailable' });
  });

  it('connects and flags a foreign chain', async () => {
    const { wallet } = build();
    expect(wallet.state()).toEqual({ kind: 'disconnected' });
    expect(await wallet.connect()).toEqual({ kind: 'connected', address: ACCOUNT, onForkChain: false });
  });

  it('stays disconnected when the user rejects the connection', async () => {
    const { wallet } = build({ reject: true });
    expect(await wallet.connect()).toEqual({ kind: 'disconnected' });
  });

  it('switches directly when the wallet knows the chain', async () => {
    const { wallet, provider } = build({ known: true });
    await wallet.connect();
    expect(await wallet.switchToFork()).toMatchObject({ onForkChain: true });
    expect(methods(provider)).not.toContain('wallet_addEthereumChain');
  });

  it('adds the chain with the same-origin rpc when the wallet does not know it', async () => {
    const { wallet, provider } = build();
    await wallet.connect();
    expect(await wallet.switchToFork()).toMatchObject({ onForkChain: true });
    const add = provider.calls.find((c) => c.method === 'wallet_addEthereumChain');
    expect(add?.params).toEqual([expect.objectContaining({ chainId: '0x71ddf', rpcUrls: ['https://starr.test/rpc'] })]);
  });

  it('follows account and chain events', async () => {
    const { wallet, provider } = build({ known: true });
    await wallet.connect();
    const seen: string[] = [];
    wallet.watch((s) => seen.push(s.kind === 'connected' && s.onForkChain ? 'fork' : s.kind));
    provider.setChain(466399);
    provider.emit('chainChanged');
    await vi.waitFor(() => expect(seen).toContain('fork'));
  });

  it('refuses to send off the fork chain', async () => {
    const { wallet, client } = build();
    await wallet.connect();
    expect(await wallet.send({ to: ACCOUNT, data: '0x' })).toMatchObject({ kind: 'reverted' });
    expect(client.call).not.toHaveBeenCalled();
  });

  it('simulates, signs, and reports signing, pending and confirmed', async () => {
    const { wallet, provider, client } = build({ chainId: 466399 });
    await wallet.connect();
    const seen: TxState['kind'][] = [];
    const end = await wallet.send({ to: ACCOUNT, data: '0xabcdef01' }, (s) => seen.push(s.kind));
    expect(seen).toEqual(['signing', 'pending', 'confirmed']);
    expect(end).toEqual({ kind: 'confirmed', hash: TX_HASH });
    expect(client.call).toHaveBeenCalledWith({ account: ACCOUNT, to: ACCOUNT, data: '0xabcdef01' });
    expect(methods(provider)).toContain('eth_sendTransaction');
  });

  it('adds the gas margin to a fresh estimate', async () => {
    const { wallet, provider, client } = build({ chainId: 466399 });
    await wallet.connect();
    await wallet.send({ to: ACCOUNT, data: '0x01', gasMargin: 120_000n });
    expect(client.estimateGas).toHaveBeenCalledWith({ account: ACCOUNT, to: ACCOUNT, data: '0x01', blockTag: 'latest' });
    expect(JSON.stringify(provider.calls.find((c) => c.method === 'eth_sendTransaction')?.params)).toContain('0x4e200');
  });

  it('decodes a simulation revert and never asks the wallet to sign', async () => {
    const { wallet, provider, client } = build({ chainId: 466399 });
    client.call.mockRejectedValueOnce({ walk: (check: (e: unknown) => boolean) => (check({ data: FROZEN }) ? { data: FROZEN } : null) });
    await wallet.connect();
    expect(await wallet.send({ to: ACCOUNT, data: '0x01' })).toEqual({ kind: 'reverted', reason: 'Swaps are paused while the grade is frozen.' });
    expect(methods(provider)).not.toContain('eth_sendTransaction');
  });

  it('reports a reverted receipt', async () => {
    const plain = build({ chainId: 466399 });
    await plain.wallet.connect();
    plain.client.waitForTransactionReceipt.mockResolvedValueOnce({ status: 'reverted' } as never);
    expect(await plain.wallet.send({ to: ACCOUNT, data: '0x01' })).toEqual({ kind: 'reverted', reason: 'The transaction reverted on chain.' });
  });

  it('posts the connected address to the faucet and surfaces the cooldown', async () => {
    const { wallet, fetcher } = build({ chainId: 466399 });
    expect(await wallet.claimFaucet()).toMatchObject({ kind: 'failed' });
    await wallet.connect();
    expect(await wallet.claimFaucet()).toEqual({ kind: 'sent', hashes: [TX_HASH] });
    expect(fetcher).toHaveBeenCalledWith('https://starr.test/faucet', expect.objectContaining({ method: 'POST', body: JSON.stringify({ address: ACCOUNT }) }));
    fetcher.mockResolvedValueOnce(Response.json({ error: 'faucet already used, try again in 24 hours' }, { status: 429 }));
    expect(await wallet.claimFaucet()).toEqual({ kind: 'cooldown', message: 'faucet already used, try again in 24 hours' });
    fetcher.mockRejectedValueOnce(new TypeError('down'));
    expect(await wallet.claimFaucet()).toMatchObject({ kind: 'failed' });
  });
});
