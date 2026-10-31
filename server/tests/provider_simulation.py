"""Optional real C HTTP -> local Postman simulation -> B mapping check.
Start the simulation documented in b-server/HANDOFF.md, then run this module.
Not model evidence; it uses a dummy test credential and a local-only base URL.
"""
from __future__ import annotations

import asyncio
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import httpx

from contracts.validation import validate_contract
from server.api.app import create_app
from server.data.options import ROOT


async def main() -> None:
    request = json.loads((ROOT / 'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
    rows = []
    with tempfile.TemporaryDirectory() as temporary:
        for model, status, code in [('invalid', 422, 'LLM_OUTPUT_INVALID'), ('unavailable', 503, 'LLM_UNAVAILABLE'), ('slow', 504, 'LLM_TIMEOUT')]:
            with patch.dict('os.environ', {'SYNQIT_LLM_PROVIDER': 'openai', 'OPENAI_API_KEY': 'simulation-only',
                             'OPENAI_BASE_URL': 'http://127.0.0.1:4501/provider', 'SYNQIT_LLM_MODEL': model,
                             'SYNQIT_LLM_TIMEOUT': '0.03'}):
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(records_dir=Path(temporary))), base_url='http://test') as client:
                    response = await client.post('/api/generate-practice', json=request)
                validate_contract('ApiFailure', response.json())
                assert response.status_code == status, response.status_code
                assert response.json()['error']['code'] == code
                rows.append({'scenario': model, 'httpStatus': status, 'code': code, 'passed': True})
    print(json.dumps({'evidenceType': 'HTTP simulation, not real-model evidence', 'results': rows}, indent=2))


if __name__ == '__main__':
    asyncio.run(main())
