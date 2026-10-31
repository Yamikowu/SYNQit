import type { ApiFailure } from '../../contracts';

export class PracticeClientError extends Error {
  constructor(public readonly kind: 'network' | 'json' | 'contract' | 'configuration' | 'fixture', message: string) {
    super(message);
    this.name = 'PracticeClientError';
  }
}

export class PracticeApiError extends Error {
  constructor(public readonly failure: ApiFailure) {
    super(failure.error.message);
    this.name = 'PracticeApiError';
  }
}

export function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失敗，請重試。';
}
