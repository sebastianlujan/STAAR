import { notFound } from 'next/navigation';
import { BasketContainer } from '@/interface/containers/basket/BasketContainer';
import type { Address } from '@/domain/types';

const isAddress = (value: string): value is Address => /^0x[0-9a-fA-F]{40}$/.test(value);

export default async function BasketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isAddress(id)) notFound();
  return <BasketContainer address={id} />;
}
