import { CreateBasketContainer } from '@/interface/containers/CreateBasketContainer';
import { CurateContainer } from '@/interface/containers/CurateContainer';

export default function CuratePage() {
  return (
    <>
      <h1>Curate</h1>
      <p>Each basket has one fee-rights seat per day. The seat holder earns the whole grade fee while LPs earn the rent the curator bid.</p>
      <CreateBasketContainer />
      <CurateContainer />
    </>
  );
}
