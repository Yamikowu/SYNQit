"""Generate SYNQit's original Phase 0 kick sample (CC0)."""

import math
import struct
import wave
from pathlib import Path

RATE = 44100
DURATION = 0.28
OUTPUT = Path(__file__).resolve().parents[1] / "public/samples/phase0-kick.wav"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

phase = 0.0
samples = []
for index in range(round(RATE * DURATION)):
    time = index / RATE
    frequency = 53 + 125 * math.exp(-time * 36)
    phase += 2 * math.pi * frequency / RATE
    body = math.sin(phase) * math.exp(-time * 17)
    click = math.sin(2 * math.pi * 1500 * time) * math.exp(-time * 170)
    amplitude = max(-1.0, min(1.0, 0.8 * body + 0.12 * click))
    samples.append(round(amplitude * 32767))

with wave.open(str(OUTPUT), "wb") as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(RATE)
    output.writeframes(struct.pack(f"<{len(samples)}h", *samples))

print(OUTPUT)
