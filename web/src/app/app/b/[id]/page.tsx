import { notFound } from 'next/navigation';
import { BasketContainer } from '@/interface/containers/BasketContainer';
import { sideOf } from '@/interface/containers/ticketView';
import type { Address } from '@/domain/types';

const isAddress = (value: string): value is Address => /^0x[0-9a-fA-F]{40}$/.test(value);

type BasketPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function BasketPage({ params, searchParams }: BasketPageProps) {
  const [{ id }, { side }] = await Promise.all([params, searchParams]);
  if (!isAddress(id)) notFound();
  return <BasketContainer address={id} side={side === undefined ? undefined : sideOf(side)} />;
}
