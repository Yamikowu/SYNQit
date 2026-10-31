"""Read-only response projection. Provider error envelopes never leave the backend."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import cast

from contracts.models import ResponseInspectionSuccess
from contracts.validation import validate_contract
from server.records import sanitize


def read_json(path: Path) -> dict[str, object]:
    value: object = json.loads(sanitize(path.read_text(encoding='utf-8')))
    if not isinstance(value, dict):
        raise ValueError('Invalid saved response')
    return cast(dict[str, object], value)


def inspect_response(directory: Path, request_id: str) -> ResponseInspectionSuccess:
    if re.fullmatch(r'[0-9a-f]{32}', request_id) is None:
        raise ValueError('Invalid response identifier')
    folder = directory / request_id
    interpretation = (folder / 'interpretation-request.json').is_file()
    if not interpretation and not (folder / 'request.json').is_file():
        raise FileNotFoundError('Unknown response identifier')
    data: dict[str, object] = {'version': 2, 'ok': True, 'requestId': request_id,
                               'stage': 'interpretation' if interpretation else 'generation'}
    if interpretation:
        raw_paths = [folder / 'interpretation-raw.json']
        extracted_path = folder / 'interpretation-extraction.json'
        if extracted_path.is_file():
            extracted = read_json(extracted_path)
            if 'extraction' in extracted:
                data['candidateJson'] = json.dumps(extracted['extraction'], ensure_ascii=False)
            if 'generation' in extracted:
                data['generation'] = extracted['generation']
        outcome_paths = [folder / 'interpretation-error.json', folder / 'interpretation-internal-error.json']
    else:
        raw_paths = sorted(folder.glob('raw_*.json')) + [folder / 'raw-chat.json', folder / 'raw-chat-error.json']
        candidate_path = folder / 'candidate.json'
        if candidate_path.is_file():
            candidate = read_json(candidate_path)
            if 'candidate' in candidate:
                data['candidateJson'] = json.dumps(candidate['candidate'], ensure_ascii=False)
            if 'generation' in candidate:
                data['generation'] = candidate['generation']
        request = read_json(folder / 'request.json')
        if request.get('verificationMode') in ('enforced', 'skipped'):
            data['verificationMode'] = request['verificationMode']
        outcome_paths = [folder / 'outcome.json', folder / 'internal-error.json']
    for path in raw_paths:
        if not path.is_file():
            continue
        raw = read_json(path)
        if 'generation' in raw:
            data['generation'] = raw['generation']
        # Explicit modelText differentiates invalid model JSON from a provider failure.
        # Older successful records have safe rawResponse; older error rawResponse is ambiguous.
        model_text = raw.get('modelText')
        if isinstance(model_text, str):
            data['rawModelText'] = model_text
        elif 'modelText' not in raw and raw.get('errorCode') is None and isinstance(raw.get('rawResponse'), str):
            data['rawModelText'] = raw['rawResponse']
        if raw.get('errorCode'):
            data['errorCode'] = raw['errorCode']
            if not isinstance(model_text, str) and isinstance(raw.get('rawResponse'), str):
                # Project only the numeric provider error code, never prose, IDs, headers or URLs.
                try:
                    envelope = json.loads(str(raw['rawResponse']))
                    error = envelope.get('error') if isinstance(envelope, dict) else None
                    status = error.get('code') if isinstance(error, dict) else None
                    if type(status) is int and 100 <= status <= 599:
                        data['providerErrorCode'] = status
                except ValueError:
                    pass
    for path in outcome_paths:
        if path.is_file():
            outcome = read_json(path)
            if isinstance(outcome.get('validation'), dict):
                data['validation'] = outcome['validation']
            if outcome.get('errorCode'):
                data['errorCode'] = outcome['errorCode']
    validate_contract('ResponseInspectionSuccess', data)
    return cast(ResponseInspectionSuccess, data)
