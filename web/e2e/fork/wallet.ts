import { test as base, expect } from '@playwright/test';
import { createWalletClient, hexToBigInt, http, numberToHex, type Address, type Hex, type TypedDataDefinition } from 'viem';
import { forkOrigin, readConfig, testAccount, type ForkConfig } from './chain';

type RpcError = { code: number; message: string };
type Reply = { result: unknown } | { error: RpcError };
type TxParams = { to: Address; data?: Hex; value?: Hex; gas?: Hex };

declare global {
  interface Window {
    starrWallet: (method: string, params: unknown) => Promise<Reply>;
  }
}

// an EIP-1193 provider whose every request runs in the Node test process
function injectProvider(): void {
  const request = async ({ method, params }: { method: string; params?: unknown }) => {
    const reply = await window.starrWallet(method, params ?? []);
    if ('error' in reply) throw Object.assign(new Error(reply.error.message), reply.error);
    return reply.result;
  };
  Object.defineProperty(window, 'ethereum', { value: { request, on: () => undefined, removeListener: () => undefined } });
}

export type Fork = { config: ForkConfig; address: Address; sent: Hex[] };

export const test = base.extend<{ fork: Fork }>({
  fork: [
    async ({ page, baseURL }, use) => {
      const config = await readConfig();
      const account = testAccount();
      const chainHex = numberToHex(config.chainId);
      // signs locally and broadcasts eth_sendRawTransaction: the fork's /rpc denies eth_sendTransaction
      const signer = createWalletClient({ account, transport: http(`${forkOrigin()}/rpc`) });
      const sent: Hex[] = [];
      const forward = async (method: string, params: unknown): Promise<Reply> => {
        const response = await fetch(`${baseURL}/rpc`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
        const body = (await response.json()) as { result?: unknown; error?: RpcError };
        return body.error ? { error: body.error } : { result: body.result };
      };
      await page.exposeFunction('starrWallet', async (method: string, params: unknown[]): Promise<Reply> => {
        try {
          switch (method) {
            case 'eth_requestAccounts':
            case 'eth_accounts':
              return { result: [account.address] };
            case 'eth_chainId':
              return { result: chainHex };
            case 'wallet_switchEthereumChain':
            case 'wallet_addEthereumChain':
              return { result: null };
            case 'eth_sendTransaction': {
              const { to, data, value, gas } = params[0] as TxParams;
              const hash = await signer.sendTransaction({ chain: null, to, data, value: value ? hexToBigInt(value) : 0n, gas: gas ? hexToBigInt(gas) : undefined });
              sent.push(hash);
              return { result: hash };
            }
            case 'eth_signTypedData_v4':
              return { result: await account.signTypedData(JSON.parse(params[1] as string) as TypedDataDefinition) };
            default:
              return forward(method, params);
          }
        } catch (error) {
          return { error: { code: -32603, message: error instanceof Error ? error.message : String(error) } };
        }
      });
      await page.addInitScript(injectProvider);
      await use({ config, address: account.address, sent });
    },
    { auto: true },
  ],
});

export { expect };
