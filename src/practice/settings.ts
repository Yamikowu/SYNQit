import type { PracticeApi } from './api';
import { createHttpApi } from './api';
import { createFixtureApi } from './fixture-api';
import { PracticeClientError } from './errors';

export type PracticeMode = 'http' | 'fixture';
export type PracticeSettings = { api: PracticeApi; mode: PracticeMode };

export function createSettings(env: Record<string, unknown> = import.meta.env): PracticeSettings {
  const mode = env.VITE_PRACTICE_MODE ?? 'http';
  if (mode !== 'http' && mode !== 'fixture') {
    throw new PracticeClientError('configuration', 'VITE_PRACTICE_MODE 必須是 http 或 fixture。');
  }
  const base = env.VITE_API_BASE_URL ?? '';
  if (typeof base !== 'string' || (base !== '' && !/^https?:\/\//.test(base) && !/^\/(?!\/)/.test(base))) {
    throw new PracticeClientError('configuration', 'VITE_API_BASE_URL 必須是 HTTP(S) 位址或同源路徑。');
  }
  return { mode, api: mode === 'fixture' ? createFixtureApi() : createHttpApi(base) };
}
