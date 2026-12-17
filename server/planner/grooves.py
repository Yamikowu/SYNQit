"""Original four-bar grooves. Offsets are quarter-note beats within a bar."""
from __future__ import annotations

import re

from contracts.models import Difficulty, Style

# Kick phrases A and B, recurring hi-hat figure, phrase form, and teaching cue.
GROOVES = {
    "rock": {
        "beginner": ("0 2", "0 2 3.5", "0 1 2 3", "AAAB", "Keep the snare backbeat steady through the last kick pickup."),
        "standard": ("0 1.5 2", "0 2 2.75", "0 .5 1 1.5 2 2.5 3 3.5", "ABAB", "Keep even eighths over the answering kick."),
        "advanced": ("0 .75 2 2.5", "0 1.75 2 3.25", "0 .5 1 1.5 2 2.5 3 3.75", "AABA", "Return to the opening phrase after a displaced kick."),
    },
    "funk": {
        "beginner": ("0 2.5", "0 1.5 2.5", ".5 1.5 2.5 3.5", "AABA", "Count the offbeat hats while keeping the snare stable."),
        "standard": ("0 1.75 2.5", "0 .75 2.5 3.75", ".5 1 1.5 2.5 3.5", "ABAB", "Answer the accented hat with a short kick pickup."),
        "advanced": ("0 .75 2.5 3.25", "0 1.25 2.75 3.5", ".25 .5 1.5 2.25 2.5 3.5", "AAAB", "Keep a two-beat motif audible through the fourth-bar answer."),
    },
    "hiphop": {
        "beginner": ("0 2", "0 2.5", "0 .5 1.5 2 3.5", "AAAB", "Leave space after the snare; keep the eighths straight."),
        "standard": ("0 .75 2", "0 2 2.75", "0 .5 1 2 2.5 3.5", "AABA", "Play the kick double cleanly against sparse hats."),
        "advanced": ("0 .75 2.25", "0 1.75 2.25 3.75", "0 .5 1.25 2 2.5 3.5", "ABAB", "Resolve the last sixteenth pickup onto the next downbeat."),
    },
}


def reference(style: Style, difficulty: Difficulty) -> str:
    a, b, hats, form, cue = GROOVES[style][difficulty]
    return (f"Original {style}/{difficulty} four-bar example: form {form}; per-bar beat offsets start at 0. "
            f"Kick A=[{a}], B=[{b}]; snare on 1 and 3; hats=[{hats}]. Accent the first kick and "
            f"snare backbeats; play intervening hats softer. {cue} Adapt the motif to the requested drums and focus.")


def chat_reference(text: str, style: Style, difficulty: Difficulty) -> str:
    styles: dict[Style, str] = {"funk": r"funk|放克", "hiphop": r"hip[ -]?hop|嘻哈", "rock": r"rock|搖滾"}
    for value, pattern in styles.items():
        if re.search(pattern, text, re.I):
            style = value
            break
    if re.search("進階|難一點|高難度|挑戰|advanced", text, re.I):
        difficulty = "advanced"
    elif re.search("初學|入門|初階|beginner", text, re.I):
        difficulty = "beginner"
    elif re.search("標準|中階|standard", text, re.I):
        difficulty = "standard"
    return reference(style, difficulty)
