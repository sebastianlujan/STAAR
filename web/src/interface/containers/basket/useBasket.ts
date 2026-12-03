'use client';

import { watchBasketNav } from '../../../application/use-cases/watchBasketNav';
import { watchBasketRisk } from '../../../application/use-cases/watchBasketRisk';
import type { Address } from '../../../domain/types';
import { useWatched } from '../shared/useWatched';

export const useNav = (basket: Address) => useWatched((ports) => watchBasketNav(ports, basket), `nav:${basket}`);
export const useRisk = (basket: Address) => useWatched((ports) => watchBasketRisk(ports, basket), `risk:${basket}`);
