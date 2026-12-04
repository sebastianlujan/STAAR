const WING = 'M1.32 -0.035 L0.309016994375 -0.259513988290 L0.309016994375 -0.986056516295 L-0.118033988750 -0.398271264003 L-0.809016994375 -0.622785252292 L-0.381966011250 -0.035 Z';

export function StarrSymbol({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <g transform="translate(229 273) rotate(-18) scale(180)">
        <path d={WING} fill="#A9D9E5" />
        <path d={WING} fill="#C66B3E" transform="scale(1 -1)" />
      </g>
    </svg>
  );
}
