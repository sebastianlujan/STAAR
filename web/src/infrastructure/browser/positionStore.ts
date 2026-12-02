import type { PositionStore } from '../../application/ports/positionStore';

const VERSION = 'v1';
const keyOf = (chainId: number, owner: string) => `starr:positions:${VERSION}:${chainId}:${owner.toLowerCase()}`;

// ids are stored as decimal strings because JSON has no bigint
export function createPositionStore(storage: Pick<Storage, 'getItem' | 'setItem'>): PositionStore {
  const read: PositionStore['read'] = (chainId, owner) => {
    try {
      const raw: unknown = JSON.parse(storage.getItem(keyOf(chainId, owner)) ?? '[]');
      return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id)).map(BigInt) : [];
    } catch {
      return [];
    }
  };
  return {
    read,
    add(chainId, owner, tokenId) {
      const known = read(chainId, owner);
      if (known.includes(tokenId)) return;
      try {
        storage.setItem(keyOf(chainId, owner), JSON.stringify([...known, tokenId].map(String)));
      } catch {
        // a full or blocked storage only loses the shortcut, manual id entry still works
      }
    },
  };
}

export function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const items = new Map<string, string>();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
}
