# SYNQit — Evidence Index

Snapshot: 2026-11-01. Paths below are repository-relative. No source record was rewritten.

## Slide evidence

### 1. SYNQit: AI Drum Practice
- `docs/team/SCOPE.md`

### 2. Target Users and Practice Needs
- `docs/team/SCOPE.md`
- `contracts/RULES.md`

### 3. Scope and Evaluation Metrics
- `docs/school/verification/VERIFICATION_LOG.md`
- `contracts/RULES.md`
- `evaluation/records/a3b21ece351c4f74b133bb382d5d5934/outcome.json`
- `evaluation/records/a5c776a315d844feb38ab89889e225c7/outcome.json`

### 4. Current System 1 Pipeline
- `server/api/chat.py`
- `docs/development/b-server/CONVERSATION.md`

### 5. Prototype Demonstration
- `docs/development/b-server/evidence/conversation-acceptance.json`
- `docs/development/b-server/evidence/chat-acceptance.json`

### 6. Failure 1: Invalid Numeric Output
- `docs/school/verification/VERIFICATION_LOG.md`
- `evaluation/records/raw_20261029T071354Z_batch-baseline-beginner-offbeat_hihat_planner-v2.0-baseline.json`

### 7. Failure 2: Incorrect Beat Coordinates
- `docs/school/verification/VERIFICATION_LOG.md`
- `evaluation/records/raw_20261029T071414Z_batch-baseline-beginner-kick_coordination_planner-v2.0-baseline.json`

### 8. What Rule Validation Misses
- `evaluation/records/85c98f4b6a7c48ba8f49f4fe6836d86d/candidate.json`
- `docs/development/b-server/evidence/conversation-acceptance.json`
- `server/verifier/service.py`

### 9. Proposed MCP and Agent Architecture
- `docs/school/mcp/BLUEPRINT.md`

### 10. Verification and Repair Workflow
- `docs/school/mcp/BLUEPRINT.md`

### 11. Appendix A: Failure Evidence
- `docs/school/verification/VERIFICATION_LOG.md`

### 12. Appendix B: Metric Definitions
- `docs/school/verification/VERIFICATION_LOG.md`
- `docs/school/verification/NATURAL_LANGUAGE_LOG.md`
- `docs/development/b-server/CONVERSATION.md`

### 13. Appendix C: Proposed MCP Tools
- `docs/school/mcp/BLUEPRINT.md`

### 14. Appendix D: Questions and Limits
- `docs/team/SCOPE.md`
- `docs/school/mcp/BLUEPRINT.md`

## New read-only check supporting slide 8

The original run was Rule Validator-skipped. A later offline call of validate_practice(resolvedRequest, candidate) returned passed=true with zero snare events. This does not change the original outcome and does not establish intent correctness.

## Current chat latency observations

- `a3b21ece351c4f74b133bb382d5d5934/outcome.json`: 2754.784334 ms, Rule Validator passed.
- `a5c776a315d844feb38ab89889e225c7/outcome.json`: 3428.099083 ms, Rule Validator passed.
- Same chat-practice-v1.1 acceptance chain; n=2, backend elapsed only, not browser/audio latency or a latency distribution.
- 30 s is a proposed design target introduced for the presentation, not a teacher requirement or established SLA.

## Delivery boundaries

10 main slides, 4 appendix slides, English script with Chinese notes, recording script. No new model calls; no code/API/Schema changes. Video, listening review and timed rehearsal remain pending.

## Product vision revision

The user's proposed direction in this chat adds conversational drum tutoring, MIDI-based simplification and progressive difficulty, performance feedback, and real-instrument Layout integration. These are planned capabilities, not externally validated claims or current implementations. The existing historical failure evidence is unchanged.

Future tools: compare_midi_features, analyze_performance, and propose_midi_mapping are conceptual names, not existing API signatures. No runtime API, Contract, or product code was changed. Multi-agent benefit requires comparison with a single-agent baseline.
