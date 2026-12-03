import { encodeFunctionData, parseAbi, zeroAddress } from 'viem';
import type { Address, Hex } from '../../../domain/types';
import type { TxRequest } from '../../../application/ports/wallet';

const vaultAbi = parseAbi([
  'function mint(uint256 shares, address receiver) returns (uint256[] amounts)',
  'function redeem(uint256 shares, address receiver) returns (uint256[] amounts)',
  'function claim(address token, address to) returns (uint256 amount)',
]);
const seatAbi = parseAbi([
  'function bid(address basket, uint256 amount)',
  'function settle(address basket)',
  'function drip(address basket)',
  'function claimFees(address currency, uint256 amount)',
  'function withdrawRefund()',
]);
const operatorAbi = parseAbi(['function setOperator(address operator, bool approved) returns (bool)']);
const oracleAbi = parseAbi(['function poke(address basket)']);
const factoryAbi = parseAbi(['function createBasket(string name, string symbol, address[] legs, uint256[] units, bytes32 salt, address predecessor) returns (address basket)']);

export type CreateInput = { factory: Address; name: string; symbol: string; legs: readonly Address[]; units: readonly bigint[]; salt: Hex };
export const encodeCreateBasket = ({ factory, name, symbol, legs, units, salt }: CreateInput): TxRequest => ({
  to: factory,
  data: encodeFunctionData({ abi: factoryAbi, functionName: 'createBasket', args: [name, symbol, legs, units, salt, zeroAddress] }),
});

export const encodeVaultMint = (vault: Address, shares: bigint, receiver: Address): TxRequest => ({
  to: vault,
  data: encodeFunctionData({ abi: vaultAbi, functionName: 'mint', args: [shares, receiver] }),
});
export const encodeVaultRedeem = (vault: Address, shares: bigint, receiver: Address): TxRequest => ({
  to: vault,
  data: encodeFunctionData({ abi: vaultAbi, functionName: 'redeem', args: [shares, receiver] }),
});
export const encodeVaultClaim = (vault: Address, token: Address, to: Address): TxRequest => ({
  to: vault,
  data: encodeFunctionData({ abi: vaultAbi, functionName: 'claim', args: [token, to] }),
});

export const encodeBid = (seat: Address, basket: Address, amount: bigint): TxRequest => ({ to: seat, data: encodeFunctionData({ abi: seatAbi, functionName: 'bid', args: [basket, amount] }) });
export const encodeSettle = (seat: Address, basket: Address): TxRequest => ({ to: seat, data: encodeFunctionData({ abi: seatAbi, functionName: 'settle', args: [basket] }) });
export const encodeDrip = (seat: Address, basket: Address): TxRequest => ({ to: seat, data: encodeFunctionData({ abi: seatAbi, functionName: 'drip', args: [basket] }) });
export const encodeClaimFees = (seat: Address, currency: Address, amount: bigint): TxRequest => ({
  to: seat,
  data: encodeFunctionData({ abi: seatAbi, functionName: 'claimFees', args: [currency, amount] }),
});
export const encodeWithdrawRefund = (seat: Address): TxRequest => ({ to: seat, data: encodeFunctionData({ abi: seatAbi, functionName: 'withdrawRefund' }) });
export const encodeSetOperator = (poolManager: Address, operator: Address): TxRequest => ({
  to: poolManager,
  data: encodeFunctionData({ abi: operatorAbi, functionName: 'setOperator', args: [operator, true] }),
});
export const encodePoke = (oracle: Address, basket: Address): TxRequest => ({ to: oracle, data: encodeFunctionData({ abi: oracleAbi, functionName: 'poke', args: [basket] }) });
