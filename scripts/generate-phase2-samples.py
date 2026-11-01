"""Generate original SYNQit snare and hi-hat samples (CC0)."""

import math
import random
import struct
import wave
from pathlib import Path

RATE = 44100
OUTPUT = Path(__file__).resolve().parents[1] / "public/samples"
OUTPUT.mkdir(parents=True, exist_ok=True)


def write(name: str, values: list[float]) -> None:
    samples = [round(max(-1, min(1, value)) * 32767) for value in values]
    with wave.open(str(OUTPUT / name), "wb") as target:
        target.setnchannels(1)
        target.setsampwidth(2)
        target.setframerate(RATE)
        target.writeframes(struct.pack(f"<{len(samples)}h", *samples))


randomizer = random.Random(2026)
snare = []
hat = []
for index in range(round(RATE * 0.24)):
    time = index / RATE
    noise = randomizer.uniform(-1, 1)
    snare.append(0.52 * noise * math.exp(-time * 22) + 0.26 * math.sin(2 * math.pi * 185 * time) * math.exp(-time * 28))
    hat.append(0.48 * (noise - math.sin(2 * math.pi * 1200 * time) * 0.15) * math.exp(-time * 42))

write("phase2-snare.wav", snare)
write("phase2-hat.wav", hat)
