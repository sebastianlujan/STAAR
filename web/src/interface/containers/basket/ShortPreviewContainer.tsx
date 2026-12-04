'use client';

import { useState } from 'react';
import { parseAmount } from '../../../domain/amount';
import type { Address } from '../../../domain/types';
import { useServices } from '../../ServicesProvider';
import { ShortPreview } from '../../ui/organisms/basket/ShortPreview/ShortPreview';
import { shortCtaOf, shortRowsOf } from './shortView';
import { useShortQuote } from './useShortQuote';

export type ShortPreviewContainerProps = { address: Address; symbol: string };

export function ShortPreviewContainer({ address, symbol }: ShortPreviewContainerProps) {
  const services = useServices();
  const [collateral, setCollateral] = useState('1000');
  const [size, setSize] = useState('0.3');
  const collateralIn = parseAmount(collateral, 6);
  const sizeIn = parseAmount(size, 18);
  const state = useShortQuote(address, collateralIn, sizeIn);
  if (services.status !== 'ready') return null;
  const { shortMarket } = services.services.ports;
  const quote = state.status === 'ready' && state.result.status === 'ok' ? state.result.quote : null;
  const cta = shortCtaOf(shortMarket.capability('short'));

  return (
    <ShortPreview
      symbol={symbol}
      collateral={collateral}
      size={size}
      onCollateral={setCollateral}
      onSize={setSize}
      rows={quote && shortRowsOf(quote)}
      quoteNote={state.status === 'error' ? 'The terms could not be loaded.' : 'Enter collateral and a size'}
      cta={{ ...cta, disabled: cta.disabled || quote === null, onClick: () => collateralIn && sizeIn && void shortMarket.open(address, collateralIn, sizeIn) }}
    />
  );
}
