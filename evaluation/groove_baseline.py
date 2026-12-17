"""Run the current provider through both production HTTP routes, render anonymized listening files."""
from __future__ import annotations

import argparse
import asyncio
import html
import json
import random
import uuid
import wave
from array import array
from pathlib import Path
from typing import cast

import httpx

from contracts.models import PracticePattern, PracticeRequest
from server.api.app import create_app
from server.planner.grooves import GROOVES
from server.verifier.service import validate_practice

ROOT = Path(__file__).resolve().parents[1]


def render(pattern: PracticePattern, destination: Path) -> None:
    mix = [0.0] * int((16 * 60 / pattern["bpm"] + 1) * 44100)
    files = {"kick": "phase0-kick", "snare": "phase2-snare", "hihat": "phase2-hat"}
    for drum, name in files.items():
        with wave.open(str(ROOT / "public/samples" / (name + ".wav")), "rb") as sample:
            samples = array("h", sample.readframes(sample.getnframes()))
        for event in pattern["events"]:
            if event["instrumentId"] == drum:
                start = round(event["beat"] * 60 / pattern["bpm"] * 44100)
                for i, value in enumerate(samples):
                    mix[start + i] += value * event["velocity"] / (127 * 3)
    with wave.open(str(destination), "wb") as out:
        out.setparams((1, 2, 44100, 0, "NONE", "NONE"))
        out.writeframes(array("h", (round(v) for v in mix)).tobytes())


def listening_page(run: Path) -> Path:
    blocks = []
    for style, levels in GROOVES.items():
        for difficulty in levels:
            clips = sorted(run.glob(f"{style}-{difficulty}-*.wav"))
            if not clips:
                continue
            players = "".join(f'<label>{clip.stem[-1]} <audio controls preload="none" src="{html.escape(clip.name)}"></audio></label>' for clip in clips)
            blocks.append(f'<section><h2>{style} · {difficulty}</h2>{players}</section>')
    output = run / "listen.html"
    output.write_text('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>鼓譜盲聽</title>'
                      '<style>body{font:17px system-ui;max-width:54rem;margin:2rem auto;padding:1rem}'
                      'section{border-top:1px solid #ccc}label{display:inline-flex;align-items:center;gap:.5rem;margin:0 1rem 1rem 0}</style>'
                      '<h1>鼓譜盲聽</h1><p>每組使用相同取樣、90 BPM 和固定增益。分別為曲風辨識度、樂句連貫性與指定難度的可演奏性打 1–5 分，'
                      '記下偏好的版本與小節。只有一個版本時，只做單譜評分。完成後可在 results.json 對照來源。</p>' + "".join(blocks))
    return output


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--listen", type=Path, help="Rebuild the listening page for an existing run without provider calls")
    args = parser.parse_args()
    if args.listen:
        print(listening_page(args.listen))
        return
    run = ROOT / "evaluation/records" / ("groove-baseline-" + uuid.uuid4().hex[:8])
    run.mkdir(parents=True)
    print(run, flush=True)
    app = create_app(records_dir=run)
    rows = []
    async with app.router.lifespan_context(app), httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        for style, levels in GROOVES.items():
            for difficulty in levels:
                labels = ["A", "B"]
                random.SystemRandom().shuffle(labels)
                for route, label in zip(("generate-practice", "chat-practice"), labels):
                    request = {"version": 2, "clientRequestId": uuid.uuid4().hex, "style": style, "difficulty": difficulty,
                               "allowedInstruments": ["kick", "snare", "hihat"], "targetBpm": 90, "focus": "steady_backbeat"}
                    payload = request if route == "generate-practice" else {
                        "version": 2, "clientRequestId": request["clientRequestId"], "defaults": request, "verify": True,
                        "inputText": f"給我四小節 {style}、{difficulty}，90 BPM，練穩定小鼓反拍，只用大鼓、小鼓和踩鈸。"}
                    body = (await client.post("/api/" + route, json=payload)).json()
                    directory = run / body["requestId"]
                    raw = directory / "candidate.json"
                    candidate = json.loads(raw.read_text())["candidate"] if raw.exists() else None
                    raw_ok = validate_practice(cast(PracticeRequest, request), candidate)["passed"]
                    final = body.get("pattern") if route == "generate-practice" else (
                        json.loads(body["candidateJson"])["pattern"] if body.get("verification") == "passed" else None)
                    final_ok = final is not None and validate_practice(cast(PracticeRequest, request),
                               {"pattern": final, "explanation": "練習"} )["passed"]
                    name = f"{style}-{difficulty}-{label}.wav"
                    if final_ok:
                        render(cast(PracticePattern, final), run / name)
                    row = {"route": route, "style": style, "difficulty": difficulty, "rawPassed": raw_ok,
                           "repaired": any(directory.glob("*-repair.json")), "finalPassed": final_ok,
                           "audio": name if final_ok else None, "requestId": body["requestId"],
                           "error": body.get("error", {}).get("code")}
                    rows.append(row)
                    (run / "results.json").write_text(json.dumps(rows, indent=2))
                    print(style, difficulty, route, row["error"] or final_ok, flush=True)
                    if row["error"] in ("LLM_UNAVAILABLE", "LLM_TIMEOUT"):
                        listening_page(run)
                        raise SystemExit("Provider unavailable; benchmark stopped.")
    print(listening_page(run))


if __name__ == "__main__":
    asyncio.run(main())
