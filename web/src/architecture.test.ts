import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Layer = 'domain' | 'application' | 'infrastructure' | 'interface' | 'app' | 'external';

const SRC = dirname(fileURLToPath(import.meta.url));
const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;
const ADAPTER_FACTORY = /\bcreate(?:Fork|Demo|Preview)\w*/;
const COMPOSITION = 'interface/composition.ts';
const isTest = (file: string) => /\.test\.tsx?$/.test(file);

const ALLOWED: Record<Layer, readonly Layer[]> = {
  domain: ['domain'],
  application: ['domain', 'application'],
  infrastructure: ['domain', 'application', 'infrastructure', 'external'],
  interface: ['domain', 'application', 'infrastructure', 'interface', 'external'],
  app: ['domain', 'application', 'infrastructure', 'interface', 'app', 'external'],
  external: [],
};

const layerOf = (path: string): Layer => {
  const head = path.split('/')[0];
  return head === 'domain' || head === 'application' || head === 'infrastructure' || head === 'interface' || head === 'app'
    ? head
    : 'external';
};

function target(file: string, spec: string): string | null {
  if (spec.startsWith('@/')) return spec.slice(2);
  return spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : null;
}

function violations(files: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  for (const [file, source] of Object.entries(files)) {
    const from = layerOf(file);
    const inUi = file.startsWith('interface/ui/');
    for (const match of source.matchAll(IMPORT)) {
      const spec = match[1] ?? '';
      const path = target(file, spec);
      const to = path === null ? 'external' : layerOf(path);
      const forbidden =
        to === 'external'
          ? !isTest(file) && !ALLOWED[from].includes(to)
          : !ALLOWED[from].includes(to) || (inUi && (to === 'application' || to === 'infrastructure'));
      if (forbidden) out.push(`${file} must not import ${spec}`);
    }
    if ((from === 'domain' || from === 'application') && /^['"]use client['"]/m.test(source)) out.push(`${file} must not be a client module`);
    if (from !== 'infrastructure' && file !== COMPOSITION && !isTest(file) && ADAPTER_FACTORY.test(source)) {
      out.push(`${file} must not build adapters`);
    }
    if (file === 'app/layout.tsx' && source.includes('ServicesProvider')) out.push(`${file} must not mount ServicesProvider`);
  }
  return out;
}

function readSources(): Record<string, string> {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && f !== 'architecture.test.ts');
  return Object.fromEntries(files.map((f) => [f.split('\\').join('/'), readFileSync(join(SRC, f), 'utf8')]));
}

describe('dependency rule', () => {
  it('holds for the source tree', () => {
    expect(violations(readSources())).toEqual([]);
  });

  it('rejects an inward import from the domain', () => {
    expect(violations({ 'domain/a.ts': "import { x } from '../application/ports/ports';" })).toHaveLength(1);
  });

  it('rejects packages in the domain and application layers', () => {
    expect(violations({ 'domain/a.ts': "import { z } from 'zod/mini';" })).toHaveLength(1);
    expect(violations({ 'application/a.ts': "import { z } from 'zod/mini';" })).toHaveLength(1);
  });

  it('lets the application reach only itself and the domain', () => {
    const ok = "import type { Wad } from '../domain/types';\nimport type { Ports } from './ports/ports';";
    expect(violations({ 'application/use.ts': ok })).toEqual([]);
    expect(violations({ 'application/use.ts': "import { c } from '../infrastructure/config';" })).toHaveLength(1);
  });

  it('keeps infrastructure away from the interface and the routes', () => {
    expect(violations({ 'infrastructure/a.ts': "import { c } from '@/interface/composition';" })).toHaveLength(1);
    expect(violations({ 'infrastructure/a.ts': "import { z } from 'zod/mini';" })).toEqual([]);
  });

  it('keeps ui components away from application and infrastructure', () => {
    expect(violations({ 'interface/ui/atoms/A.tsx': "import type { Ports } from '../../../application/ports/ports';" })).toHaveLength(1);
    expect(violations({ 'interface/ui/atoms/A.tsx': "import type { Wad } from '../../../domain/types';" })).toEqual([]);
  });

  it('builds adapters only in the composition root', () => {
    const source = 'const ports = createDemoMarketData();';
    expect(violations({ 'interface/composition.ts': source })).toEqual([]);
    expect(violations({ 'interface/hooks.ts': source })).toHaveLength(1);
    expect(violations({ 'application/use.ts': source })).toHaveLength(1);
  });

  it('keeps client modules and the provider out of the wrong places', () => {
    expect(violations({ 'domain/a.ts': "'use client';\nexport const a = 1;" })).toHaveLength(1);
    expect(violations({ 'app/layout.tsx': "import { ServicesProvider } from '@/interface/ServicesProvider';" })).toHaveLength(1);
  });
});
