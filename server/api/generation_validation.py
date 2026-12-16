"""Verify a model candidate and attempt one mechanical focus repair."""
from pathlib import Path
from typing import cast

from contracts.models import PlannerCandidate, PracticePattern, PracticeRequest, ValidatePractice, ValidationResult
from contracts.validation import validate_contract
from server.records import write_record
from server.verifier.service import GRID_STEPS, INSTRUMENT_ORDER, MAX_SIMULTANEOUS, STEPS_PER_BEAT, STEPS_PER_BAR, add_advanced_variation, fill_required_hits


def build_targeted_practice(
    source: PracticePattern, candidate: PracticePattern, request: PracticeRequest, indices: list[int],
) -> PlannerCandidate | None:
    """Add a nearby hit in unchanged target groups without discarding the candidate's edits."""
    events = candidate["events"].copy()
    groups = {(int(source["events"][index]["beat"] // 4), source["events"][index]["instrumentId"])
              : source["events"][index]["beat"] for index in reversed(indices)}
    if len(events) + len(groups) > 192:
        return None
    occupied: dict[float, set[str]] = {}
    for event in events:
        occupied.setdefault(event["beat"], set()).add(event["instrumentId"])
    if any(source["events"][i]["instrumentId"] not in occupied.get(source["events"][i]["beat"], set()) for i in indices):
        return None
    grid = GRID_STEPS[request["difficulty"]]
    limit = MAX_SIMULTANEOUS[request["difficulty"]]
    for (bar, drum), anchor in groups.items():
        source_beats = {event["beat"] for event in source["events"]
                        if event["instrumentId"] == drum and int(event["beat"] // 4) == bar}
        if {beat for beat, drums in occupied.items() if drum in drums and int(beat // 4) == bar} != source_beats:
            continue
        beats = sorted((bar * 4 + step / STEPS_PER_BEAT for step in range(0, STEPS_PER_BAR, grid)),
                       key=lambda beat: (abs(beat - anchor), beat))
        placement = next((beat for beat in beats if drum not in occupied.get(beat, set())
                          and len(occupied.get(beat, set())) < limit), None)
        if placement is None:
            return None
        events.append({"beat": placement, "instrumentId": drum, "velocity": 80})
        occupied.setdefault(placement, set()).add(drum)
    events.sort(key=lambda event: (event["beat"], INSTRUMENT_ORDER[event["instrumentId"]]))
    return {
        "pattern": {**candidate, "events": events},
        "explanation": "保留評分標出的鼓點，並替尚未變化的目標小節補上同鼓件的鄰近拍點，練習這幾下的銜接。",
    }


def verify_generation(
    request: PracticeRequest, candidate: object, verifier: ValidatePractice, directory: Path,
) -> tuple[object, ValidationResult, int]:
    original = verifier(request, candidate)
    validate_contract("ValidationResult", original)
    codes = {error["code"] for error in original["errors"]}
    if request["difficulty"] == "advanced" and "EVENTS_NOT_SORTED" in codes and codes <= {
        "EVENTS_NOT_SORTED", "FOCUS_REQUIREMENT_MISSING", "ADVANCED_VARIATION_MISSING",
    }:
        validate_contract("PlannerCandidate", candidate)
        chart = cast(PlannerCandidate, candidate)
        pattern = chart["pattern"]
        events = sorted(pattern["events"], key=lambda event: (event["beat"], INSTRUMENT_ORDER[event["instrumentId"]]))
        candidate = {**chart, "pattern": {**pattern, "events": events}}
        ordered = verifier(request, candidate)
        validate_contract("ValidationResult", ordered)
        write_record(directory, "event-order-repair", {"originalValidation": original, "validation": ordered})
        original = ordered
        codes = {error["code"] for error in original["errors"]}
    if original["passed"] or not codes <= {"FOCUS_REQUIREMENT_MISSING", "ADVANCED_VARIATION_MISSING"}:
        return candidate, original, 0
    validate_contract("PlannerCandidate", candidate)
    chart = cast(PlannerCandidate, candidate)
    initial_count = len(chart["pattern"]["events"])
    current = chart
    validation: ValidationResult = original
    for code, repair, record_name in (
        ("FOCUS_REQUIREMENT_MISSING", fill_required_hits, "focus-repair"),
        ("ADVANCED_VARIATION_MISSING", add_advanced_variation, "advanced-variation-repair"),
    ):
        if not any(issue["code"] == code for issue in validation["errors"]):
            continue
        repaired = repair(request, current)
        if repaired is None:
            return candidate, original, 0
        final = verifier(request, repaired)
        validate_contract("ValidationResult", final)
        write_record(directory, record_name, {
            "originalValidation": validation, "candidate": repaired, "validation": final,
            "addedEventCount": len(repaired["pattern"]["events"]) - len(current["pattern"]["events"]),
        })
        current, validation = repaired, final
    return (current, validation, len(current["pattern"]["events"]) - initial_count) if validation["passed"] else (candidate, original, 0)
