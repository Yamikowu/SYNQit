"""Deterministic, one-to-one greedy scoring; no model or storage dependencies."""
from __future__ import annotations

from typing import cast

from contracts.models import PerformanceEvent, PracticePattern, ScoreMatch, ScoreOptions, ScoreRequest, ScoreResult
from contracts.validation import validate_contract

INSTRUMENT_ORDER = {"kick": 0, "snare": 1, "hihat": 2}


def validate_score_request(value: object) -> ScoreRequest:
    """Validate wire data without sorting/coercing it or applying generation rules."""
    validate_contract("ScoreRequest", value)
    request = cast(ScoreRequest, value)
    keys = [(event["beat"], INSTRUMENT_ORDER[event["instrumentId"]])
            for event in request["pattern"]["events"]]
    if keys != sorted(keys) or len(set(keys)) != len(keys):
        raise ValueError("Pattern events must be sorted and unique")
    return request


def score_performance(pattern: PracticePattern, performance: list[PerformanceEvent], options: ScoreOptions) -> ScoreResult:
    validate_score_request({"version": 2, "pattern": pattern, "performance": performance, "options": options})
    pairs: list[tuple[float, int, int, float]] = []
    for i, event in enumerate(pattern["events"]):
        expected_ms = event["beat"] * 60000 / pattern["bpm"]
        for j, hit in enumerate(performance):
            if event["instrumentId"] != hit["instrumentId"]:
                continue
            try:
                offset = hit["timeMs"] - expected_ms
            except OverflowError:
                # A finite JSON integer can exceed float range; it is certainly outside this window.
                continue
            if abs(offset) <= options["hitWindowMs"]:
                pairs.append((abs(offset), i, j, offset))
    pairs.sort()
    used_pattern: set[int] = set()
    used_performance: set[int] = set()
    matches: list[ScoreMatch] = []
    for _, i, j, offset in pairs:
        if i not in used_pattern and j not in used_performance:
            used_pattern.add(i)
            used_performance.add(j)
            matches.append({"patternEventIndex": i, "performanceEventIndex": j, "offsetMs": offset})
    matches.sort(key=lambda match: match["patternEventIndex"])
    expected, performed, hits = len(pattern["events"]), len(performance), len(matches)
    result: ScoreResult = {
        "version": 1, "expectedCount": expected, "performedCount": performed,
        "hitCount": hits, "missCount": expected - hits, "extraCount": performed - hits,
        "accuracy": hits / expected,
        "meanAbsoluteOffsetMs": sum(abs(match["offsetMs"]) for match in matches) / hits if hits else None,
        "matches": matches,
        "missedPatternEventIndices": [i for i in range(expected) if i not in used_pattern],
        "extraPerformanceEventIndices": [j for j in range(performed) if j not in used_performance],
    }
    validate_contract("ScoreResult", result)
    return result
