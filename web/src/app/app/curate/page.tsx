import { CreateBasketContainer } from '@/interface/containers/curate/CreateBasketContainer';
import { CurateContainer } from '@/interface/containers/curate/CurateContainer';
import { LocalNav, PageHead, SectionTitle, TextLink, ws } from '@/interface/ui/organisms/shared/Workspace/Workspace';

type CuratePageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const TABS = [
  { key: 'create', label: 'Create basket', href: '/app/curate?view=create' },
  { key: 'auctions', label: 'Fee auctions', href: '/app/curate?view=auctions' },
] as const;

function CreateView() {
  return (
    <>
      <SectionTitle title="Create a basket" lede="Choose fixed underlying assets. Creation does not fund the market." aside={<CreateBasketContainer />} />
      <div className={ws.twoColumn}>
        <section>
          <ol className={ws.steps}>
            <li>
              <div>
                <strong>Define the exposure</strong>
                <p>Open New basket. Name it, search assets, and set the units each share will hold.</p>
              </div>
            </li>
            <li>
              <div>
                <strong>Review the composition</strong>
                <p>Check the selected assets, fixed units and value per share. Go Back if you want to edit.</p>
              </div>
            </li>
            <li>
              <div>
                <strong>Create and initialize</strong>
                <p>Create the basket, initialize its pool at reference value, then poke to set the grade. This does not seed liquidity.</p>
              </div>
            </li>
          </ol>
        </section>
        <aside className={ws.contextPanel}>
          <img className={ws.contextArt} style={{ marginTop: 0 }} src="/art/curator-observatory.webp" alt="" />
          <h3>What comes after creation?</h3>
          <p>A new basket still needs minted shares and initial liquidity before it can trade.</p>
          <h3>Fee auctions are a separate job</h3>
          <p>A fee-rights bidder rents a temporary right to swap fees. Winning a seat never changes the basket composition.</p>
          <TextLink href="/app/curate?view=auctions">Explore fee auctions</TextLink>
        </aside>
      </div>
    </>
  );
}

function AuctionsView({ basket }: { basket?: string }) {
  return (
    <>
      <SectionTitle title="Fee auctions" lede="Bid for a day's swap fees. Pay rent to liquidity providers; basket assets stay unchanged." />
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
      {active === 'create' ? <CreateView /> : <AuctionsView basket={picked} />}
    </>
  );
}
