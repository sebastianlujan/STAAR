import { CreateBasketContainer } from '@/interface/containers/CreateBasketContainer';
import { CurateContainer } from '@/interface/containers/CurateContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';
import { LocalTabs } from '@/interface/ui/molecules/LocalTabs';
import { RoleNote } from '@/interface/ui/molecules/RoleNote';

type CuratePageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const TABS = [
  { key: 'create', label: 'Create basket', href: '/app/curate?view=create' },
  { key: 'auctions', label: 'Fee auctions', href: '/app/curate?view=auctions' },
] as const;

// ?basket= opens that basket's seat, as the basket page links it, so it implies the auctions view
export default async function CuratePage({ searchParams }: CuratePageProps) {
  const { basket, view } = await searchParams;
  const picked = typeof basket === 'string' ? basket : undefined;
  const active = view === 'create' || (view !== 'auctions' && picked === undefined) ? 'create' : 'auctions';
  return (
    <>
      <h1>Curate</h1>
      <RoleNote title="For curators" art={active === 'create' ? '/art/curator-observatory.webp' : undefined}>
        <p>Two separate jobs. Creating a basket defines its exposure; a fee auction bids on a basket&apos;s temporary fee income without changing its assets.</p>
        <p>Creation runs create → initialize the pool at reference value → poke to set the grade. It does not seed liquidity. A bid is not an active seat until the auction settles in your favour.</p>
      </RoleNote>
      <LocalTabs tabs={TABS} active={active} label="Curate views" />
      {active === 'create' ? (
        <CreateBasketContainer inline />
      ) : (
        <>
          <p>Each basket has one fee-rights seat per day. The seat holder earns the whole grade fee while LPs earn the rent the curator bid.</p>
          <Glossary terms={['seat', 'rent', 'grade', 'notch']} />
          <CurateContainer basket={picked} />
        </>
      )}
    </>
  );
}
