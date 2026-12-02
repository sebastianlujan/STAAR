export type AppRoute = { key: 'markets' | 'earn' | 'curate' | 'observatory'; label: string; href: string };

export const APP_ROUTES: readonly AppRoute[] = [
  { key: 'markets', label: 'Markets', href: '/app' },
  { key: 'earn', label: 'Earn', href: '/app/earn' },
  { key: 'curate', label: 'Curate', href: '/app/curate' },
  { key: 'observatory', label: 'Observatory', href: '/app/observatory' },
];

export function activeRouteOf(pathname: string): AppRoute['key'] | null {
  const section = APP_ROUTES.find((route) => route.key !== 'markets' && (pathname === route.href || pathname.startsWith(`${route.href}/`)));
  if (section) return section.key;
  return pathname === '/app' || pathname.startsWith('/app/b/') ? 'markets' : null;
}
