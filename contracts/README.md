# 共用資料契約

負責：B 維護，A/B/C/D 共同確認。這裡先定規格，不代表已有可執行型別或 API。

## 待完成

- 建立版本化型別或 JSON Schema：SongExcerpt、PracticeRequest、PracticePattern、GenerationResult、ValidationResult、PerformanceEvent、ScoreResult。
- 提供同一來源片段、有效練習譜、越界/未知樂器/過密等無效範例。D 的人工無效範例不能當 AI 失敗證據。
- 確認 beginner 的最小間隔、最大同時敲擊數、必要保留拍點，以及評分容許時間窗。數值尚未定案，不由各模組自行猜測。

## 建議練習譜

```json
{
  "version": 1,
  "bpm": 80,
  "timeSignature": [4, 4],
  "bars": 4,
  "events": [
    { "beat": 0, "instrumentId": "kick", "velocity": 100 },
    { "beat": 1, "instrumentId": "snare", "velocity": 90 }
  ]
}
```

- beat 為片段起點起算的四分音符數，從 0 開始；四小節 4/4 的合法範圍為 `0 <= beat < 16`。
- instrumentId 固定為 kick / snare / hihat，與內部 Trigger/Sample ID 分開；由 UI 建立明確對照。
- velocity 為整數 1–127；BPM 為有限正數，產品上下限在 Day 1 確認。
- 同拍不同樂器可共存；相同 beat + instrumentId 的重複事件應回報錯誤，不默默播放兩次。事件排序與量化規則共同確認。
- 改編說明放在 GenerationResult，和可執行譜分開。回應包含 requestId 與來源識別，避免顯示過期請求。
- PerformanceEvent 使用 instrumentId 與相對練習起點的 timeMs；倒數不算進起點。beat 轉時間為 `beat * 60000 / bpm`。
- ValidationResult 包含 passed 與 errors；每個錯誤包含 code、path、message。API 錯誤區分輸入錯誤、模型/網路失敗及譜驗證失敗。

## 介面草案

- `GET /api/songs`：歌曲片段清單。
- `POST /api/generate-practice`：輸入 songId、difficulty、targetBpm，成功回傳 requestId、pattern、explanation；失敗回傳固定錯誤格式。
- `generatePractice(source, request)`：C 提供，回傳候選譜及必要生成中繼資料。
- `validatePractice(source, request, candidate)`：D 提供，不呼叫 LLM、不修改輸入。
- `scorePerformance(pattern, performance, options)`：B 提供，輸出命中、漏擊、額外敲擊與配對時間偏差。

HTTP 狀態碼、錯誤結構與函式具體簽名在接線前共同確認。後端選型由 B/C/D 第一天決定；選定前不建立互不相容的執行環境。共用程式需明確加入對應 typecheck/test，現有前端 tsconfig 不會自動檢查 server 或 contracts。
