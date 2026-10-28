import { describe, expect, it, vi } from 'vitest';
import type { GenerationSuccess, PracticeRequest } from '../../contracts';
import options from '../../contracts/examples/options-response.json';
import success from '../../contracts/examples/generation-success.json';
import failure from '../../contracts/examples/generation-failure.json';
import { createHttpApi } from './api';
import { createFixtureApi, FIXTURE_REQUEST } from './fixture-api';
import { PracticeApiError, PracticeClientError } from './errors';
import { createSettings } from './settings';
import { validateGeneration, validateOptions, validateRequest } from './validation';

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const request = () => ({ ...structuredClone(FIXTURE_REQUEST), clientRequestId: success.clientRequestId });

describe('Practice HTTP and artificial adapters', () => {
  it('loads real options and posts the complete request with cancellation and JSON headers', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response(options)).mockResolvedValueOnce(response(success));
    const api = createHttpApi('http://localhost:9000/', fetcher);
    const signal = new AbortController().signal;
    expect(await api.getOptions(signal)).toEqual(options);
    expect(await api.generate(request(), signal)).toEqual(success);
    expect(fetcher.mock.calls[0][0]).toBe('http://localhost:9000/api/practice-options');
    expect(fetcher.mock.calls[1]).toEqual(['http://localhost:9000/api/generate-practice', {
      method: 'POST', signal, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(request()),
    }]);
  });

  it('preserves a legitimate validation failure, without returning a playable fallback', async () => {
    const api = createHttpApi('', vi.fn<typeof fetch>().mockResolvedValue(response(failure, 422)));
    expect(await api.generate(request())).toEqual(failure);
  });

  it('preserves the server options failure', async () => {
    const value = { version: 2, ok: false, requestId: 'options-error', error: { code: 'INTERNAL_ERROR', message: '選項讀取失敗' } };
    const api = createHttpApi('', vi.fn<typeof fetch>().mockResolvedValue(response(value, 500)));
    await expect(api.getOptions()).rejects.toBeInstanceOf(PracticeApiError);
  });

  it.each([
    ['failure in HTTP 200', failure, 200], ['success in HTTP 422', success, 422],
    ['wrong envelope version', { ...success, version: 1 }, 200],
    ['invalid pattern', { ...success, pattern: { ...success.pattern, events: [{ beat: 16, instrumentId: 'kick', velocity: 90 }] } }, 200],
    ['false validation', { ...success, validation: { passed: false, errors: [] } }, 200],
    ['unknown fields', { ...success, extra: 'ignored?' }, 200],
  ])('rejects %s', async (_, body, status) => {
    await expect(createHttpApi('', vi.fn<typeof fetch>().mockResolvedValue(response(body, status as number))).generate(request()))
      .rejects.toBeInstanceOf(PracticeClientError);
  });

  it('distinguishes a network failure, non-JSON response and cancellation', async () => {
    await expect(createHttpApi('', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'))).getOptions())
      .rejects.toMatchObject({ kind: 'network' });
    await expect(createHttpApi('', vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>not API</html>'))).getOptions())
      .rejects.toMatchObject({ kind: 'json' });
    const abort = new DOMException('cancelled', 'AbortError');
    await expect(createHttpApi('', vi.fn<typeof fetch>().mockRejectedValue(abort)).getOptions()).rejects.toBe(abort);
  });

  it('keeps fixture musical conditions fixed while rebinding both request IDs', async () => {
    const api = createFixtureApi();
    const input = { ...request(), clientRequestId: 'new-client' };
    const result = await api.generate(input);
    expect(result).toMatchObject({ clientRequestId: 'new-client', request: input, generation: { provider: 'fixture' } });
    expect(result.ok && result.pattern).toEqual(success.pattern);
    expect(success.clientRequestId).toBe('client-demo-001');
    await expect(api.generate({ ...input, style: 'funk' })).rejects.toMatchObject({ kind: 'fixture' });
    await expect(api.generate({ ...input, targetBpm: 120 })).rejects.toMatchObject({ kind: 'fixture' });
    const controller = new AbortController();
    controller.abort();
    await expect(api.getOptions(controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('uses HTTP by default and rejects an unknown mode instead of falling back', () => {
    expect(createSettings({}).mode).toBe('http');
    expect(createSettings({ VITE_PRACTICE_MODE: 'fixture' }).mode).toBe('fixture');
    expect(() => createSettings({ VITE_PRACTICE_MODE: 'typo' })).toThrow('VITE_PRACTICE_MODE');
    expect(() => createSettings({ VITE_API_BASE_URL: 'javascript:alert(1)' })).toThrow('VITE_API_BASE_URL');
  });
});

describe('Practice contract boundary', () => {
  it('rejects request mismatch, response ID mismatch, BPM mismatch, duplicates, unsorted and disallowed notes', () => {
    const original = validateGeneration(structuredClone(success), request()) as GenerationSuccess;
    const mutations: Array<(value: GenerationSuccess) => void> = [
      (value) => { value.clientRequestId = 'other'; },
      (value) => { value.request.clientRequestId = 'other'; },
      (value) => { value.request.style = 'funk'; },
      (value) => { value.pattern.bpm += 1; },
      (value) => { value.pattern.events.splice(1, 0, { ...value.pattern.events[0] }); },
      (value) => { value.pattern.events.reverse(); },
      (value) => { value.request.allowedInstruments = ['snare']; },
    ];
    for (const mutate of mutations) {
      const value = structuredClone(original);
      mutate(value);
      expect(() => validateGeneration(value, request())).toThrow(PracticeClientError);
    }
    const snareOnly = { ...request(), allowedInstruments: ['snare'] } satisfies PracticeRequest;
    expect(() => validateGeneration({ ...original, request: snareOnly }, snareOnly)).toThrow('播放規則');
  });

  it('rejects invalid form combinations, numeric coercion and incomplete options', () => {
    expect(() => validateRequest({ ...request(), allowedInstruments: ['kick'] })).toThrow('所需');
    expect(() => validateRequest({ ...request(), targetBpm: '80' })).toThrow();
    const duplicate = structuredClone(options);
    duplicate.styles[1] = duplicate.styles[0];
    expect(() => validateOptions(duplicate)).toThrow('重複');
    const wrongFocus = structuredClone(options);
    wrongFocus.focuses[0].requiredInstrument = 'kick';
    expect(() => validateOptions(wrongFocus)).toThrow('必要鼓聲');
    expect(() => validateGeneration({ ...failure, error: { ...failure.error, validation: undefined } }, request())).toThrow();
  });
});
