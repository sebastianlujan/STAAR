import frontier from '../../../infrastructure/model/frontier-data.json';
import { FrontierSection } from '../../ui/organisms/landing/LandingSections/LandingSections';

const pick = ({ weights, expectedReturn, volatility }: { weights: number[]; expectedReturn: number; volatility: number }) => ({ weights, expectedReturn, volatility });

export function FrontierContainer() {
  return (
    <FrontierSection
      data={{
        symbols: frontier.symbols,
        frontier: frontier.frontier.map(pick),
        peers: frontier.peers.map((p) => ({ ...pick(p), symbol: p.symbol })),
      }}
    />
  );
}
