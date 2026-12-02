import { readFile } from 'node:fs/promises';
import { getAddress, isAddress, isHex, type Address, type Hex } from 'viem';
import { z } from 'zod';
import { FEED_KEYS } from './feeds.ts';

const address = z
  .string()
  .refine((value) => isAddress(value, { strict: false }) && getAddress(value) === value, 'expected a checksummed address')
  .transform((value) => value as Address);

const privateKey = z
  .string()
  .refine((value) => isHex(value) && value.length === 66, 'expected a 32-byte 0x-prefixed hex key')
  .transform((value) => value as Hex);

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

export const envSchema = z.object({
  KEEPER_PRIVATE_KEY: privateKey.optional(),
  KEEPER_DEPLOYMENT: z.string().min(1).default('deployments/46630.json'),
  KEEPER_SEED_DAYS: positiveInt(150),
  KEEPER_BATCH_SIZE: positiveInt(100),
  KEEPER_MAX_DAYS: positiveInt(300),
  ROBINHOOD_RPC_URL: z.url().optional(),
  ETHEREUM_RPC_URL: z.url().optional(),
  ROBINHOOD_TESTNET_RPC_URL: z.url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export const deploymentSchema = z
  .object({
    chainId: z.literal(46630),
    hook: address,
    marketFeed: address,
    mirrors: z.array(z.object({ source: z.enum(FEED_KEYS), mirror: address })),
  })
  .strict();

export type Deployment = z.infer<typeof deploymentSchema>;

const fail = (what: string, error: z.ZodError): never => {
  throw new Error(`invalid ${what}:\n${z.prettifyError(error)}`);
};

export const parseEnv = (env: NodeJS.ProcessEnv): Env => {
  const result = envSchema.safeParse(env);
  return result.success ? result.data : fail('environment', result.error);
};

export const loadDeployment = async (path: string): Promise<Deployment> => {
  const result = deploymentSchema.safeParse(JSON.parse(await readFile(path, 'utf8')));
  return result.success ? result.data : fail(`deployment file ${path}`, result.error);
};
