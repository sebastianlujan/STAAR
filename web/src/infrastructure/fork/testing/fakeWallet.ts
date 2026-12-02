import { numberToHex } from 'viem';
import type { Address, Hex } from '../../../domain/types';
import type { Eip1193 } from '../wallet';

export const ACCOUNT: Address = '0x00000000000000000000000000000000000000a1';
export const TX_HASH: Hex = `0x${'cd'.repeat(32)}`;

export type FakeWalletOptions = { chainId?: number; known?: boolean; accounts?: Address[]; reject?: boolean };
export type FakeWallet = Eip1193 & { calls: { method: string; params: unknown }[]; emit: (event: string) => void; setChain: (id: number) => void };

export function createFakeWallet({ chainId = 1, known = false, accounts = [ACCOUNT], reject = false }: FakeWalletOptions = {}): FakeWallet {
  let chain = chainId;
  let isKnown = known;
  let connected = false;
  const calls: FakeWallet['calls'] = [];
  const handlers = new Map<string, () => void>();
  const rejection = Object.assign(new Error('User rejected'), { code: 4001 });
  return {
    calls,
    emit: (event) => handlers.get(event)?.(),
    setChain: (id) => {
      chain = id;
    },
    on: (event, handler) => void handlers.set(event, handler as () => void),
    removeListener: (event) => void handlers.delete(event),
    async request({ method, params }) {
      calls.push({ method, params });
      switch (method) {
        case 'eth_accounts':
          return connected ? accounts : [];
        case 'eth_requestAccounts':
          if (reject) throw rejection;
          connected = true;
          return accounts;
        case 'eth_chainId':
          return numberToHex(chain);
        case 'wallet_switchEthereumChain':
          if (!isKnown) throw Object.assign(new Error('Unrecognized chain'), { code: 4902 });
          chain = Number((params as { chainId: string }[])[0]?.chainId);
          return null;
        case 'wallet_addEthereumChain':
          isKnown = true;
          chain = Number((params as { chainId: string }[])[0]?.chainId);
          return null;
        case 'eth_sendTransaction':
          if (reject) throw rejection;
          return TX_HASH;
        default:
          throw new Error(`unsupported ${method}`);
      }
    },
  };
}
