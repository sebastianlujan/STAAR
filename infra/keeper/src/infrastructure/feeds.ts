import type { Address } from 'viem';

export type FeedEntry = {
  readonly provider: 'robinhood' | 'ondo';
  readonly chain: 'robinhood' | 'ethereum';
  readonly symbol: string;
  readonly address: Address;
};

const robinhoodFeed = (symbol: string, address: Address): FeedEntry =>
  Object.freeze({ provider: 'robinhood', chain: 'robinhood', symbol, address });

// Ondo API feeds report total return: price times the sValue multiplier
const ondoFeed = (symbol: string, address: Address): FeedEntry =>
  Object.freeze({ provider: 'ondo', chain: 'ethereum', symbol, address });

/** Chainlink reference data: 8 decimals, 86400 s heartbeat, us_equities_24/5 market hours. */
export const FEED_CATALOG = Object.freeze({
  'robinhood:SPY': robinhoodFeed('SPY', '0x319724394D3A0e3669269846abE664Cd621f9f6A'),
  'robinhood:QQQ': robinhoodFeed('QQQ', '0x80901d846d5D7B030F26B480776EE3b29374C2ae'),
  'robinhood:NVDA': robinhoodFeed('NVDA', '0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15'),
  'robinhood:TSLA': robinhoodFeed('TSLA', '0x4A1166a659A55625345e9515b32adECea5547C38'),
  'robinhood:AAPL': robinhoodFeed('AAPL', '0x6B22A786bAa607d76728168703a39Ea9C99f2cD0'),
  'robinhood:MSFT': robinhoodFeed('MSFT', '0x45C3C877C15E6BA2EBB19eA114Ea508d14C1Af2E'),
  'robinhood:AMZN': robinhoodFeed('AMZN', '0xD5a1508ceD74c084eBf3cBe853e2C968fB2a651C'),
  'robinhood:META': robinhoodFeed('META', '0x7C38C00C30BEe9378381E7B6135d7283356D71b1'),
  'robinhood:GOOGL': robinhoodFeed('GOOGL', '0xF6f373a037c30F0e5010d854385cA89185AE638b'),
  'ondo:SPYon': ondoFeed('SPYon', '0x6EcC1b902dB35eAFE95332443802774Fd1D72576'),
  'ondo:QQQon': ondoFeed('QQQon', '0xE5DF423251c67D85B2D70787Af76069d96BC4D4C'),
  'ondo:TSLAon': ondoFeed('TSLAon', '0x737401E0D1299D8A85b653Fd52823501f4FE0be0'),
  'ondo:MSTRon': ondoFeed('MSTRon', '0x67ffC76c61BdF55655ACca9A8BE7af6365d433ef'),
} satisfies Record<string, FeedEntry>);

export type FeedKey = keyof typeof FEED_CATALOG;

export const FEED_KEYS = Object.keys(FEED_CATALOG) as [FeedKey, ...FeedKey[]];
