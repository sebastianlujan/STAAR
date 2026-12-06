import { createWalletClient, custom, numberToHex, type Hex as ViemHex } from 'viem';
import type { Watch } from '../../application/ports/capability';
import type { FaucetResult, TxState, WalletPort, WalletState } from '../../application/ports/wallet';
import type { Address, Hex } from '../../domain/types';
import type { ForkClient } from './client';
import { reasonOfError } from './revert';
import { tokenTransfers } from './receipt';

export type Eip1193 = {
  request(args: { method: string; params?: unknown }): Promise<unknown>;
  on?(event: string, handler: (...args: never[]) => void): void;
  removeListener?(event: string, handler: (...args: never[]) => void): void;
};
export type ForkChain = { chainId: number; chainName: string; rpcUrl: string };
export type WalletDeps = {
  provider: Eip1193 | undefined;
  chain: ForkChain;
  client: Pick<ForkClient, 'call' | 'estimateGas' | 'waitForTransactionReceipt'> & Partial<Pick<ForkClient, 'getTransactionReceipt'>>;
  fetch: typeof fetch;
  faucetUrl: string;
};

const UNKNOWN_CHAIN = 4902;
const codeOf = (error: unknown): unknown => (typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined);
const isAddressList = (value: unknown): value is Address[] => Array.isArray(value) && value.every((v) => typeof v === 'string');

export function createForkWallet({ provider, chain, client, fetch, faucetUrl }: WalletDeps): WalletPort & { dispose: () => void } {
  const listeners = new Set<(state: WalletState) => void>();
  let current: WalletState = provider === undefined ? { kind: 'unavailable' } : { kind: 'disconnected' };
  const chainHex = numberToHex(chain.chainId);

  const publish = (state: WalletState): WalletState => {
    current = state;
    listeners.forEach((listener) => listener(state));
    return state;
  };

  async function refresh(method: 'eth_accounts' | 'eth_requestAccounts'): Promise<WalletState> {
    if (provider === undefined) return current;
    try {
      const accounts = await provider.request({ method });
      const [address] = isAddressList(accounts) ? accounts : [];
      if (address === undefined) return publish({ kind: 'disconnected' });
      const id = await provider.request({ method: 'eth_chainId' });
      return publish({ kind: 'connected', address, onForkChain: typeof id === 'string' && Number(id) === chain.chainId });
    } catch {
      return current;
    }
  }

  const onChange = () => void refresh('eth_accounts');
  provider?.on?.('accountsChanged', onChange);
  provider?.on?.('chainChanged', onChange);
  void refresh('eth_accounts');

  async function switchToFork(): Promise<WalletState> {
    if (provider === undefined) return current;
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chainHex }] });
    } catch (error) {
      if (codeOf(error) !== UNKNOWN_CHAIN) return current;
      const params = [{ chainId: chainHex, chainName: chain.chainName, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [chain.rpcUrl] }];
      try {
        await provider.request({ method: 'wallet_addEthereumChain', params });
      } catch {
        return current;
      }
    }
    return refresh('eth_accounts');
  }

  const reverted = (reason: string): TxState => ({ kind: 'reverted', reason });

  return {
    state: () => current,
    watch(onState) {
      listeners.add(onState);
      return () => listeners.delete(onState);
    },
    connect: () => refresh('eth_requestAccounts'),
    switchToFork,
    async receipt(hash) {
      if (!client.getTransactionReceipt) return null;
      try {
        const receipt = await client.getTransactionReceipt({ hash });
        return { status: receipt.status === 'success' ? 'confirmed' : 'reverted', transfers: tokenTransfers(receipt.logs) };
      } catch { return null; }
    },
    async send(tx, onState = () => undefined) {
      const report = (state: TxState): TxState => {
        onState(state);
        return state;
      };
      if (provider === undefined || current.kind !== 'connected' || !current.onForkChain) return report(reverted('Connect a wallet on the fork network first.'));
      const account = current.address;
      report({ kind: 'signing' });
      try {
        await client.call({ account, to: tx.to, data: tx.data });
        const gas = tx.gasMargin === undefined ? undefined : (await client.estimateGas({ account, to: tx.to, data: tx.data, blockTag: 'latest' })) + tx.gasMargin;
        const hash: Hex = await createWalletClient({ account, transport: custom(provider) }).sendTransaction({ to: tx.to, data: tx.data, value: 0n, gas, chain: null });
        report({ kind: 'pending', hash });
        const receipt = await client.waitForTransactionReceipt({ hash: hash as ViemHex });
        return report(receipt.status === 'success' ? { kind: 'confirmed', hash } : reverted('The transaction reverted on chain.'));
      } catch (error) {
        return report(reverted(reasonOfError(error)));
      }
    },
    async claimFaucet(): Promise<FaucetResult> {
      if (current.kind !== 'connected') return { kind: 'failed', message: 'Connect a wallet first.' };
      try {
        const response = await fetch(faucetUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: current.address }) });
        const body = (await response.json().catch(() => ({}))) as { hashes?: Hex[]; error?: string };
        if (response.ok) return { kind: 'sent', hashes: body.hashes ?? [] };
        const message = body.error ?? 'The faucet failed.';
        return response.status === 429 ? { kind: 'cooldown', message } : { kind: 'failed', message };
      } catch {
        return { kind: 'failed', message: 'The faucet is unreachable.' };
      }
    },
    dispose() {
      provider?.removeListener?.('accountsChanged', onChange);
      provider?.removeListener?.('chainChanged', onChange);
    },
  };
}
