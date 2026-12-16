"""Rule examples and invariants for deterministic performance scoring."""
from __future__ import annotations

import copy
import json
import unittest
from pathlib import Path
from typing import cast

from contracts.models import PerformanceEvent, PracticePattern, ScoreRequest
from server.scoring.service import score_performance, validate_score_request

ROOT = Path(__file__).resolve().parents[2]


class ScoringTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = cast(ScoreRequest, json.loads((ROOT / "contracts/examples/score-request.json").read_text()))
        self.pattern: PracticePattern = {"version": 1, "bpm": 60, "bars": 4, "timeSignature": [4, 4],
            "events": [{"beat": 1, "instrumentId": "kick", "velocity": 100},
                       {"beat": 2, "instrumentId": "kick", "velocity": 100}]}

    def test_existing_fixture_and_input_immutability(self) -> None:
        original = copy.deepcopy(self.request)
        expected = json.loads((ROOT / "contracts/examples/score-result.json").read_text())
        result = score_performance(self.request["pattern"], self.request["performance"], self.request["options"])
        self.assertEqual(result, expected)
        self.assertEqual(self.request, original)

    def test_empty_and_all_outside_window(self) -> None:
        for performance in ([], [{"instrumentId": "snare", "timeMs": 1000}],
                            [{"instrumentId": "kick", "timeMs": 10 ** 400}]):
            result = score_performance(self.pattern, cast(list[PerformanceEvent], performance), {"hitWindowMs": 100})
            self.assertEqual(result["missedPatternEventIndices"], [0, 1])
            self.assertEqual(result["extraCount"], len(performance))
            self.assertIsNone(result["meanAbsoluteOffsetMs"])
            self.assertEqual(result["accuracy"], 0)

    def test_unsorted_performance_keeps_original_indices(self) -> None:
        performance: list[PerformanceEvent] = [{"instrumentId": "kick", "timeMs": 2020},
                                               {"instrumentId": "kick", "timeMs": 980}]
        result = score_performance(self.pattern, performance, {"hitWindowMs": 100})
        self.assertEqual(result["matches"], [
            {"patternEventIndex": 0, "performanceEventIndex": 1, "offsetMs": -20},
            {"patternEventIndex": 1, "performanceEventIndex": 0, "offsetMs": 20}])

    def test_duplicate_hit_and_performance_index_tiebreak(self) -> None:
        result = score_performance(self.pattern, [{"instrumentId": "kick", "timeMs": 1000}] * 2,
                                   {"hitWindowMs": 100})
        self.assertEqual(result["matches"][0]["performanceEventIndex"], 0)
        self.assertEqual(result["extraPerformanceEventIndices"], [1])
        self.assertEqual(result["missedPatternEventIndices"], [1])

    def test_pattern_index_tiebreak_and_greedy_selection(self) -> None:
        self.pattern["events"][1]["beat"] = 1.25
        result = score_performance(self.pattern, [{"instrumentId": "kick", "timeMs": 1125}], {"hitWindowMs": 250})
        self.assertEqual(result["matches"][0]["patternEventIndex"], 0)
        # Greedy chooses the closest pair first, even if this prevents a global two-hit matching.
        result = score_performance(self.pattern, [{"instrumentId": "kick", "timeMs": 1110},
                                                 {"instrumentId": "kick", "timeMs": 800}], {"hitWindowMs": 250})
        self.assertEqual(result["hitCount"], 1)
        self.assertEqual(result["matches"][0]["performanceEventIndex"], 0)

    def test_window_boundaries(self) -> None:
        for offset, expected in ((-100, 1), (100, 1), (-100.001, 0), (100.001, 0)):
            with self.subTest(offset=offset):
                result = score_performance(self.pattern, [{"instrumentId": "kick", "timeMs": 1000 + offset}],
                                           {"hitWindowMs": 100})
                self.assertEqual(result["hitCount"], expected)

    def test_invalid_order_and_duplicates_are_rejected_without_mutation(self) -> None:
        for events in (list(reversed(self.request["pattern"]["events"])),
                       [self.request["pattern"]["events"][0]] * 2):
            request = copy.deepcopy(self.request)
            request["pattern"]["events"] = events
            before = copy.deepcopy(request)
            with self.assertRaises(ValueError):
                validate_score_request(request)
            self.assertEqual(request, before)
