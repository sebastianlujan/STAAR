import { describe, expect, it, vi } from 'vitest';
import { walletControlsOf } from './walletView';

const actions = { connect: vi.fn(), switchChain: vi.fn(), faucet: vi.fn() };
const ADDRESS = '0x00000000000000000000000000000000000000a1';

describe('walletControlsOf', () => {
  it('offers connect, then switch network, then the faucet', () => {
    expect(walletControlsOf({ kind: 'disconnected' }, null, null, actions).action?.label).toBe('Connect account');
    const wrong = walletControlsOf({ kind: 'connected', address: ADDRESS, onForkChain: false }, null, null, actions);
    expect([wrong.action?.label, wrong.note]).toEqual(['Switch network', { text: 'Wrong network', icon: 'warning' }]);
    const ready = walletControlsOf({ kind: 'connected', address: ADDRESS, onForkChain: true }, null, null, actions);
    expect([ready.action, ready.faucet === null, ready.note]).toEqual([null, false, { text: '0x0000...00a1', icon: 'shield' }]);
  });

  it('hides the faucet during the cooldown and shows its message', () => {
    const view = walletControlsOf({ kind: 'connected', address: ADDRESS, onForkChain: true }, null, { kind: 'cooldown', message: 'try again in 24 hours' }, actions);
    expect([view.faucet, view.note]).toEqual([null, { text: 'try again in 24 hours', icon: 'clock' }]);
  });

  it('keeps the connect entry available to explain missing wallet support', () => {
    expect(walletControlsOf({ kind: 'unavailable' }, null, null, actions)).toEqual({ action: { label: 'Connect account', busy: false, onClick: actions.connect }, faucet: null, note: null });
  });
});
