import type { NextConfig } from 'next';

const FORK_ORIGIN = (process.env.STARR_FORK_ORIGIN ?? 'http://127.0.0.1:8095').replace(/\/$/, '');
const FORK_PATHS = ['/rpc', '/config.json', '/faucet'];

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // the landing is a self-contained static page in public/
  rewrites: async () => [{ source: '/', destination: '/landing.html' }, ...FORK_PATHS.map((source) => ({ source, destination: `${FORK_ORIGIN}${source}` }))],
  // the dev server needs eval and websockets for hot reload, so the policy ships with builds only
  headers: async () => (process.env.NODE_ENV === 'development' ? [] : [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: CSP }] }]),
};

export default config;
