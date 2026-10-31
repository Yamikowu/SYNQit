"""Run D against one saved candidate without calling the model or editing originals.

python -m evaluation.verify_record <requestId>
"""
from __future__ import annotations

import argparse
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import cast

from contracts.models import PracticeRequest, ValidationResult
from contracts.validation import validate_contract
from server.records import write_record
from server.verifier.service import validate_practice


def verify_saved_generation(request_id: str, records_dir: Path = Path('evaluation/records')) -> ValidationResult:
    if re.fullmatch(r'[0-9a-f]{32}', request_id) is None:
        raise ValueError('requestId must be a 32-character lowercase hex UUID')
    directory = records_dir / request_id
    record = json.loads((directory / 'request.json').read_text(encoding='utf-8'))
    candidate = json.loads((directory / 'candidate.json').read_text(encoding='utf-8'))
    # Chat candidates use model-resolved conditions; the original request is a defaults snapshot.
    effective_request = candidate['resolvedRequest'] if record.get('stage') == 'chat' else record['request']
    validate_contract('PracticeRequest', effective_request)
    result = validate_practice(cast(PracticeRequest, effective_request), candidate['candidate'])
    write_record(directory, 'd-recheck-' + uuid.uuid4().hex, {
        'requestId': request_id, 'timestamp': datetime.now(timezone.utc).isoformat(),
        'stage': 'offline_d_recheck', 'validation': result,
    })
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('request_id')
    parser.add_argument('--records-dir', type=Path, default=Path('evaluation/records'))
    args = parser.parse_args()
    try:
        result = verify_saved_generation(args.request_id, args.records_dir)
    except (OSError, ValueError, KeyError):
        parser.exit(2, 'Cannot read a valid saved generation; check requestId and records directory.\n')
    print(json.dumps(result, ensure_ascii=True, indent=2))


if __name__ == '__main__':
    main()
