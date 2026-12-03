import { ProtocolContainer } from '@/interface/containers/protocol/ProtocolContainer';

export default function ProtocolPage() {
  return (
    <>
      <h1>Protocol</h1>
      <p>The live state behind every grade: oracle health, the fee ladder and the contracts it runs on. Anyone can check it, and anyone can call the keeper functions.</p>
      <ProtocolContainer />
    </>
  );
}
