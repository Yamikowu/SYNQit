"""C owns the LLM implementation. This is an explicit unimplemented interface."""
from contracts.models import PlannerResult, PracticeRequest


async def generate_practice(request: PracticeRequest) -> PlannerResult:
    raise NotImplementedError("C: implement Python LLM generation; no live model is connected")
