import { healthOf, ladderOf, type Health, type Rung } from '../../domain/protocol';
import type { Address } from '../../domain/types';
import type { Watch } from '../ports/capability';
import type { Ports } from '../ports/ports';
import { poll } from './poll';

export const PROTOCOL_REFRESH_MS = 5_000;

export type ProtocolRow = { address: Address; symbol: string; health: Health; ladder: readonly Rung[] };

type Reads = Pick<Ports, 'marketData' | 'risk'>;

export async function listProtocol({ marketData, risk }: Reads): Promise<readonly ProtocolRow[]> {
  const baskets = await marketData.listBaskets();
  const rows = await Promise.all(
    baskets.map(async ({ address, symbol }): Promise<ProtocolRow | null> => {
      try {
        const { now, lastDay, marketSamples, legs, fees, onchain } = await risk.readRisk(address);
        return { address, symbol, health: healthOf({ now, lastDay, marketSamples, legs }, onchain.frozen), ladder: ladderOf(fees, onchain.notch) };
      } catch {
        return null;
      }
    }),
  );
  return rows.filter((row): row is ProtocolRow => row !== null);
}

export const watchProtocol = (ports: Reads, intervalMs = PROTOCOL_REFRESH_MS): Watch<readonly ProtocolRow[]> => poll(() => listProtocol(ports), intervalMs);
