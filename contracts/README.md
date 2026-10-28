# SYNQit Contract v1

狀態：可供四組參考與平行開發的資料契約；不代表後端、生成器、驗證器或評分器已實作。B 維護，四人共同確認。JSON Schema 是跨語言 wire format 的來源，TypeScript 是前端/Node 開發參考；後端仍可選 Python。

## 從哪裡開始

- [schema.json](schema.json)：JSON Schema draft 2020-12；使用 `$defs` 中指定定義驗證，不是直接驗證整份容器。外部工具可引用 `schema.json#/$defs/PracticeRequest`。
- [index.ts](index.ts)：所有資料型別與三個內部函式介面。型別不取代執行期驗證，未知模型輸出一律從 unknown 開始。
- [API.md](API.md)：HTTP、錯誤、組員交接與執行流程。
- [RULES.md](RULES.md)：難度、時序、Verifier 與評分規則。
- [examples](examples/README.md)：來源、有效/無效候選、API 與評分範例。

## 各組使用方式

| 分工 | 使用內容 | 交付 |
| --- | --- | --- |
| A / UI | PracticeRequest、GenerationResponse、PracticePattern、PerformanceEvent、ScoreResult | 需求介面、播放/跟練與結果顯示 |
| B / Server | SongExcerpt、SongListResponse、API 格式與三個函式 | 來源資料、API 串接、評分 |
| C / Planner | SongExcerpt、PracticeRequest、PlannerCandidate、GenerationMetadata | generatePractice |
| D / Verifier | 未知 candidate、ValidationResult、規則與無效範例 | validatePractice、實測與失敗紀錄 |

TypeScript 可用 `import type { PracticePattern } from '../../contracts/index'`（依檔案位置調整）；不得將 API 金鑰或模型 SDK 引入前端。JSON Schema 不依賴 TypeScript。

## 定案的 v1 範圍

四小節 4/4、40–200 整數 BPM、kick/snare/hihat；difficulty 為 beginner 或 standard。beat 是從 0 起算的四分音符，不是秒或小節內位置。生成無效時回傳錯誤、由 UI 手動重試，沒有自動 Planner/Verifier 循環。先不接受任意自然語言需求欄位，避免驗證器無法明確判定；說明可由 UI 依選項呈現。

這些為團隊開工預設，不是學校指定的難度標準。改規則需四人確認並同步範例/測試；不相容資料變更需升 version 或提供遷移。來源資料的 sourceVersion 與契約 version 分開。

## 檢查

```sh
npm run contracts:check
```

檢查 Contract TypeScript、目前 Schema 使用的關鍵字、全部範例預期、代表性語意規則及評分範例。檢查器是本契約的無依賴測試工具，不是完整 JSON Schema 引擎，也不是正式 Verifier；B/D 應在實際服務選用支援 draft 2020-12 的驗證器並實作語意規則。既有 build/test 不代表後端已通過檢查。
