"""Teaching decisions use matching evidence, including timing boundaries and missing sections."""
from __future__ import annotations

import unittest
from collections.abc import Sequence

from contracts.models import InstrumentId, PatternEvent, PerformanceEvent, PracticePattern, ScoreRequest
from server.advice import coaching_exercise
from server.coaching import measured_groups, options
from server.practice_store import StoredAttempt
from server.scoring.service import score_performance


def take(offsets: Sequence[float | None], extras: list[PerformanceEvent] | None = None) -> StoredAttempt:
    events: list[PatternEvent] = []
    hits: list[PerformanceEvent] = []
    for i, offset in enumerate(offsets):
        drum: InstrumentId = "kick" if i % 2 == 0 else "hihat"
        events.append({"beat": i / 2, "instrumentId": drum, "velocity": 90})
        if offset is not None:
            hits.append({"instrumentId": drum, "timeMs": i * 375 + offset})
    hits.extend(extras or [])
    pattern: PracticePattern = {"version": 1, "bpm": 80, "timeSignature": [4,4], "bars": 4, "events": events}
    request: ScoreRequest = {"version": 2, "pattern": pattern, "performance": hits, "options": {"hitWindowMs": 100}}
    return StoredAttempt("a"*32, "", request, score_performance(pattern, hits, request["options"]), None)


class CoachingTests(unittest.TestCase):
    def test_two_unmatched_bars_override_local_misses(self) -> None:
        attempt = take([None, None, 0, 0] + [0]*12 + [None]*16, [{"instrumentId": "snare", "timeMs": 7000}])
        feedback = options(attempt, attempt.timing())[0]
        self.assertIn("第 3、4 小節", feedback["observation"])
        exercise = coaching_exercise(attempt, feedback)
        assert exercise and "drill" in exercise
        self.assertEqual((exercise["drill"]["startBeat"], exercise["drill"]["beatCount"]), (8, 8))
        self.assertEqual(exercise["targetBpm"], 80)

    def test_same_sequence_outside_window_differs_from_sparse_input(self) -> None:
        late = take([160]*8 + [0]*24)
        feedback = options(late, late.timing())[0]
        self.assertIn("8 下偏晚", feedback["observation"])
        self.assertIn("160 ms", feedback["observation"])
        self.assertTrue(all(c["timing"] == "missed" for c in feedback["citations"]))

        sparse = take([None]*8 + [0]*24, [{"instrumentId": "kick", "timeMs": 200}])
        feedback = options(sparse, sparse.timing())[0]
        self.assertIn("收到大鼓 1 下", feedback["observation"])
        choices = options(sparse, sparse.timing())
        hats = next(c for c in choices if c["method"] == "isolate_then_add"
                    and sparse.timing()["events"][c["citations"][0]["eventIndex"]]["instrumentId"] == "hihat")
        loop = coaching_exercise(sparse, hats)
        assert loop
        self.assertEqual({e["instrumentId"] for e in loop["nextPattern"]["events"]}, {"hihat"})

    def test_empty_extra_and_timing_boundaries(self) -> None:
        empty = take([None]*8)
        cue = options(empty, empty.timing())[0]
        self.assertIn("輸入裝置", cue["tip"])
        self.assertIsNone(coaching_exercise(empty, cue))
        stable = take([30,-30]*4, [{"instrumentId":"snare","timeMs":200}])
        self.assertIn("1 下敲擊沒有配對", options(stable, stable.timing())[0]["observation"])
        attempt = take([30,-30,30.04,-30.04])
        self.assertEqual([e["timing"] for e in attempt.timing()["events"]], ["on_time","on_time","late","early"])
        summary = measured_groups(attempt, attempt.timing())
        self.assertEqual(next(group for group in summary if group["drum"] == "kick")["late"], 1)
        self.assertEqual(attempt.evidence()["lateCount"], 2)

    def test_subdivision_and_isolation_require_support(self) -> None:
        early = take([0,-45]*16)
        self.assertEqual(options(early, early.timing())[0]["method"], "count_subdivisions")
        outside = take([0,-120]*16)
        feedback = options(outside, outside.timing())[0]
        self.assertEqual(feedback["method"], "count_subdivisions")
        self.assertTrue(all(c["timing"] == "missed" for c in feedback["citations"]))
        isolated = take([0,None]*4 + [0]*24)
        self.assertEqual(options(isolated, isolated.timing())[0]["method"], "isolate_then_add")
