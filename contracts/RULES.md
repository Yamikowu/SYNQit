# 確定性規則 v1

## 基本譜與時間

- 固定 version=1、bars=4、timeSignature=[4,4]，BPM 為 40–200 整數。
- events 非空，最多 192 筆；beat 為 0 到 16（不含 16）之間的 0.25 倍數。
- 樂器僅 kick、snare、hihat，力度整數 1–127；不代表內部 Trigger 或 Sample ID。
- 事件必須依 beat 升冪，同拍依 kick、snare、hihat 順序；相同 beat + instrumentId 不得重複。固定排序才能讓索引與評估紀錄可追溯。
- 模型 pattern.bpm 必須等於 request.targetBpm；來源 BPM 可以不同。來源 songId/sourceVersion 必須匹配請求，由 B 在呼叫模型前確認。
- 以 `beat * 60000 / bpm` 轉成毫秒。輸入時間採瀏覽器單調時鐘並對齊音訊起點；倒數不計入 timeMs。v1 只收起點後 timeMs >= 0 的敲擊，倒數期間忽略；不宣稱量測硬體端到端延遲。

## 難度預設（團隊可協議修改）

| 規則 | beginner | standard |
| --- | --- | --- |
| beat 格線 | 0.5 倍數 | 0.25 倍數 |
| 同拍最多不同鼓聲 | 2 | 3 |
| 必要保留拍點 | 來源在 beat 0、4、8、12 有 Kick 時，生成必須保留 | 相同 |

未定義的「好聽」「像原曲」不當成程式驗證成功條件。資料僅鼓聲與拍點，不做和弦、旋律或音訊相似度驗證。

## Verifier 執行順序與錯誤

先做 PlannerCandidate Schema，失敗回 SCHEMA_INVALID；不可對未知形狀繼續遍歷。Schema 通過後收集所有語意錯誤，依 code、path 排序，重複錯誤去重。passed 當且僅當 errors 為空。

| code | 意義 / path 範例 |
| --- | --- |
| SCHEMA_INVALID | 結構、數值、樂器不合法；/pattern/events/0/beat |
| BPM_MISMATCH | 目標速度不符；/pattern/bpm |
| EVENTS_NOT_SORTED | beat 或同拍樂器順序不符；/pattern/events/3 |
| DUPLICATE_EVENT | 同拍同樂器重複；指向後出現事件 |
| OFF_DIFFICULTY_GRID | 不符合難度格線；/pattern/events/2/beat |
| TOO_MANY_SIMULTANEOUS | 同拍超出不同鼓聲數；/pattern/events |
| MISSING_REQUIRED_BEAT | 必要 Kick 遺失；/pattern/events，message 說明 beat |

path 使用 JSON Pointer，相對於候選 PlannerCandidate。Schema 的結構錯誤可以回多筆；訊息供人閱讀，呼叫端依 code/path 處理，不解析 message。來源是已檢查可信資料，不是讓候選修改的內容。

## 評分 v1

固定預設 hitWindowMs=100，可傳入大於 0 且不超過 250 的數值。所有數值必須有限。輸入 pattern 須已驗證；performance 不需要預先排序，索引永遠指原陣列。

確定性配對方式：

1. 列出所有同樂器且 `abs(actual.timeMs - expected.timeMs) <= hitWindowMs` 的候選對。
2. 依絕對偏差、patternEventIndex、performanceEventIndex 升冪排序。
3. 依序選取尚未配對的兩端，每個事件至多配一次。這是固定 greedy 規則，不宣稱最佳全域配對。
4. matches 依 patternEventIndex 排序；漏擊/額外敲擊索引升冪。offsetMs=實際減預期，正值延後、負值提早。

expectedCount=pattern.events.length，performedCount=performance.length；hitCount=matches.length，missCount=expectedCount-hitCount，extraCount=performedCount-hitCount。accuracy=hitCount/expectedCount（0–1，不乘 100），meanAbsoluteOffsetMs 為命中配對絕對偏差平均，沒有命中時為 null。額外敲擊獨立顯示，不暗中扣 accuracy；v1 不評力度或計算綜合分數。索引唯一、未越界，matches/missed 與 matches/extra 各自完整覆蓋原事件。

ScoreRequest 是可供函式測試的封裝，不代表已提供 HTTP endpoint。Schema 驗證形狀；跨欄位計數、來源保留規則與上述配對必須由實作另外驗證。
