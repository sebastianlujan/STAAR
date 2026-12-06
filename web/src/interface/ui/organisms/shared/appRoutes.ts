export type AppRoute = { key: 'markets' | 'portfolio' | 'earn' | 'curate' | 'protocol'; label: string; href: string };

export const APP_ROUTES: readonly AppRoute[] = [
  { key: 'markets', label: 'Markets', href: '/app' },
  { key: 'portfolio', label: 'Portfolio', href: '/app/portfolio' },
  { key: 'earn', label: 'Liquidity', href: '/app/earn' },
  { key: 'curate', label: 'Curate', href: '/app/curate' },
  { key: 'protocol', label: 'Protocol', href: '/app/protocol' },
];

export function activeRouteOf(pathname: string): AppRoute['key'] | null {
  const section = APP_ROUTES.find((route) => route.key !== 'markets' && (pathname === route.href || pathname.startsWith(`${route.href}/`)));
  if (section) return section.key;
  return pathname === '/app' || pathname.startsWith('/app/b/') ? 'markets' : null;
}
