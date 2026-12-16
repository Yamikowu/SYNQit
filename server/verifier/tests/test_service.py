"""validate_practice 的單元測試。

只使用人工資料（contracts/examples 與在此修改的變形），驗證的是「檢查工具本身是否正確」，
不是真實模型失敗的證據。
"""
from __future__ import annotations

import copy
import json
import unittest
from pathlib import Path
from typing import Any, cast

from contracts.models import PracticeRequest, ValidationResult
from contracts.validation import validate_contract
from server.verifier.service import validate_practice

EXAMPLES = Path(__file__).resolve().parents[3] / "contracts" / "examples"

ALL_FOCUSES = ["steady_backbeat", "offbeat_hihat", "kick_coordination"]
ALL_DIFFICULTIES = ["beginner", "standard"]


def load(name: str) -> dict[str, Any]:
    return cast(dict[str, Any], json.loads((EXAMPLES / name).read_text(encoding="utf-8")))


def load_manifest() -> list[dict[str, Any]]:
    return cast(list[dict[str, Any]], json.loads((EXAMPLES / "manifest.json").read_text(encoding="utf-8")))


def make_request(**changes: Any) -> PracticeRequest:
    """以範例請求（rock / beginner / 80 BPM / steady_backbeat / 三種鼓）為基礎，覆寫部分欄位。"""
    return cast(PracticeRequest, {**load("practice-request.json"), **changes})


def valid_candidate() -> dict[str, Any]:
    """範例候選：每小節 kick 1、3 拍，snare 2、4 拍，八分音符 hihat。三種 focus 都符合。"""
    return load("planner-candidate.json")


def make_candidate(events: list[tuple[float, str]], bpm: int = 80) -> dict[str, Any]:
    """用 (beat, 樂器) 清單快速組出候選譜。"""
    return {
        "pattern": {
            "version": 1,
            "bpm": bpm,
            "timeSignature": [4, 4],
            "bars": 4,
            "events": [{"beat": beat, "instrumentId": inst, "velocity": 90} for beat, inst in events],
        },
        "explanation": "測試用人工資料",
    }


def every_bar(*events_in_bar: tuple[float, str]) -> list[tuple[float, str]]:
    """把一個小節的事件複製到四個小節。"""
    return [(bar * 4 + beat, inst) for bar in range(4) for beat, inst in events_in_bar]


def find_index(candidate: dict[str, Any], beat: float, instrument: str) -> int:
    for i, event in enumerate(candidate["pattern"]["events"]):
        if event["beat"] == beat and event["instrumentId"] == instrument:
            return i
    raise AssertionError(f"找不到 beat {beat} 的 {instrument}")


class VerifierTestCase(unittest.TestCase):
    def check(self, request: PracticeRequest, candidate: object) -> ValidationResult:
        """執行檢查，並確認回傳值本身符合 ValidationResult Schema。"""
        result = validate_practice(request, candidate)
        validate_contract("ValidationResult", result)
        return result

    def codes(self, result: ValidationResult) -> set[str]:
        return {issue["code"] for issue in result["errors"]}

    def assert_passed(self, result: ValidationResult) -> None:
        self.assertEqual(result, {"passed": True, "errors": []})

    def assert_only_code(self, result: ValidationResult, code: str) -> None:
        self.assertFalse(result["passed"])
        self.assertEqual(self.codes(result), {code})


class FixtureTests(VerifierTestCase):
    """共用範例檔：有效的要通過，無效的要回 manifest 標示的代碼。"""

    def test_valid_example_passes_every_focus_and_difficulty(self) -> None:
        for focus in ALL_FOCUSES:
            for difficulty in ALL_DIFFICULTIES:
                with self.subTest(focus=focus, difficulty=difficulty):
                    request = make_request(focus=focus, difficulty=difficulty)
                    self.assert_passed(self.check(request, valid_candidate()))

    def test_manifest_invalid_candidates_return_expected_code(self) -> None:
        for entry in load_manifest():
            if entry["definition"] != "PlannerCandidate" or "expectedValidationCode" not in entry:
                continue
            with self.subTest(file=entry["file"]):
                request_file = entry.get("requestFile", "practice-request.json")
                request = cast(PracticeRequest, load(request_file))
                result = self.check(request, load(entry["file"]))
                self.assert_only_code(result, entry["expectedValidationCode"])

    def test_schema_errors_point_to_the_bad_field(self) -> None:
        cases = {
            "invalid-out-of-range.json": "/pattern/events/0/beat",
            "invalid-instrument.json": "/pattern/events/0/instrumentId",
        }
        for file, path in cases.items():
            with self.subTest(file=file):
                result = self.check(make_request(), load(file))
                self.assertEqual(len(result["errors"]), 1)
                self.assertEqual(result["errors"][0]["path"], path)


class BpmTests(VerifierTestCase):
    def test_bpm_must_equal_target(self) -> None:
        candidate = valid_candidate()
        candidate["pattern"]["bpm"] = 81
        result = self.check(make_request(), candidate)
        self.assert_only_code(result, "BPM_MISMATCH")
        self.assertEqual(result["errors"][0]["path"], "/pattern/bpm")

    def test_bpm_boundaries_pass_when_equal(self) -> None:
        for bpm in [40, 200]:
            with self.subTest(bpm=bpm):
                candidate = valid_candidate()
                candidate["pattern"]["bpm"] = bpm
                self.assert_passed(self.check(make_request(targetBpm=bpm), candidate))


class OrderAndDuplicateTests(VerifierTestCase):
    def test_beats_out_of_order(self) -> None:
        candidate = valid_candidate()
        events = candidate["pattern"]["events"]
        # 原本 [0] kick 0、[1] hihat 0、[2] hihat 0.5、[3] snare 1 → 把 hihat 0.5 和 snare 1 對調
        events[2], events[3] = events[3], events[2]
        result = self.check(make_request(), candidate)
        self.assert_only_code(result, "EVENTS_NOT_SORTED")
        self.assertEqual(result["errors"][0]["path"], "/pattern/events/3")

    def test_same_beat_instrument_order(self) -> None:
        candidate = valid_candidate()
        events = candidate["pattern"]["events"]
        events[0], events[1] = events[1], events[0]  # beat 0：hihat 排到 kick 前面
        result = self.check(make_request(), candidate)
        self.assert_only_code(result, "EVENTS_NOT_SORTED")
        self.assertEqual(result["errors"][0]["path"], "/pattern/events/1")

    def test_duplicate_points_to_later_event_and_is_not_unsorted(self) -> None:
        candidate = valid_candidate()
        events = candidate["pattern"]["events"]
        events.insert(4, copy.deepcopy(events[3]))  # 在 snare 1 後面再放一個 snare 1
        result = self.check(make_request(), candidate)
        self.assert_only_code(result, "DUPLICATE_EVENT")
        self.assertEqual(result["errors"][0]["path"], "/pattern/events/4")


class DifficultyTests(VerifierTestCase):
    def sixteenth_note_candidate(self) -> dict[str, Any]:
        """在範例中加入一個 beat 0.25 的 hihat（16 分音符）。"""
        candidate = valid_candidate()
        candidate["pattern"]["events"].insert(2, {"beat": 0.25, "instrumentId": "hihat", "velocity": 90})
        return candidate

    def test_beginner_rejects_quarter_beat_grid(self) -> None:
        result = self.check(make_request(difficulty="beginner"), self.sixteenth_note_candidate())
        self.assert_only_code(result, "OFF_DIFFICULTY_GRID")
        self.assertEqual(result["errors"][0]["path"], "/pattern/events/2/beat")

    def test_standard_allows_quarter_beat_grid(self) -> None:
        self.assert_passed(self.check(make_request(difficulty="standard"), self.sixteenth_note_candidate()))

    def test_advanced_can_use_bar_variation_or_syncopation(self) -> None:
        request = make_request(difficulty="advanced")
        repeated = valid_candidate()
        repeated["pattern"]["events"][-1]["velocity"] = 102
        self.assert_only_code(self.check(request, repeated), "ADVANCED_VARIATION_MISSING")
        self.assert_passed(self.check(request, self.sixteenth_note_candidate()))
        syncopated = make_candidate(every_bar(
            (0, "kick"), (0.5, "kick"), (1, "snare"), (2, "kick"), (3, "snare"),
        ))
        self.assert_passed(self.check(request, syncopated))
        hihat_only = every_bar((0.5, "hihat"))
        self.assert_passed(self.check(
            make_request(difficulty="advanced", focus="offbeat_hihat", allowedInstruments=["hihat"]),
            make_candidate([*hihat_only, (15.75, "hihat")]),
        ))

    def three_drums_at_once(self) -> dict[str, Any]:
        """在 beat 0 同時放 kick、snare、hihat。"""
        candidate = valid_candidate()
        candidate["pattern"]["events"].insert(1, {"beat": 0, "instrumentId": "snare", "velocity": 90})
        return candidate

    def test_beginner_allows_at_most_two_drums_per_beat(self) -> None:
        result = self.check(make_request(difficulty="beginner"), self.three_drums_at_once())
        self.assert_only_code(result, "TOO_MANY_SIMULTANEOUS")
        self.assertEqual(result["errors"][0]["path"], "/pattern/events")

    def test_standard_allows_three_drums_per_beat(self) -> None:
        self.assert_passed(self.check(make_request(difficulty="standard"), self.three_drums_at_once()))


class InstrumentTests(VerifierTestCase):
    def test_each_disallowed_event_is_reported(self) -> None:
        request = make_request(allowedInstruments=["snare", "hihat"])
        candidate = valid_candidate()
        result = self.check(request, candidate)
        self.assert_only_code(result, "INSTRUMENT_NOT_ALLOWED")
        kick_paths = {
            f"/pattern/events/{i}/instrumentId"
            for i, event in enumerate(candidate["pattern"]["events"])
            if event["instrumentId"] == "kick"
        }
        self.assertEqual({issue["path"] for issue in result["errors"]}, kick_paths)
        self.assertEqual(len(kick_paths), 8)  # 每小節 2 個 kick × 4 小節

    def test_subset_request_passes_when_pattern_stays_inside(self) -> None:
        request = make_request(allowedInstruments=["snare"])
        candidate = make_candidate(every_bar((1, "snare"), (3, "snare")))
        self.assert_passed(self.check(request, candidate))


class FocusTests(VerifierTestCase):
    def test_steady_backbeat_missing_in_last_bar(self) -> None:
        candidate = valid_candidate()
        del candidate["pattern"]["events"][find_index(candidate, 15, "snare")]
        result = self.check(make_request(focus="steady_backbeat"), candidate)
        self.assert_only_code(result, "FOCUS_REQUIREMENT_MISSING")
        self.assertIn("第 4 小節", result["errors"][0]["message"])
        self.assertNotIn("第 1 小節", result["errors"][0]["message"])

    def test_kick_coordination_needs_both_beats(self) -> None:
        candidate = valid_candidate()
        del candidate["pattern"]["events"][find_index(candidate, 6, "kick")]  # 第 2 小節第 3 拍
        result = self.check(make_request(focus="kick_coordination"), candidate)
        self.assert_only_code(result, "FOCUS_REQUIREMENT_MISSING")
        self.assertIn("第 2 小節", result["errors"][0]["message"])

    def test_offbeat_hihat_one_offbeat_per_bar_is_enough(self) -> None:
        candidate = make_candidate(every_bar((0, "hihat"), (1, "hihat"), (2.5, "hihat"), (3, "hihat")))
        self.assert_passed(self.check(make_request(focus="offbeat_hihat"), candidate))

    def test_offbeat_hihat_fails_when_only_on_downbeats(self) -> None:
        candidate = make_candidate(every_bar((0, "hihat"), (1, "hihat"), (2, "hihat"), (3, "hihat")))
        result = self.check(make_request(focus="offbeat_hihat"), candidate)
        self.assert_only_code(result, "FOCUS_REQUIREMENT_MISSING")
        self.assertEqual(len(result["errors"]), 1)  # 四個小節合併成一則
        for bar in range(1, 5):
            self.assertIn(f"第 {bar} 小節", result["errors"][0]["message"])


class MultipleErrorTests(VerifierTestCase):
    def test_all_errors_are_collected_sorted_and_unique(self) -> None:
        candidate = valid_candidate()
        candidate["pattern"]["bpm"] = 100
        events = candidate["pattern"]["events"]
        events.insert(1, copy.deepcopy(events[0]))  # 重複的 kick 0
        request = make_request(allowedInstruments=["kick", "snare"])  # hihat 不允許
        result = self.check(request, candidate)

        self.assertFalse(result["passed"])
        self.assertTrue({"BPM_MISMATCH", "DUPLICATE_EVENT", "INSTRUMENT_NOT_ALLOWED"} <= self.codes(result))
        keys = [(issue["code"], issue["path"]) for issue in result["errors"]]
        self.assertEqual(keys, sorted(keys))
        self.assertEqual(len(keys), len(set(keys)))


class RobustnessTests(VerifierTestCase):
    def test_garbage_input_returns_schema_invalid_without_crashing(self) -> None:
        nan_beat = valid_candidate()
        nan_beat["pattern"]["events"][0]["beat"] = float("nan")
        bool_velocity = valid_candidate()
        bool_velocity["pattern"]["events"][0]["velocity"] = True
        extra_field = valid_candidate()
        extra_field["confidence"] = 0.9
        garbage: list[object] = [
            None, [], "pattern", 42, {}, object(), {1: 2},
            {"pattern": None, "explanation": "x"},
            nan_beat, bool_velocity, extra_field,
            make_candidate([]),  # 沒有任何事件
        ]
        for value in garbage:
            with self.subTest(value=repr(value)[:60]):
                result = self.check(make_request(), value)
                self.assertEqual(len(result["errors"]), 1)
                self.assertEqual(result["errors"][0]["code"], "SCHEMA_INVALID")

    def test_long_messages_are_truncated(self) -> None:
        candidate = valid_candidate()
        candidate["explanation"] = "很長" * 3000  # 超過 4000 字上限，錯誤訊息會包含整段文字
        result = self.check(make_request(), candidate)
        self.assert_only_code(result, "SCHEMA_INVALID")
        self.assertLessEqual(len(result["errors"][0]["message"]), 2000)

    def test_inputs_are_not_modified(self) -> None:
        for candidate in [valid_candidate(), load("invalid-duplicate.json"), load("invalid-instrument.json")]:
            request = make_request()
            request_before = copy.deepcopy(request)
            candidate_before = copy.deepcopy(candidate)
            self.check(request, candidate)
            self.assertEqual(request, request_before)
            self.assertEqual(candidate, candidate_before)

    def test_same_input_gives_same_result(self) -> None:
        candidate = load("invalid-focus.json")
        self.assertEqual(self.check(make_request(), candidate), self.check(make_request(), candidate))

    def test_invalid_request_is_a_caller_error(self) -> None:
        with self.assertRaises(ValueError):
            validate_practice(make_request(targetBpm=999), valid_candidate())


if __name__ == "__main__":
    unittest.main()
