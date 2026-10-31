"""Real shared HTTP transport -> local Postman substitute -> B mapping.

The production OpenRouter URL is fixed; only this test injects a loopback transport.
No live keys or models; start postman/simulations/openrouter.sim.yaml on port 4503.
"""
from __future__ import annotations

import asyncio
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import httpx

from contracts.models import GenerationMetadata, PlannerResult, PracticeRequest
from contracts.validation import validate_contract
from server.api.app import create_app
from server.data.options import ROOT
from server.planner.service import _call_chat_sync, generate_practice_with_options


def local_transport(system: str, user: str, generation: GenerationMetadata, timeout: float) -> str:
    return _call_chat_sync(system,user,generation,timeout,key_env='OPENROUTER_API_KEY',
                           base_url='http://127.0.0.1:4503/provider',label='OpenRouter')


async def main() -> None:
    request = json.loads((ROOT / 'contracts/examples/practice-request.json').read_text(encoding='utf-8'))
    rows = []
    with tempfile.TemporaryDirectory() as temporary:
        for model,status,code in [('invalid:free',422,'LLM_OUTPUT_INVALID'),('unavailable:free',503,'LLM_UNAVAILABLE'),
                                  ('slow:free',504,'LLM_TIMEOUT'),('error-envelope:free',503,'LLM_UNAVAILABLE')]:
            async def planner(request: PracticeRequest) -> PlannerResult:
                return await generate_practice_with_options(request,provider='openrouter',model=model,timeout=0.03,transport=local_transport)
            with patch.dict('os.environ',{'OPENROUTER_API_KEY':'simulation-only'}):
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=create_app(planner=planner,records_dir=Path(temporary))),base_url='http://test') as client:
                    response = await client.post('/api/generate-practice',json=request)
                validate_contract('ApiFailure',response.json())
                assert response.status_code == status, response.status_code
                assert response.json()['error']['code'] == code
                rows.append({'scenario':model,'httpStatus':status,'code':code,'passed':True})
    print(json.dumps({'evidenceType':'local HTTP simulation, not live OpenRouter generation','results':rows},indent=2))


if __name__ == '__main__':
    asyncio.run(main())
