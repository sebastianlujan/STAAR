import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { forkOrigin, readConfig, tokenBalance } from './chain';

// a fresh key per run, shared with the workers through the environment; never written to disk
export default async function setup(): Promise<void> {
  process.env.STARR_E2E_KEY ??= generatePrivateKey();
  const { address } = privateKeyToAccount(process.env.STARR_E2E_KEY as `0x${string}`);
  const response = await fetch(`${forkOrigin()}/faucet`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) });
  const config = await readConfig();
  // 429 is fine for a key funded earlier (STARR_E2E_KEY set by hand), not for a fresh one
  if (!response.ok && (await tokenBalance(config.tokens.USDG, address)) === 0n) throw new Error(`faucet ${response.status}: ${await response.text()}`);
}
