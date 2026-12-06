import { ProtocolContainer } from '@/interface/containers/ProtocolContainer';
import { Glossary } from '@/interface/ui/molecules/Glossary';

export default function ProtocolPage() {
  return (
    <>
      <h1>Protocol</h1>
      <p>The live state behind every grade: oracle health, the fee ladder and the contracts it runs on. Anyone can check it, and anyone can call the keeper functions.</p>
      <Glossary terms={['grade', 'notch', 'basket value', 'in kind']} />
      <ProtocolContainer />
    </>
  );
}
