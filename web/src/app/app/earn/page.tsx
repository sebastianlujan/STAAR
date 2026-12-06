import { EarnContainer } from '@/interface/containers/EarnContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';

type EarnPageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function EarnPage({ searchParams }: EarnPageProps) {
  const { basket } = await searchParams;
  return (
    <>
      <h1>Earn</h1>
      <p>LPs make the market. Add liquidity to a basket pool and earn its swap fees, or its seat rent while a curator holds the seat. Exits never freeze.</p>
      <Glossary terms={['basket value', 'seat', 'rent', 'grade']} />
      <EarnContainer basket={typeof basket === 'string' ? basket : undefined} />
    </>
  );
}
