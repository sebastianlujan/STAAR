import { CreateWorkspaceContainer } from '@/interface/containers/curate/CreateWorkspaceContainer';
import { CurateContainer } from '@/interface/containers/curate/CurateContainer';
import { Help } from '@/interface/ui/atoms/Help/Help';
import { LocalNav, PageHead, SectionTitle, TextLink, ws } from '@/interface/ui/organisms/shared/Workspace/Workspace';

type CuratePageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const TABS = [
  { key: 'create', label: 'Create basket', href: '/app/curate?view=create' },
  { key: 'auctions', label: 'Fee auctions', href: '/app/curate?view=auctions' },
] as const;

function AuctionsView({ basket }: { basket?: string }) {
  return (
    <>
      <div className={`${ws.sectionTitle} ${ws.taskHead}`}><div><h2>Fee auctions <Help topic="seat" /></h2><p>Bid for a day's swap fees. Pay rent to liquidity providers; basket assets stay unchanged.</p></div></div>
      <div className={ws.twoColumn}>
        <section>
          <SectionTitle title="Available seats" aside="Live auctions" />
          <CurateContainer basket={basket} />
        </section>
        <aside className={ws.contextPanel}>
          <h3>A right to fees</h3>
          <p>The winner receives the basket pool&apos;s swap fees for a fixed term. The basket&apos;s assets and weights do not change.</p>
          <div className={ws.flowLine}>
            <span>Seat holder pays</span>
            <strong>Rent to LPs</strong>
          </div>
          <div className={ws.flowLine}>
            <span>Seat holder receives</span>
            <strong>Swap fees</strong>
          </div>
          <p style={{ marginTop: 20 }}>Returns depend on actual trading. A trading freeze can reduce fee income while the term continues.</p>
          <h3>How bidding works</h3>
          <p>A bid is not an active seat until the auction settles in your favour. The live minimum depends on the pool&apos;s rent floor.</p>
        </aside>
      </div>
    </>
  );
}

// ?basket= opens that basket's seat, as the basket page links it, so it implies the auctions view
export default async function CuratePage({ searchParams }: CuratePageProps) {
  const { basket, view } = await searchParams;
  const picked = typeof basket === 'string' ? basket : undefined;
  const active = view === 'create' || (view !== 'auctions' && picked === undefined) ? 'create' : 'auctions';
  return (
    <>
      <PageHead role="For curators" title="Curate" lede="Define basket exposure or bid for fee income. These are separate jobs." />
      <LocalNav tabs={TABS} active={active} label="Curate views" />
      {active === 'create' ? <CreateWorkspaceContainer /> : <AuctionsView basket={picked} />}
    </>
  );
}
