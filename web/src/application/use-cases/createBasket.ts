import type { TxResult } from '../ports/capability';
import type { FactoryPort } from '../ports/factory';
import type { TxProgress } from '../ports/wallet';
import { draftIssues, type BasketDraft } from '../../domain/create';

// re-reads the registry so a stale form never sends a leg the factory would reject
export async function createBasket(factory: FactoryPort, draft: BasketDraft, onState?: TxProgress): Promise<TxResult> {
  const issues = draftIssues(draft, await factory.listAssets());
  if (issues.length > 0) return { kind: 'rejected', error: { kind: 'invalid', detail: issues.join(', ') } };
  const { legs, name, symbol } = draft;
  return factory.createBasket(legs.map((leg) => leg.token), legs.map((leg) => leg.units), name.trim(), symbol.trim(), onState);
}
