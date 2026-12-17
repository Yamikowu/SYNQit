"""Derive coaching choices from the same target indices and timing labels used by scoring."""
from __future__ import annotations

from collections import Counter
from statistics import median
from typing import TYPE_CHECKING, Literal

from contracts.models import AttemptTiming, InstrumentId, CoachingMethod, DrillCitation, PracticeFeedback

if TYPE_CHECKING:
    from server.practice_store import StoredAttempt

NAMES = {"kick": "大鼓", "snare": "小鼓", "hihat": "踩鈸"}
TIPS: dict[CoachingMethod, str] = {
    "isolate_then_add": "先單獨打標出的鼓件，跟著節拍器把這幾個拍點打穩，再加回其他鼓件。",
    "count_subdivisions": "跟著節拍器數「1、和、2、和」，讓反拍落在相鄰兩聲的中間。",
    "play_with_click": "跟著節拍器循環練習標出的片段，專注把每一下放在譜面指定的位置。",
    "repeat_and_check": "照原譜再打一輪，打完比較標出的拍點，確認這些位置是否更穩定。",
}


def offbeat_choice(attempt: StoredAttempt, timing: AttemptTiming, drum: str) -> PracticeFeedback | None:
    """Allow an unambiguous half-beat comparison even outside the score's pairing window."""
    rows = timing["events"]
    targets = {row["beat"]: i for i, row in enumerate(rows) if row["instrumentId"] == drum}
    if len(targets) < 8 or any(beat % 1 != .5 for beat in targets):
        return None
    pulse = [r for r in rows if r["beat"] % 1 == 0]
    if not pulse or sum(r["timing"] == "on_time" for r in pulse) < .75 * len(pulse):
        return None
    beat_ms = 60000 / attempt.request["pattern"]["bpm"]
    offsets: dict[float, float] = {}
    for hit in attempt.request["performance"]:
        if hit["instrumentId"] != drum:
            continue
        if hit["timeMs"] >= beat_ms * 16:
            return None
        beat = int(hit["timeMs"] / beat_ms) + .5
        offset = hit["timeMs"] - beat * beat_ms
        if beat not in targets or beat in offsets or abs(offset) >= beat_ms / 2:
            return None
        offsets[beat] = offset
    for sign, side in ((-1, "早"), (1, "晚")):
        affected = sorted(b for b, offset in offsets.items() if sign * offset > timing["onTimeWindowMs"])
        if len(affected) < .75 * len(targets):
            continue
        bar_values = [[v for b, v in offsets.items() if int(b // 4) == bar] for bar in range(4)]
        drift = False
        if all(len(v) >= 2 for v in bar_values):
            medians = [sign * median(v) for v in bar_values]
            drift = medians[-1] - medians[0] > 2 * timing["onTimeWindowMs"] and medians == sorted(medians)
        observation = f"依同鼓件敲擊時間對照，{NAMES[drum]}的 {len(targets)} 個反拍有 {len(affected)} 下偏{side}。"
        if drift:
            observation += f"各小節中位數顯示越到後面越{side}。"
        picks = [targets[next(b for b in affected if int(b // 4) == bar)] for bar in sorted({int(b // 4) for b in affected})]
        return {"rulesVersion": "coach-v1", "method": "count_subdivisions", "observation": observation,
                "tip": TIPS["count_subdivisions"], "citations": [{"eventIndex": i, "timing": rows[i]["timing"]} for i in picks]}
    return None


def primary_options(attempt: StoredAttempt, timing: AttemptTiming) -> list[PracticeFeedback]:
    events = timing["events"]
    bars = [[i for i, e in enumerate(events) if int(e["beat"] // 4) == bar] for bar in range(4)]

    def choice(method: CoachingMethod, observation: str, indices: list[int], tip: str = "") -> PracticeFeedback:
        citations: list[DrillCitation] = [{"eventIndex": i, "timing": events[i]["timing"]} for i in indices[:4]]
        return {"rulesVersion": "coach-v1", "method": method, "observation": observation,
                "tip": tip or TIPS[method], "citations": citations}

    if not attempt.result["performedCount"]:
        return [choice("repeat_and_check", "這次沒有收到敲擊。", [0], "先確認輸入裝置，再敲一下確認有反應。")]
    empty = [b for b, indices in enumerate(bars) if indices and all(events[i]["timing"] == "missed" for i in indices)]
    beat_ms = 60000 / attempt.request["pattern"]["bpm"]
    strikes = sorted(attempt.request["performance"], key=lambda hit: hit["timeMs"])
    for bar in empty or range(4):
        indices = bars[bar]
        actual = [h for h in strikes if bar * 4 * beat_ms <= h["timeMs"] < (bar + 1) * 4 * beat_ms]
        if len(indices) < 4:
            continue
        if empty == [bar] and 0 < len(actual) <= len(indices) / 2:
            drums = "、".join(f"{NAMES[d]} {n} 下" for d, n in Counter(h["instrumentId"] for h in actual).items())
            first = events[indices[0]]
            return [choice("play_with_click",
                           f"第 {bar+1} 小節譜上有 {len(indices)} 下，收到{drums}，這一小節沒有配對成功。",
                           indices[:1], f"先聽倒數，從第 {bar+1} 小節第 {first['beat']%4+1:g} 拍的{NAMES[first['instrumentId']]}進來，再接回整句。")]
        rows = [events[i] for i in indices]
        if (len(rows) != len(actual) or len({e["beat"] for e in rows}) != len(rows)
                or len({e["instrumentId"] for e in rows}) < 2
                or any(e["instrumentId"] != h["instrumentId"] for e, h in zip(rows, actual))):
            continue
        offsets = [h["timeMs"] - e["beat"] * beat_ms for e, h in zip(rows, actual)]
        if max(map(abs, offsets)) >= .6 * beat_ms:
            continue
        for sign, side in ((1, "晚"), (-1, "早")):
            deviating = [i for i, delta in zip(indices, offsets) if sign * delta > timing["onTimeWindowMs"]]
            if len(deviating) < .75 * len(rows):
                continue
            direction = "提早準備出手" if sign == 1 else "等到點聲再出手"
            return [choice("play_with_click", f"第 {bar+1} 小節的 {len(rows)} 下鼓件順序與原譜一致。"
                           f"依順序對照，有 {len(deviating)} 下偏{side}，整句時間差中位數約{side} {abs(median(offsets)):.0f} ms。",
                           deviating, f"循環第 {bar+1} 小節，保留原來的鼓件順序。先讓第一下{NAMES[rows[0]['instrumentId']]}對齊原譜拍點，{direction}，再接後面的鼓點。")]
    if empty:
        label = "、".join(str(b + 1) for b in empty)
        consecutive = 1
        while empty[0] + consecutive in empty:
            consecutive += 1
        length = 4 if consecutive == 4 else 2 if consecutive >= 2 else 1
        cited = [bars[b][0] for b in empty[:length]]
        return [choice("play_with_click", f"第 {label} 小節的目標鼓點全部沒有配對。", cited,
                       f"先確認這段有打完整，再維持原速從第 {empty[0]+1} 小節開始練。")]
    candidates = []
    for drum, name in NAMES.items():
        unambiguous = offbeat_choice(attempt, timing, drum)
        if unambiguous:
            candidates.append(unambiguous)
            continue
        for direction, label in (("early", "早"), ("late", "晚")):
            off = [i for i, e in enumerate(events) if e["instrumentId"] == drum and e["beat"] % 1 == 0.5]
            errors = [i for i in off if events[i]["timing"] == direction]
            pulse = [e for e in events if e["beat"] % 1 == 0]
            if len(errors) >= 2 and len(errors) >= .75 * len(off) and pulse and sum(e["timing"] == "on_time" for e in pulse) >= .75 * len(pulse):
                candidates.append(choice("count_subdivisions", f"{name}的 {len(off)} 個反拍中有 {len(errors)} 下偏{label}。", errors))
    for b, indices in enumerate(bars):
        for drum, name in NAMES.items():
            misses = [i for i in indices if events[i]["instrumentId"] == drum and events[i]["timing"] == "missed"]
            others = [events[i] for i in indices if events[i]["instrumentId"] != drum]
            if len(misses) >= 2 and others and sum(e["timing"] == "on_time" for e in others) >= .75 * len(others):
                candidates.append(choice("isolate_then_add", f"第 {b+1} 小節的{name}有 {len(misses)} 下沒配對。", misses))
    if candidates:
        return candidates[:4]
    problems = [i for i, e in enumerate(events) if e["timing"] != "on_time"]
    if problems:
        i = problems[0]
        event = events[i]
        label = {"missed": "沒配對", "early": "偏早", "late": "偏晚"}[event["timing"]]
        return [choice("play_with_click", f"第 {int(event['beat']//4)+1} 小節第 {event['beat']%4+1:g} 拍的{NAMES[event['instrumentId']]}{label}。", problems)]
    extra = attempt.result["extraCount"]
    observation = "所有目標鼓點都在準時範圍內。" + (f"另外有 {extra} 下敲擊沒有配對。" if extra else "")
    return [choice("repeat_and_check", observation, [0])]


def options(attempt: StoredAttempt, timing: AttemptTiming) -> list[PracticeFeedback]:
    choices = primary_options(attempt, timing)
    if not attempt.result["performedCount"]:
        return choices
    events = timing["events"]
    start, length, _ = practice_scope(choices[0], timing)
    # Compare per-instrument error rates within the diagnosed passage, not raw hit density.
    candidates: list[tuple[float, int, PracticeFeedback]] = []
    for bar in range(start // 4, (start + length) // 4):
        rows = [i for i, e in enumerate(events) if int(e["beat"] // 4) == bar]
        if len({events[i]["instrumentId"] for i in rows}) < 2:
            continue
        for drum, name in NAMES.items():
            targets = [i for i in rows if events[i]["instrumentId"] == drum]
            errors = [i for i in targets if events[i]["timing"] != "on_time"]
            if len(errors) < 2 or len(errors) * 2 < len(targets):
                continue
            if any(c["method"] == "isolate_then_add" and c["citations"][0]["eventIndex"] in targets for c in choices):
                continue
            beat_labels = "、".join(f"{events[i]['beat'] % 4 + 1:g}" for i in targets)
            feedback: PracticeFeedback = {
                "rulesVersion": "coach-v1", "method": "isolate_then_add",
                "observation": f"第 {bar + 1} 小節的{name}有 {len(targets)} 下，其中 {len(errors)} 下未配對或超出準時範圍。",
                "tip": f"先只練第 {bar + 1} 小節的{name}，跟著節拍器在第 {beat_labels} 拍敲擊。打穩後再加回其他鼓件。",
                "citations": [{"eventIndex": i, "timing": events[i]["timing"]} for i in errors[:4]],
            }
            candidates.append((len(errors) / len(targets), len(errors), feedback))
    candidates.sort(key=lambda row: (row[0], row[1]), reverse=True)
    return (choices + [candidate for _, _, candidate in candidates])[:4]


def measured_groups(attempt: StoredAttempt, timing: AttemptTiming) -> list[dict[str, object]]:
    groups: dict[tuple[int, str], Counter[str]] = {}
    for event in timing["events"]:
        counts = groups.setdefault((int(event["beat"] // 4), event["instrumentId"]), Counter())
        counts[event["timing"]] += 1
        counts["target"] += 1
        counts["matched"] += event["timing"] != "missed"
    bar_ms = 4 * 60000 / attempt.request["pattern"]["bpm"]
    for i in attempt.result["extraPerformanceEventIndices"]:
        hit = attempt.request["performance"][i]
        # The API also accepts extra strikes beyond the end of the chart.
        bar = int(hit["timeMs"] / bar_ms) if hit["timeMs"] < 4 * bar_ms else 4
        groups.setdefault((bar, hit["instrumentId"]), Counter())["extra"] += 1
    return [{"bar": bar+1 if bar < 4 else None, "drum": drum, **{k: counts[k] for k in
             ("target", "matched", "on_time", "early", "late", "missed", "extra")}} for (bar, drum),counts in sorted(groups.items())]


def practice_scope(feedback: PracticeFeedback, timing: AttemptTiming) -> tuple[int, Literal[4, 8, 16], InstrumentId | None]:
    rows = [timing["events"][c["eventIndex"]] for c in feedback["citations"]]
    bars = sorted({int(row["beat"] // 4) for row in rows})
    if feedback["method"] == "repeat_and_check":
        return 0, 16, None
    start = bars[0] * 4
    span = bars[-1] - bars[0] + 1
    length: Literal[4, 8, 16] = 4 if span == 1 else 8 if span == 2 else 16
    if length == 16:
        start = 0
    drum = rows[0]["instrumentId"] if feedback["method"] in ("count_subdivisions", "isolate_then_add") else None
    return start, length, drum
