import { EarnContainer } from '@/interface/containers/EarnContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';
import { RoleNote } from '@/interface/ui/molecules/RoleNote';

type EarnPageProps = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function EarnPage({ searchParams }: EarnPageProps) {
  const { basket } = await searchParams;
  return (
    <>
      <h1>Liquidity</h1>
      <RoleNote title="For liquidity providers" art="/art/liquidity-observatory.webp">
        <p>While no curator holds a basket&apos;s seat, in-range LPs earn its swap fees. During an active seat term the curator takes the fee and LPs earn the rent the curator bid instead.</p>
        <p>Depositing or withdrawing moves principal only; it does not create income. Exits never freeze.</p>
        <ol>
          <li>Choose a pool</li>
          <li>Enter an amount</li>
          <li>Check and confirm</li>
        </ol>
      </RoleNote>
      <Glossary terms={['seat', 'rent', 'grade']} />
      <EarnContainer basket={typeof basket === 'string' ? basket : undefined} />
    </>
  );
}
