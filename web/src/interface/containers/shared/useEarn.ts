'use client';

import { useEffect, useState } from 'react';
import { watchEarn } from '../../../application/use-cases/listEarn';
import type { Seconds } from '../../../domain/types';
import { useWatched } from './useWatched';

export const useEarn = () => useWatched((ports) => watchEarn(ports), 'earn');

// the chain clock only moves per poll, so the counter advances locally between reads
export function useAdvancing(base: Seconds): Seconds {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, [base]);
  return base + elapsed;
}
