const BPS = 10_000n;

export const SLIPPAGE_BPS = 50n;

export const minOutOf = (amountOut: bigint, slippageBps: bigint = SLIPPAGE_BPS): bigint => (amountOut * (BPS - slippageBps)) / BPS;

export function parseAmount(text: string, decimals: number): bigint | null {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text.trim());
  if (match === null) return null;
  const [, whole = '', fraction = ''] = match;
  return fraction.length > decimals ? null : BigInt(whole + fraction.padEnd(decimals, '0'));
}

export function formatAmount(amount: bigint, decimals: number, maxFraction = 4): string {
  const unit = 10n ** BigInt(decimals);
  const fraction = (amount % unit).toString().padStart(decimals, '0').slice(0, maxFraction).replace(/0+$/, '');
  return `${(amount / unit).toLocaleString('en-US')}${fraction ? `.${fraction}` : ''}`;
}
