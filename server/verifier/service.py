"""D owns semantic validation; schema validation alone is insufficient."""
from contracts.models import PracticeRequest, ValidationResult


def validate_practice(request: PracticeRequest, candidate: object) -> ValidationResult:
    raise NotImplementedError("D: implement schema and semantic validation before accepting a candidate")
