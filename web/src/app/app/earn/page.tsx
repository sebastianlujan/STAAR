import { EarnContainer } from '@/interface/containers/EarnContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';

export default function EarnPage() {
  return (
    <>
      <h1>Earn</h1>
      <p>LPs make the market. Add liquidity to a basket pool and earn its swap fees, or its seat rent while a curator holds the seat. Exits never freeze.</p>
      <Glossary terms={['NAV', 'seat', 'rent', 'grade']} />
      <EarnContainer />
    </>
  );
}
