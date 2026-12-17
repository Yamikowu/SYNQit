"""D 的確定性檢查工具：validate_practice(request, candidate)。

這是期中的「確定性檢查工具」，不是 Verifier Agent：
不呼叫 LLM、不修改輸入、不自動修正候選。規則與數值來源為 contracts/RULES.md。
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Sequence
from typing import Literal, cast

from jsonschema.exceptions import ValidationError

from contracts.models import InstrumentId, PlannerCandidate, PracticeRequest, ValidationIssue, ValidationResult
from contracts.validation import validate_contract

IssueCode = Literal[
    "SCHEMA_INVALID",
    "BPM_MISMATCH",
    "EVENTS_NOT_SORTED",
    "DUPLICATE_EVENT",
    "OFF_DIFFICULTY_GRID",
    "TOO_MANY_SIMULTANEOUS",
    "INSTRUMENT_NOT_ALLOWED",
    "FOCUS_REQUIREMENT_MISSING",
    "ADVANCED_VARIATION_MISSING",
]

# ---- 以下數值對應 contracts/RULES.md；規則變更時以 RULES 為準並同步此處 ----

# 以「格」計算拍點，避免浮點數比較誤差。Schema 已保證 beat 是 0.25 的倍數，
# 所以 1 拍 = 4 格，1 小節（4 拍）= 16 格。
STEPS_PER_BEAT = 4
BEATS_PER_BAR = 4
BARS = 4
STEPS_PER_BAR = STEPS_PER_BEAT * BEATS_PER_BAR

# 同拍排序：kick → snare → hihat
INSTRUMENT_ORDER = {"kick": 0, "snare": 1, "hihat": 2}

# 難度格線（以格為單位）：beginner 0.5 拍 = 2 格；standard 0.25 拍 = 1 格
GRID_STEPS = {"beginner": 2, "standard": 1, "advanced": 1}

# 難度允許同一拍最多幾種不同鼓聲
MAX_SIMULTANEOUS = {"beginner": 2, "standard": 3, "advanced": 3}

# 練習重點：(必要樂器, 小節內拍點, 是否每個拍點都要有)
#   True  = 列出的拍點全部都要有（steady_backbeat、kick_coordination）
#   False = 列出的拍點任一個有就好（offbeat_hihat）
FOCUS_RULES: dict[str, tuple[InstrumentId, tuple[float, ...], bool]] = {
    "steady_backbeat": ("snare", (1, 3), True),
    "kick_coordination": ("kick", (0, 2), True),
    "offbeat_hihat": ("hihat", (0.5, 1.5, 2.5, 3.5), False),
}

# Schema 規定 ValidationIssue.message 最多 2000 字
MAX_MESSAGE_LENGTH = 2000


def validate_practice(request: PracticeRequest, candidate: object) -> ValidationResult:
    """檢查 AI 生成的候選譜是否符合請求與 RULES.md 的硬規則。

    request 應已由 B 驗證；若不符 PracticeRequest Schema，代表呼叫端有錯，拋出 ValueError。
    candidate 可以是任何東西：結構錯誤回 SCHEMA_INVALID，不會拋例外。
    """
    try:
        validate_contract("PracticeRequest", request)
    except ValidationError as err:
        raise ValueError(f"request 不符合 PracticeRequest，應由呼叫端先驗證：{err.message}") from err

    # 階段 A：結構檢查。結構錯誤時無法安全讀取內容，回報第一個錯誤後立即停止。
    try:
        validate_contract("PlannerCandidate", candidate)
    except ValidationError as err:
        issue = _issue("SCHEMA_INVALID", _json_pointer(err.absolute_path), err.message)
        return {"passed": False, "errors": [issue]}

    # 階段 B：語意檢查。全部收集，不在第一個錯誤就停。
    pattern = cast(PlannerCandidate, candidate)["pattern"]
    events = pattern["events"]
    steps = [_to_step(event["beat"]) for event in events]
    instruments = [event["instrumentId"] for event in events]

    issues: list[ValidationIssue] = []
    issues += _check_bpm(pattern["bpm"], request["targetBpm"])
    issues += _check_order_and_duplicates(steps, instruments)
    issues += _check_difficulty_grid(steps, request["difficulty"])
    issues += _check_simultaneous(steps, instruments, request["difficulty"])
    issues += _check_allowed_instruments(instruments, request["allowedInstruments"])
    issues += _check_focus(steps, instruments, request["focus"])
    if request["difficulty"] == "advanced":
        issues += _check_advanced_variation(steps, instruments)

    errors = _dedupe_and_sort(issues)
    if errors:
        return {"passed": False, "errors": errors}
    return {"passed": True, "errors": []}


# ---- 各項規則 ----


def _check_bpm(bpm: int, target_bpm: int) -> list[ValidationIssue]:
    if bpm == target_bpm:
        return []
    return [_issue("BPM_MISMATCH", "/pattern/bpm", f"pattern.bpm 為 {bpm}，但請求的 targetBpm 是 {target_bpm}")]


def _check_order_and_duplicates(steps: list[int], instruments: Sequence[str]) -> list[ValidationIssue]:
    """事件須依 beat 升冪、同拍依 kick/snare/hihat 排序；同拍同樂器不得重複。"""
    issues: list[ValidationIssue] = []
    seen: set[tuple[int, str]] = set()
    for i, (step, instrument) in enumerate(zip(steps, instruments)):
        if i > 0:
            current = (step, INSTRUMENT_ORDER[instrument])
            previous = (steps[i - 1], INSTRUMENT_ORDER[instruments[i - 1]])
            # 相等代表重複，交給 DUPLICATE_EVENT，不算排序錯誤
            if current < previous:
                issues.append(_issue(
                    "EVENTS_NOT_SORTED",
                    f"/pattern/events/{i}",
                    f"第 {i} 筆事件（{_describe(step)} {instrument}）排在前一筆"
                    f"（{_describe(steps[i - 1])} {instruments[i - 1]}）之後，順序錯誤",
                ))
        if (step, instrument) in seen:
            issues.append(_issue(
                "DUPLICATE_EVENT",
                f"/pattern/events/{i}",
                f"第 {i} 筆事件與前面的事件重複：{_describe(step)} 已有 {instrument}",
            ))
        seen.add((step, instrument))
    return issues


def _check_difficulty_grid(steps: list[int], difficulty: str) -> list[ValidationIssue]:
    grid = GRID_STEPS[difficulty]
    return [
        _issue(
            "OFF_DIFFICULTY_GRID",
            f"/pattern/events/{i}/beat",
            f"{_describe(step)} 不在 {difficulty} 允許的格線上（須為 {grid / STEPS_PER_BEAT:g} 拍的倍數）",
        )
        for i, step in enumerate(steps)
        if step % grid != 0
    ]


def _check_simultaneous(steps: list[int], instruments: Sequence[str], difficulty: str) -> list[ValidationIssue]:
    """同一拍的不同鼓聲數不得超過難度上限。所有超標拍點合併成一則錯誤。"""
    limit = MAX_SIMULTANEOUS[difficulty]
    by_step = _instruments_by_step(steps, instruments)
    over = [step for step in sorted(by_step) if len(by_step[step]) > limit]
    if not over:
        return []
    details = "、".join(f"{_describe(step)} 有 {len(by_step[step])} 種" for step in over)
    return [_issue(
        "TOO_MANY_SIMULTANEOUS",
        "/pattern/events",
        f"{difficulty} 同一拍最多 {limit} 種鼓聲，但 {details}",
    )]


def _check_allowed_instruments(instruments: Sequence[str], allowed: Sequence[str]) -> list[ValidationIssue]:
    return [
        _issue(
            "INSTRUMENT_NOT_ALLOWED",
            f"/pattern/events/{i}/instrumentId",
            f"第 {i} 筆事件使用 {instrument}，但請求只允許 {', '.join(allowed)}",
        )
        for i, instrument in enumerate(instruments)
        if instrument not in allowed
    ]


def _check_focus(steps: list[int], instruments: Sequence[str], focus: str) -> list[ValidationIssue]:
    """每個小節都要達成練習重點。所有未達成的小節合併成一則錯誤。"""
    required_instrument, beats_in_bar, all_required = FOCUS_RULES[focus]
    by_step = _instruments_by_step(steps, instruments)
    failures: list[str] = []
    for bar in range(BARS):
        targets = [bar * STEPS_PER_BAR + _to_step(beat) for beat in beats_in_bar]
        missing = [step for step in targets if required_instrument not in by_step.get(step, set())]
        failed = bool(missing) if all_required else len(missing) == len(targets)
        if failed:
            where = "、".join(_describe(step) for step in missing)
            rule = "缺少" if all_required else "以下位置全都沒有"
            failures.append(f"第 {bar + 1} 小節{rule} {required_instrument}：{where}")
    if not failures:
        return []
    return [_issue(
        "FOCUS_REQUIREMENT_MISSING",
        "/pattern/events",
        f"未達成練習重點 {focus}。" + "；".join(failures),
    )]


def fill_required_hits(request: PracticeRequest, candidate: PlannerCandidate) -> PlannerCandidate | None:
    """Build a new candidate for a schema-valid chart rejected only for missing focus hits."""
    drum, offsets, all_required = FOCUS_RULES[request["focus"]]
    if drum not in request["allowedInstruments"]:
        return None
    pattern = candidate["pattern"]
    events = pattern["events"].copy()
    occupied = _instruments_by_step(
        [_to_step(event["beat"]) for event in events], [event["instrumentId"] for event in events],
    )
    limit = MAX_SIMULTANEOUS[request["difficulty"]]
    for bar in range(BARS):
        targets = [bar * STEPS_PER_BAR + _to_step(offset) for offset in offsets]
        missing = [step for step in targets if drum not in occupied.get(step, set())]
        if not all_required:
            if len(missing) < len(targets):
                continue
            missing = [step for step in missing if len(occupied.get(step, set())) < limit][:1]
            if not missing:
                return None
        for step in missing:
            if len(occupied.get(step, set())) >= limit:
                return None
            events.append({"beat": step / STEPS_PER_BEAT, "instrumentId": drum, "velocity": 80})
    if len(events) == len(pattern["events"]) or len(events) > 192:
        return None
    events.sort(key=lambda event: (event["beat"], INSTRUMENT_ORDER[event["instrumentId"]]))
    return {**candidate, "pattern": {**pattern, "events": events}}


# ---- 共用小工具 ----


def _check_advanced_variation(steps: list[int], instruments: Sequence[str]) -> list[ValidationIssue]:
    bars: list[set[tuple[int, str]]] = [set() for _ in range(BARS)]
    syncopations = 0
    for step, instrument in zip(steps, instruments):
        bar, offset = divmod(step, STEPS_PER_BAR)
        bars[bar].add((offset, instrument))
        if instrument in ("kick", "snare") and offset % STEPS_PER_BEAT:
            syncopations += 1
    if syncopations >= 2 or any(bar != bars[0] for bar in bars[1:]):
        return []
    return [_issue("ADVANCED_VARIATION_MISSING", "/pattern/events",
                   "進階譜需要至少兩個落在非整拍的大鼓或小鼓拍點，或有小節在拍點或鼓件配置上出現變化。")]


# (bar, sixteenth step, preferred drum) for a short syncopation or turnaround.
_VARIATIONS: dict[str, list[tuple[int, int, InstrumentId]]] = {
    "rock": [(1, 7, "kick"), (3, 15, "kick")],
    "funk": [(0, 3, "kick"), (1, 9, "hihat"), (2, 11, "kick"), (3, 13, "snare")],
    "hiphop": [(1, 10, "kick"), (3, 14, "snare")],
}


def add_groove_variation(request: PracticeRequest, candidate: PlannerCandidate) -> PlannerCandidate | None:
    """Add syncopations on the requested grid while preserving every source hit."""
    pattern = candidate["pattern"]
    events = pattern["events"].copy()
    placements = _VARIATIONS[request["style"]]
    if len(events) + len(placements) > 192:
        return None
    occupied = _instruments_by_step([_to_step(e["beat"]) for e in events], [e["instrumentId"] for e in events])
    grid = GRID_STEPS[request["difficulty"]]
    placements_text = []
    labels = {"kick": "大鼓", "snare": "小鼓", "hihat": "踩鈸"}
    for bar, preferred, preferred_drum in placements:
        drums = sorted(request["allowedInstruments"], key=lambda drum: drum != preferred_drum)
        steps = sorted((step for step in range(grid, STEPS_PER_BAR, grid) if step % STEPS_PER_BEAT),
                       key=lambda step: abs(step - preferred))
        placement = next(((bar * STEPS_PER_BAR + step, drum) for drum in drums for step in steps
                          if drum not in occupied.get(bar * STEPS_PER_BAR + step, set())
                          and len(occupied.get(bar * STEPS_PER_BAR + step, set())) < MAX_SIMULTANEOUS[request["difficulty"]]), None)
        if placement is None:
            return None
        position, instrument = placement
        events.append({"beat": position / STEPS_PER_BEAT, "instrumentId": instrument, "velocity": 80})
        placements_text.append(f"第 {bar + 1} 小節的{labels[instrument]}")
    events.sort(key=lambda event: (event["beat"], INSTRUMENT_ORDER[event["instrumentId"]]))
    return {**candidate, "pattern": {**pattern, "events": events},
            "explanation": f'{pattern["bpm"]} BPM，非整拍變化包含{"、".join(placements_text)}。'}


def _to_step(beat: float) -> int:
    """把拍點換成整數格數，例如 beat 1.5 → 第 6 格。"""
    return round(beat * STEPS_PER_BEAT)


def _describe(step: int) -> str:
    """產生人看得懂的位置，例如 beat 9（第 3 小節第 2 拍）。beat 從 0 起算，小節與拍從 1 起算。"""
    beat = step / STEPS_PER_BEAT
    bar, beat_in_bar = divmod(beat, BEATS_PER_BAR)
    return f"beat {beat:g}（第 {int(bar) + 1} 小節第 {beat_in_bar + 1:g} 拍）"


def _instruments_by_step(steps: list[int], instruments: Sequence[str]) -> dict[int, set[str]]:
    result: dict[int, set[str]] = defaultdict(set)
    for step, instrument in zip(steps, instruments):
        result[step].add(instrument)
    return result


def _issue(code: IssueCode, path: str, message: str) -> ValidationIssue:
    if len(message) > MAX_MESSAGE_LENGTH:
        message = message[: MAX_MESSAGE_LENGTH - 1] + "…"
    return {"code": code, "path": path, "message": message}


def _json_pointer(parts: Iterable[str | int]) -> str:
    """把 jsonschema 的錯誤位置轉成 JSON Pointer，例如 ['pattern', 'events', 0] → /pattern/events/0。"""
    return "".join("/" + str(part).replace("~", "~0").replace("/", "~1") for part in parts)


def _dedupe_and_sort(issues: list[ValidationIssue]) -> list[ValidationIssue]:
    """依 (code, path) 去重並排序，讓同樣輸入永遠得到同樣結果。"""
    unique: dict[tuple[str, str], ValidationIssue] = {}
    for issue in issues:
        unique.setdefault((issue["code"], issue["path"]), issue)
    return [unique[key] for key in sorted(unique)]
