# SYNQit Contract v2：曲風節奏練習

A維持TypeScript；B／C／D使用Python 3.12。這裡提供共享格式與人工範例；HTTP／LLM／D已整合並進main，現行文字入口使用ChatPracticeRequest及選填上下文，原固定條件與舊interpret端點保留。實測與缺口見 [STATUS](../docs/development/STATUS.md)。[技術規則](../docs/team/TECH_RULES.md) · [團隊分工與模組交付](../docs/team/README.md)

## 共同產品流程

文字／近期對話／目前譜面→一次模型回覆與生成→依verify選擇D→對話與四小節譜顯示。D通過且前端驗過才可播放；跳過或拒絕只預覽。固定選項流程保留。Practice 的 MIDI 匯入與鍵盤／Pad 跟打共用評分介面。FastAPI 提供評分、MCP 查證建議及 SQLite 歷程。

曲風為 rock / funk / hiphop，程度為 beginner / standard / advanced，重點為 steady_backbeat / offbeat_hihat / kick_coordination。v2 為直拍量化，尚無 swing/microtiming，不能宣稱還原所有曲風特徵。

## 必讀與檔案

- [schema.json](schema.json)：跨組 JSON 來源；用 `$defs` 指定定義，例如 `#/$defs/PracticeRequest`，不要只驗最外層容器。
- [index.ts](index.ts)：A 的 HTTP 型別。
- [models.py](models.py)：B/C/D 的 TypedDict 與三個 Protocol；未知候選是 object。
- [validation.py](validation.py)：正式 JSON Schema 形狀檢查；不是完整音樂 Verifier。
- [API.md](API.md)：HTTP、錯誤與 Python 交接。
- [RULES.md](RULES.md)：難度、練習重點、時間與評分規則。
- [examples](examples/README.md)：生成選項、請求、候選、成功/失敗與評分資料。

## 各組開發起點

| 組別 | 先使用的資料 | 交付 |
| --- | --- | --- |
| A | options-response、generation-success/failure | 選項表單、節奏格、播放與跟練，HTTP adapter |
| B | OptionsResponse、PracticeRequest、API | 選項清單、請求驗證、生成流程、P1 評分 |
| C | practice-request、PlannerCandidate | async generate_practice(request) |
| D | request + 候選、無效 fixtures、RULES | validate_practice(request, candidate)、評估 |

A 以 import type 引用 index.ts，Python 從 contracts.models 引用；HTTP key 保持 camelCase。型別不會自動驗證輸入。

## 版本與舊版遷移

這是破壞性改版，HTTP PracticeRequest、OptionsResponse、GenerationSuccess、ApiFailure、ScoreRequest、ScoreSuccess 的 version=2。既有 PracticePattern 與 ScoreResult 的資料結構不變，內層 version 仍為 1；不要全域把所有 version 改成 2。

v1 的 SongExcerpt、SongSummary、SongListResponse、songId/sourceVersion、GET /api/songs、來源保留 Kick 規則已移除。後端函式移除 source 參數。所有組員須從包含 v2 的同一個 main commit 開始，不保留靜默 v1 fallback。generation-success 會回傳完整 request，作為條件回顯與對帳。

## 檢查與更新

```sh
# A / 前端與共用 fixture 參考檢查
npm run contracts:check

# 已啟用 Python 3.12 .venv
python scripts/generate-contract-types.py --check
python -m unittest discover -s server -t . -v
python -m mypy
```

修改 schema 後先 `python scripts/generate-contract-types.py` 產生 Python/TS 型別，再同步 API、規則、範例和測試。scripts/check-contracts.mjs 只是無依賴的 fixture 參考檢查器，不是完整 Schema 引擎或正式 Verifier；生成、確定性檢查與評分已實作。新增建議／歷程沿用 v2，`PracticePattern`／`ScoreResult` 維持 v1。

## 自然語言與對話入口

現行ChatPracticeRequest沿用version=2，帶原文、缺項預設、verify及選填history／currentPractice。一次模型呼叫回reply與可選候選，依本次模式檢查，不先理解確認。已知版本／來源與原文分開保存，詳見 [API](API.md#直接對話生成新增)。舊InterpretationRequest與端點保留給相容呼叫者，不是新UI流程。

## 未驗證實驗模式

固定條件實驗走ExperimentalGenerationResponse，chat-practice則以verification字串none／skipped／passed／rejected區分，不將跳過包成passed=true。只有實際通過且前端驗過才可播放；未驗證或拒絕只預覽。舊正式GenerationSuccess／ValidationResult及三個Python Protocol保持原語意，見 [API](API.md) 與 [目前狀態](../docs/development/STATUS.md)。
