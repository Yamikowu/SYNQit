# SYNQit Contract v2：曲風節奏練習

A 維持 TypeScript；B/C/D 使用 Python 3.12。這裡提供共享格式與人工範例；整合分支已實作 HTTP／LLM／確定性檢查，另新增自然語言解讀擴充，實測狀態見 B 交接。[技術規則](../docs/team/TECH_RULES.md) · [團隊分工與模組交付](../docs/team/README.md)

## 共同產品流程

使用者指定曲風、程度、BPM、練習重點與可用鼓聲 → Planner 直接生成符合限制的四小節鼓譜 → Verifier → UI 播放/鍵盤跟練。無歌曲來源、MIDI 匯入或原曲簡化步驟，不先生成複雜版本再轉換。

第一版曲風 rock / funk / hiphop，程度 beginner / standard，重點 steady_backbeat / offbeat_hihat / kick_coordination。v2 為直拍量化，尚無 swing/microtiming，不能宣稱還原所有曲風特徵。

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
python -m unittest discover -s server/tests -t . -v
python -m mypy
```

修改 schema 後先 `python scripts/generate-contract-types.py` 產生 Python/TS 型別，再同步 API、規則、範例和測試。scripts/check-contracts.mjs 只是無依賴的 fixture 參考檢查器，不是完整 Schema 引擎或正式 Verifier；生成與確定性檢查已實作，評分保留骨架。

## 自然語言入口

新增解讀端點／型別，沿用 version=2；既有 PracticeRequest、GenerationSuccess、PlannerCandidate 與三個 Python Protocol 不變。先理解、顯示預設來源並由使用者確認後，才走原生成／D／播放流程，詳見 [API 擴充](API.md#自然語言解讀擴充v22026-10-31)。原始文字與解讀結果分開保存。

## 未驗證實驗模式

使用者要求的 D 開關另增實驗端點／兩個型別；原成功／ValidationResult 不變，不以 passed=true 表示略過。實驗結果不可播放，見 [使用與事後補驗](../docs/development/b-server/D_EXPERIMENT.md)。
