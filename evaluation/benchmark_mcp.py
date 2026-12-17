"""Compare separate and combined attempt reads over a warm stdio MCP session."""
from __future__ import annotations

import asyncio
import json
import math
import statistics
import sys
import tempfile
import time
from pathlib import Path
from typing import cast

from mcp import Client, StdioServerParameters

from contracts.models import ScoreRequest
from server.practice_store import PracticeStore
from server.scoring.service import score_performance

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = 60


async def benchmark(database: Path) -> dict[str, object]:
    store = PracticeStore(database)
    store.initialize()
    request_path = ROOT / "contracts/examples/score-request.json"
    request = cast(ScoreRequest, json.loads(request_path.read_text(encoding="utf-8")))
    score = score_performance(request["pattern"], request["performance"], request["options"])
    attempt = store.save_score(request, score, None)
    arguments = {"attemptId": attempt.attempt_id}
    expected = {"evidence": attempt.evidence(), "timing": attempt.timing()}
    parameters = StdioServerParameters(command=sys.executable, cwd=ROOT,
        args=["-m", "server.mcp", "--database", str(database)])
    separate: list[float] = []
    combined: list[float] = []
    connecting = time.perf_counter()
    async with Client(parameters, read_timeout_seconds=10) as client:
        startup_ms = (time.perf_counter() - connecting) * 1000

        async def read_separately() -> float:
            started = time.perf_counter()
            evidence = await client.call_tool("get_attempt_evidence", arguments)
            timing = await client.call_tool("get_attempt_timing", arguments)
            elapsed = (time.perf_counter() - started) * 1000
            if evidence.is_error or timing.is_error or expected != {
                "evidence": evidence.structured_content, "timing": timing.structured_content,
            }:
                raise RuntimeError("Separate MCP reads did not match the saved attempt")
            return elapsed

        async def read_combined() -> float:
            started = time.perf_counter()
            result = await client.call_tool("get_attempt_evidence_and_timing", arguments)
            elapsed = (time.perf_counter() - started) * 1000
            if result.is_error or result.structured_content != expected:
                raise RuntimeError("Combined MCP read did not match the saved attempt")
            return elapsed

        await read_separately()
        await read_combined()
        for sample in range(SAMPLES):
            if sample % 2 == 0:
                separate.append(await read_separately())
                combined.append(await read_combined())
            else:
                combined.append(await read_combined())
                separate.append(await read_separately())

    return {"startupMs": round(startup_ms, 2), "samplesPerMode": SAMPLES, "results": {
        mode: {"medianMs": round(statistics.median(values), 2),
               "p95Ms": round(sorted(values)[math.ceil(len(values) * 0.95) - 1], 2)}
        for mode, values in (("separate", separate), ("combined", combined))
    }}


def main() -> None:
    with tempfile.TemporaryDirectory() as directory:
        print(json.dumps(asyncio.run(benchmark(Path(directory) / "practice.sqlite3")), indent=2))


if __name__ == "__main__":
    main()
