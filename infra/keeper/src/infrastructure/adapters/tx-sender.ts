import { encodeFunctionData, type Abi, type Address, type PublicClient, type WalletClient } from 'viem';
import type { Logger } from '../../application/ports/runtime.ts';

export type Call = {
  readonly address: Address;
  readonly abi: Abi;
  readonly functionName: string;
  readonly args: readonly unknown[];
};

export type TxSender = (call: Call) => Promise<void>;

const encode = (call: Call) =>
  encodeFunctionData({ abi: call.abi, functionName: call.functionName, args: call.args } as Parameters<
    typeof encodeFunctionData
  >[0]);

// Simulates first so a revert surfaces with its decoded reason instead of a burned transaction
export const viemTxSender =
  (publicClient: PublicClient, walletClient: WalletClient, logger: Logger): TxSender =>
  async (call) => {
    const account = walletClient.account;
    if (account === undefined) throw new Error('wallet client has no account');
    const data = encode(call);
    await publicClient.call({ account, to: call.address, data });
    const hash = await walletClient.sendTransaction({ account, chain: walletClient.chain, to: call.address, data });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error(`${call.functionName} reverted in ${hash}`);
    logger.info('sent', { functionName: call.functionName, to: call.address, hash, gasUsed: receipt.gasUsed });
  };

export const dryRunTxSender =
  (logger: Logger): TxSender =>
  async (call) => {
    encode(call);
    logger.info('dry run, not sent', { functionName: call.functionName, to: call.address, args: call.args.length });
  };
