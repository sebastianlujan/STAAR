import { EarnContainer } from '@/interface/containers/earn/EarnContainer';
import { PageHead, SectionTitle, TextLink, ws } from '@/interface/ui/organisms/shared/Workspace/Workspace';

type EarnPageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function EarnPage({ searchParams }: EarnPageProps) {
  const { basket } = await searchParams;
  return (
    <>
      <PageHead role="For liquidity providers" title="Liquidity" lede="Supply a market and earn swap fees, or rent during an active fee-rights term." />
      <div className={ws.journeyAccount}>
        <p>Connect a wallet to deposit or withdraw USDG liquidity.</p>
        <TextLink href="/app/portfolio">Open portfolio</TextLink>
      </div>
      <ol className={ws.journeyGuide}>
        <li>
          <strong>Choose a pool</strong>
          <p>Select Add liquidity on a basket below.</p>
        </li>
        <li>
          <strong>Enter an amount</strong>
          <p>Use your available USDG.</p>
        </li>
        <li>
          <strong>Check and confirm</strong>
          <p>Review balances, then confirm in your wallet.</p>
        </li>
      </ol>
      <div className={ws.twoColumn}>
        <section>
          <SectionTitle title="Basket pools" aside="USDG pairs" />
          <EarnContainer basket={typeof basket === 'string' ? basket : undefined} />
        </section>
        <aside className={ws.contextPanel}>
          <h3>Two ways LPs receive income</h3>
          <p>When no fee-rights seat is active, swap fees go to liquidity providers.</p>
          <div className={ws.flowLine}>
            <span>No seat</span>
            <strong>Swap fees → LPs</strong>
          </div>
          <div className={ws.flowLine}>
            <span>Active seat</span>
            <strong>Rent → LPs</strong>
          </div>
          <p style={{ marginTop: 20 }}>During a seat term, its holder receives the swap fees and pays rent to liquidity in range. Rent is not an additional guaranteed yield.</p>
          <img className={ws.contextArt} src="/art/liquidity-observatory.webp" alt="" />
          <h3>Know your position</h3>
          <p>Providing liquidity introduces price and range risk. A paused market still allows liquidity withdrawals.</p>
          <TextLink href="/app/curate?view=auctions">Explore fee auctions</TextLink>
        </aside>
      </div>
    </>
  );
}
