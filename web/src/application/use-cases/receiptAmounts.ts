import type { WalletReceipt } from '../ports/wallet';
import type { Address } from '../../domain/types';

export function receivedIn(receipt: WalletReceipt, token: Address, owner: Address): bigint {
  if (receipt.status !== 'confirmed') return 0n;
  return receipt.transfers.reduce((amount, transfer) => {
    if (transfer.token.toLowerCase() !== token.toLowerCase()) return amount;
    return amount + (transfer.to.toLowerCase() === owner.toLowerCase() ? transfer.amount : 0n) - (transfer.from.toLowerCase() === owner.toLowerCase() ? transfer.amount : 0n);
  }, 0n);
}
