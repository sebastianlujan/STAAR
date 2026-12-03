import { CreateBasketContainer } from '@/interface/containers/CreateBasketContainer';
import { CurateContainer } from '@/interface/containers/CurateContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';

type CuratePageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

// ?basket= opens that basket's seat, as the basket page links it
export default async function CuratePage({ searchParams }: CuratePageProps) {
  const { basket } = await searchParams;
  return (
    <>
      <h1>Curate</h1>
      <p>Each basket has one fee-rights seat per day. The seat holder earns the whole grade fee while LPs earn the rent the curator bid.</p>
      <Glossary terms={['seat', 'rent', 'grade', 'notch']} />
      <CreateBasketContainer />
      <CurateContainer basket={typeof basket === 'string' ? basket : undefined} />
    </>
  );
}
