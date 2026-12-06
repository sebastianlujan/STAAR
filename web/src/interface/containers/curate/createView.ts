import { BASKET_DECIMALS, formatAmount, parseAmount } from '../../../domain/amount';
import { draftIssues, navPreview, type BasketDraft, type DraftIssue, type ListedAsset } from '../../../domain/create';
import type { Address } from '../../../domain/types';
import type { GateState } from '../../ui/atoms/ComingSoon';
import { assetStats } from '../shared/basketModel';

export type PickedLeg = { token: Address; units: string };
export type CreateInput = { assets: readonly ListedAsset[]; query: string; picked: readonly PickedLeg[]; name: string; symbol: string; gate: GateState; simulated: boolean };
export type AssetOption = { address: Address; symbol: string; name: string; price: string };
export type CreateView = {
  options: AssetOption[];
  legs: (AssetOption & { units: string })[];
  draft: BasketDraft;
  nav: string;
  valid: boolean;
  cta: { label: string; reason: string | null; disabled: boolean };
};

const ISSUES: Record<DraftIssue, string> = {
  'no-legs': 'Add at least one leg',
  'zero-units': 'Every leg needs units above zero',
  'duplicate-leg': 'Each leg can appear once',
  'unlisted-leg': 'Every leg must be listed in the oracle',
  'no-name': 'Name the basket',
  'no-symbol': 'Give the basket a symbol',
  'too-long': 'Name and symbol must each fit in 32 bytes',
};
const GATES: Record<Exclude<GateState, 'live'>, string> = {
  connect: 'Connect a wallet on the fork to create',
  switch: 'Switch to the fork to create',
  comingSoon: 'Creating is not available on this network',
  demo: 'Creating needs a wallet on the fork',
};

const usd = (wad: bigint | null) => (wad === null ? 'Price unavailable' : `$${formatAmount(wad, BASKET_DECIMALS, 2)}`);

export function createViewOf({ assets, query, picked, name, symbol, gate, simulated }: CreateInput): CreateView {
  const optionOf = (asset: ListedAsset): AssetOption => ({ address: asset.token.address, symbol: asset.token.symbol, name: assetStats(asset.token.symbol)?.name ?? 'Listed asset', price: usd(asset.priceWad) });
  const taken = new Set(picked.map((leg) => leg.token.toLowerCase()));
  const needle = query.trim().toLowerCase();
  const draft: BasketDraft = { name, symbol, legs: picked.map((leg) => ({ token: leg.token, units: parseAmount(leg.units, BASKET_DECIMALS) ?? 0n })) };
  const issues = draftIssues(draft, assets);
  const nav = navPreview(draft.legs, assets);
  const [issue] = issues;
  return {
    options: assets.map(optionOf).filter((o) => !taken.has(o.address.toLowerCase()) && `${o.symbol} ${o.name}`.toLowerCase().includes(needle)),
    legs: picked.flatMap((leg) => assets.filter((a) => a.token.address.toLowerCase() === leg.token.toLowerCase()).map((a) => ({ ...optionOf(a), units: leg.units }))),
    draft,
    nav: nav === null ? 'Unavailable' : usd(nav),
    valid: issue === undefined,
    cta:
      gate !== 'live' ? { label: 'Create basket', reason: GATES[gate], disabled: true }
      : issue !== undefined ? { label: 'Create basket', reason: ISSUES[issue], disabled: true }
      : { label: simulated ? 'Save example draft' : 'Create basket', reason: null, disabled: false },
  };
}
