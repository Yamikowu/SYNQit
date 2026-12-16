"""Verify a model candidate and attempt one mechanical focus repair."""
from pathlib import Path
from typing import cast

from contracts.models import PlannerCandidate, PracticeRequest, ValidatePractice, ValidationResult
from contracts.validation import validate_contract
from server.records import write_record
from server.verifier.service import fill_required_hits


def verify_generation(
    request: PracticeRequest, candidate: object, verifier: ValidatePractice, directory: Path,
) -> tuple[object, ValidationResult, int]:
    original = verifier(request, candidate)
    validate_contract("ValidationResult", original)
    if original["passed"] or {error["code"] for error in original["errors"]} != {"FOCUS_REQUIREMENT_MISSING"}:
        return candidate, original, 0
    validate_contract("PlannerCandidate", candidate)
    chart = cast(PlannerCandidate, candidate)
    repaired = fill_required_hits(request, chart)
    if repaired is None:
        return candidate, original, 0
    final = verifier(request, repaired)
    validate_contract("ValidationResult", final)
    added = len(repaired["pattern"]["events"]) - len(chart["pattern"]["events"])
    write_record(directory, "focus-repair", {
        "originalValidation": original, "candidate": repaired, "validation": final, "addedEventCount": added,
    })
    return (repaired, final, added) if final["passed"] else (candidate, original, 0)
