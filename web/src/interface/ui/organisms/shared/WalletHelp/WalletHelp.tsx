'use client';

import { ChartDialog } from '../../basket/ChartDialog/ChartDialog';
import { ws } from '../Workspace/Workspace';

export function WalletHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <ChartDialog open={open} onClose={onClose} title="Connect your account" closeLabel="Close wallet help" narrow note="Your wallet controls every approval and transaction.">
    <p>No browser wallet was detected. Open Starr in a browser with an Ethereum wallet, unlock it, then connect to the configured fork network.</p>
    <p>You can explore baskets, inspect their assets and preview quotes before connecting. Example portfolios and model comparisons are clearly labeled.</p>
    <button type="button" className={ws.button} onClick={onClose}>Continue exploring</button>
  </ChartDialog>;
}
