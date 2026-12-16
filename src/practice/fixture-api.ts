import type { PracticeRequest } from '../../contracts';
import options from '../../contracts/examples/options-response.json';
import request from '../../contracts/examples/practice-request.json';
import success from '../../contracts/examples/generation-success.json';
import type { PracticeApi } from './api';
import { PracticeClientError } from './errors';
import { createFixtureFollowApi } from './fixture-follow';
import { sameConditions, validateGeneration, validateOptions, validateRequest } from './validation';

export const FIXTURE_REQUEST: PracticeRequest = validateRequest(structuredClone(request));
export const FIXTURE_PATTERN = validateGeneration(success, FIXTURE_REQUEST);

export function createFixtureApi(): PracticeApi {
  return {
    ...createFixtureFollowApi(),
    async getOptions(signal) {
      signal?.throwIfAborted();
      return validateOptions(structuredClone(options));
    },
    async generate(input, signal) {
      signal?.throwIfAborted();
      validateRequest(input);
      if (!sameConditions(input, FIXTURE_REQUEST)) {
        throw new PracticeClientError('fixture', '此人工範例只支援固定的 Rock／初學／80 BPM／穩定反拍／三種鼓聲。');
      }
      const value = structuredClone(success);
      value.clientRequestId = input.clientRequestId;
      value.request.clientRequestId = input.clientRequestId;
      return validateGeneration(value, input);
    },
  };
}
