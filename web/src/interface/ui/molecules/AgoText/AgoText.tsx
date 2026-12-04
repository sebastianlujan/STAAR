import { agoText } from '../../../../domain/time';

export function AgoText({ seconds }: { seconds: number }) {
  return <span>Updated {agoText(seconds)}</span>;
}
