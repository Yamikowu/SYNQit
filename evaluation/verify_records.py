"""Replay saved real-model evidence through D; never calls a provider or edits originals.

Run: python -m evaluation.verify_records > /tmp/synqit-record-review.json
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import cast

from contracts.models import PracticeRequest
from server.verifier.service import validate_practice


def review_records() -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for path in sorted(Path(__file__).with_name('records').glob('raw_*.json')):
        record = json.loads(path.read_text(encoding='utf-8'))
        error = record.get('errorCode')
        validation = None if error else validate_practice(cast(PracticeRequest, record['request']), record['parsedCandidate'])
        rows.append({'source': path.name, 'clientRequestId': record['clientRequestId'],
                     'requestId': None, 'generation': record['generation'],
                     'errorCode': error, 'validation': validation})
    return rows


if __name__ == '__main__':
    print(json.dumps(review_records(), ensure_ascii=False, indent=2))
