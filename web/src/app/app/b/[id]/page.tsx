import { notFound } from 'next/navigation';
import { BasketBySymbolContainer } from '@/interface/containers/basket/BasketBySymbolContainer';
import { BasketContainer } from '@/interface/containers/basket/BasketContainer';
import { basketInfoOf } from '@/domain/basketInfo';
import { sideOf } from '@/interface/containers/shared/ticketView';
import type { Address } from '@/domain/types';

const isAddress = (value: string): value is Address => /^0x[0-9a-fA-F]{40}$/.test(value);

type BasketPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function BasketPage({ params, searchParams }: BasketPageProps) {
  const [{ id }, { side }] = await Promise.all([params, searchParams]);
  const picked = side === undefined ? undefined : sideOf(side);
  if (isAddress(id)) return <BasketContainer address={id} side={picked} />;
  if (basketInfoOf(id) === null) notFound();
  return <BasketBySymbolContainer symbol={id} side={picked} />;
}
