"""B owns deterministic scoring, following contracts/RULES.md."""
from contracts.models import PerformanceEvent, PracticePattern, ScoreOptions, ScoreResult


def score_performance(pattern: PracticePattern, performance: list[PerformanceEvent], options: ScoreOptions) -> ScoreResult:
    raise NotImplementedError("B: implement one-to-one scoring and expose the score API")
