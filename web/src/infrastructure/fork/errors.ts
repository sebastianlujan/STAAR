import type { PortError } from '../../application/ports/capability';

export class PortFailure extends Error {
  constructor(readonly error: PortError) {
    super(error.kind);
  }
}

export const portErrorOf = (error: unknown): PortError => (error instanceof PortFailure ? error.error : { kind: 'unreachable' });

export const unavailable = async () => ({ kind: 'unavailable' }) as const;
