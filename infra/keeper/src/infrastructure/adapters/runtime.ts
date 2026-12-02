import type { PublicClient } from 'viem';
import type { Clock, LogFields, Logger } from '../../application/ports/runtime.ts';

// The contracts compare against block.timestamp, so the target chain's clock decides what is due
export const chainClock = (client: PublicClient): Clock => ({
  now: async () => (await client.getBlock({ blockTag: 'latest' })).timestamp,
});

export const systemClock: Clock = { now: async () => BigInt(Math.floor(Date.now() / 1000)) };

const line = (level: string, message: string, fields: LogFields = {}): string =>
  JSON.stringify({ level, message, ...fields }, (_, value) => (typeof value === 'bigint' ? value.toString() : value));

export const consoleLogger: Logger = {
  info: (message, fields) => console.log(line('info', message, fields)),
  warn: (message, fields) => console.warn(line('warn', message, fields)),
};
