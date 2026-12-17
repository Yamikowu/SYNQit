# Final verification / 期末驗證

2026-12-16 · SYNQit · Contract v2

## Three System 1 → System 2 cases

| Case | Before | After |
| --- | --- | --- |
| V1-01 · Invalid drum event | The historical model candidate for beginner offbeat hi-hat contained values outside the pattern schema. | The real stdio MCP server returned `SCHEMA_INVALID`. Generation only publishes a playable pattern after the same verifier passes. Schema-invalid inputs stay rejected. |
| V1-02 · Missing backbeats | Five consecutive live chat candidates omitted required backbeat snare notes. The public replay removes snare at beats 3, 7, 11 and 15 from a public fixture. | MCP returned `FOCUS_REQUIREMENT_MISSING` for the controlled input. The generation API added four notes, and a second MCP call independently accepted the result. The browser replay then auditioned and followed the repaired chart. |
| V1-03 · Fabricated timing citation | A controlled Tutor reply claimed four late hits on a take with zero. | Verifier queried the actual attempt over MCP and the Host rejected the false citation. A corrected proposal returned HTTP 200. Repeating the fabrication returned HTTP 422 with the score left intact. |

V1-01 replays an archived model output. V1-02 uses a controlled public replay of an observed failure. V1-03 uses injected model responses and the real Host, SQLite and MCP processes. These cases measure whether the system catches and handles the faults. Learner improvement requires repeated human takes under the same conditions. [Machine-readable results](system2-results.json)

```sh
python -m evaluation.verify_practice
python -m unittest discover -s server -t .
python -m mypy
npm run contracts:check
npm test
npm run build
```

The replay creates a fresh evidence directory under `evaluation/records/`. The backbeat case writes `V1-02-backbeat-before.json`, `V1-02-backbeat-response.json`, and `V1-02-backbeat-after.json`. V1-03 evidence includes each role's MCP response and the Host's decision.

## Actual practice paths / 實際操作

- **Live OpenRouter generation.** Three generic prompts passed in sequence. The final request changed 80 to 70 BPM and preserved all 32 events from the preceding chart. A separate synthetic-score request returned approved OpenRouter advice.
- **Original 90 BPM take, local Qwen3.5 9B.** One replay used the same stored take and real MCP tools. On the second round, Tutor selected the first bar's hi-hat at 90 BPM, citing all six missed events. Verifier approved and the Host passed the proposal. The resulting chart loops that bar's hi-hat for four bars. The original timestamps and database remained local.
- **Chrome walkthrough.** A controlled missing-backbeat model reply exercised the UI through four-note repair, Web Audio audition, keyboard capture, FastAPI scoring, stdio MCP advice, applying the next chart, and reloading the saved history. Keystrokes were scripted. One such run captured 12 strikes.
- **Advice to a new exercise.** The UI regression imports a three-note MIDI chart at 100 BPM, scores it, and opens editable text feedback with that exact score reference. It then generates and scores a 70 BPM exercise, derives a 60 BPM exercise from that score and returns to the original 100 BPM chart and three-note result. The UI uses controlled model responses. A separate live OpenRouter check used a synthetic reference chart and returned a validated 80 BPM hi-hat exercise with 16 events.
- **Software checks.** The three MCP cases were replayed after the follow-up change. 140 frontend tests and 158 Python tests passed. Shared contracts, mypy and the production build passed. An earlier clean copy with freshly installed dependencies also built successfully and passed 28 generation and API tests. The physical Pad and external MIDI audio path require device testing. No learning gain or hardware latency was measured.

Use Practice → **用 AI 建立節奏** to try the live generation path. For keyboard practice select **鍵盤** after enabling audio. If **綁定與聲音** has no keys configured, the default keys are F, J and K. The fixture launch in the [README](../../../README.md) provides an offline walkthrough.

## MCP performance / MCP 效能

The Host now retrieves summary counts and per-hit timing together. One full Tutor and Verifier round uses two evidence tool calls instead of four. Verifier still queries the saved take independently after the proposal. Run `python -m evaluation.benchmark_mcp` to compare both tool paths locally. [Measurement and model evaluation](../../../evaluation/README.md#mcp-查詢效能)
