import type { StoryId } from '../../../../domain/story';

export const STORY_COPY: Record<StoryId, { title: string; body: string }> = {
  pain: { title: 'A fixed fee ignores risk', body: 'A basket can be calm one week and wild the next. A fee that never changes charges both the same, so liquidity providers carry the difference.' },
  observe: { title: 'STARR watches how much it moves', body: 'The oracle records daily returns on-chain and turns them into one volatility reading for the basket.' },
  grade: { title: 'The reading becomes a letter', body: 'Volatility maps to a grade from A to D. Calmer baskets grade higher.' },
  fee: { title: 'The letter sets the grade fee', body: 'Every swap pays one grade fee, set by the grade. Unseated, it goes to the liquidity providers.' },
  storm: { title: 'A storm downgrades at once. Calm takes time.', body: 'A worse grade applies immediately. A better one waits out a delay, so a short lull cannot buy a cheaper fee.' },
  freeze: { title: 'If the data goes stale, swaps pause', body: 'When a price feed or the daily records fall behind, the grade freezes and swaps pause. Liquidity providers can still exit, and anyone can refresh the grade once the data is back.' },
};
