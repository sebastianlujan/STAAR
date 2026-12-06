'use client';

import { watchMarkets } from '../../../application/use-cases/watchMarkets';
import { useWatched } from '../shared/useWatched';

export const useMarkets = () => useWatched((ports) => watchMarkets(ports), 'markets');
