# 曲風練習確定性規則（Contract v2）

## 基本譜與時間

- PracticePattern 結構未改，version=1、bars=4、timeSignature=[4,4]；HTTP 請求/回應為 version=2。
- BPM 40–200 整數，pattern.bpm 必須等於 request.targetBpm。
- events 非空，最多 192 筆；beat 從片段起點 0 起算，範圍 [0,16)，是 0.25 的倍數。每小節四拍，起點 0/4/8/12。
- 全域樂器 kick/snare/hihat，velocity 為整數 1–127；事件樂器還必須在 request.allowedInstruments 中。全域未知樂器屬 SCHEMA_INVALID，合法但未允許的樂器屬 INSTRUMENT_NOT_ALLOWED。
- 依 beat 升冪，同拍依 kick/snare/hihat 排序；同 beat+instrumentId 不得重複。
- beat * 60000 / bpm 轉毫秒；performance.timeMs 相對演奏起點，倒數期間不記錄。使用瀏覽器單調時鐘對齊音訊時鐘，不宣稱硬體端到端延遲。

## 難度

| 規則 | beginner | standard | advanced |
| --- | --- | --- | --- |
| 事件 beat 格線 | 0.5 倍數 | 0.25 倍數 | 0.25 倍數 |
| 同拍最多不同鼓聲 | 2 | 3 | 3 |

進階譜至少有兩次大鼓或小鼓落在非整拍，或至少一個小節的拍點／鼓件配置與其他小節不同。力度的差異不計入小節變化。練習重點的必要拍點仍須滿足。

## 練習重點（團隊操作性定義，不是曲風理論）

| focus | 請求必須允許 | 每個小節的驗收規則 |
| --- | --- | --- |
| steady_backbeat | snare | 小節第 2、4 拍有 Snare，即 base+1、base+3 |
| offbeat_hihat | hihat | 至少一個 Hi-Hat 在 base+0.5/1.5/2.5/3.5 任一位置 |
| kick_coordination | kick | 小節第 1、3 拍有 Kick，即 base、base+2 |

base=0/4/8/12。符合 focus 不代表只能出現必要拍點，仍可在允許難度/鼓聲內生成其他事件。此表適用於一般生成；由跟打回饋再編譜時，另有 [來源拍點保留與修改規則](API.md#下一步建議與歷程欄位)。

B 在付費生成前檢查 focus/鼓聲相容，衝突回 INVALID_REQUEST；D 假設 request 已驗證，仍須驗生成譜滿足該 request。

生成唯一診斷為 `FOCUS_REQUIREMENT_MISSING` 時，Host 可依本節補齊必要鼓點，保留既有事件，再交 D 完整檢查。反拍踩鈸使用小節內第一個可加鼓聲的指定拍點。若會超過同拍鼓聲或總事件上限，仍回原始拒絕。成功回應用 `repair.addedEventCount` 表示補拍數，實驗模式保存模型原始結果。

各難度均可在結構合法時修正事件順序或必要拍點，再次執行全部驗證。進階譜另可補上缺少的進階變化。Host 先排序並補齊必要拍點，再視驗證結果於第 2、4 小節加入非整拍鼓點，優先選擇允許的大鼓或小鼓。若進階續編回傳相同的拍點配置，也可補上同類變化。每次修正均保留原有鼓點，並交 D 完整重驗。

## 曲風與品質

style 固定 rock/funk/hiphop，C 在 Prompt 提供風格方向並遵守難度/focus；不要求另一個模型自評後當作通過。v2 只支援 straight grid，沒有 swing、微時序或完整樂曲/旋律，應據實描述為「曲風節奏練習」。

程式不能只看 style 字串就宣稱曲風正確。D 人工評估律動是否呼應要求、是否可練與說明是否符合實際事件；保留評估人與理由。硬規則通過與人工曲風評估分開報告。

## Verifier 順序與錯誤

先 PlannerCandidate Schema；失敗回 SCHEMA_INVALID，不繼續對未知 object 遍歷。通過後收集全部語意錯誤，依 code、path 排序並去重。passed 當且僅當 errors 為空。path 是相對候選的 JSON Pointer，message 供人讀，程式不解析 message。

| code | 意義 / path 範例 |
| --- | --- |
| SCHEMA_INVALID | 結構/有限數值/拍數/全域樂器不合法；/pattern/events/0/beat |
| BPM_MISMATCH | 目標速度不符；/pattern/bpm |
| EVENTS_NOT_SORTED | beat 或同拍順序不符；/pattern/events/3 |
| DUPLICATE_EVENT | 同拍同樂器重複；指向後出現事件 |
| OFF_DIFFICULTY_GRID | 超出難度格線；/pattern/events/2/beat |
| TOO_MANY_SIMULTANEOUS | 同拍超出鼓聲數；/pattern/events |
| INSTRUMENT_NOT_ALLOWED | 超出 request 子集合；/pattern/events/0/instrumentId |
| FOCUS_REQUIREMENT_MISSING | 任一小節未達 focus；/pattern/events，message 指明小節/拍點 |
| ADVANCED_VARIATION_MISSING | 進階譜缺少規定的切分或小節變化；/pattern/events |

## 評分 v1

固定預設 hitWindowMs=100，可傳入大於 0 且不超過 250 的數值。所有數值必須有限。輸入 pattern 須已驗證；performance 不需要預先排序，索引永遠指原陣列。

確定性配對方式：

1. 列出所有同樂器且 `abs(actual.timeMs - expected.timeMs) <= hitWindowMs` 的候選對。
2. 依絕對偏差、patternEventIndex、performanceEventIndex 升冪排序。
3. 依序選取尚未配對的兩端，每個事件至多配一次。這是固定 greedy 規則，不宣稱最佳全域配對。
4. matches 依 patternEventIndex 排序；漏擊/額外敲擊索引升冪。offsetMs=實際減預期，正值延後、負值提早。

expectedCount=pattern.events.length，performedCount=performance.length；hitCount=matches.length，missCount=expectedCount-hitCount，extraCount=performedCount-hitCount。accuracy=hitCount/expectedCount（0–1，不乘 100），meanAbsoluteOffsetMs 為命中配對絕對偏差平均，沒有命中時為 null。額外敲擊獨立顯示，不暗中扣 accuracy；v1 不評力度或計算綜合分數。索引唯一、未越界，matches/missed 與 matches/extra 各自完整覆蓋原事件。

ScoreRequest 同時是已實作的 POST /api/score 請求格式。Schema 驗證形狀；譜面排序／唯一性與上述配對由共用評分模組執行，HTTP 與 MCP 使用同一函式。

## 期末 MIDI 簡化與跟打時間

- 匯入選段以 4/4 計算。選第 `n` 小節後，擷取來源 beat 落在 `[4 × (n - 1), 4 × (n - 1) + 16)` 的打擊並轉成相對 beat。使用者確認 40–200 的整數 BPM，並可調整預填的鼓件映射。
- 略過的來源音符不進入量化。其餘取最近的 0.25 拍，等距往較晚格，結果最多為 15.75。保留力度。同一量化 beat 與鼓件保留力度最大者，力度相同保留來源順序較早者。輸出依基本譜規則排序。移動數計算去重前 beat 改變的事件，合併數計算去重移除的事件，略過數計算映射為略過的事件。
- 匯入譜和跟打評分共用 `PracticePattern` 的基本譜規則。生成專用的 style、difficulty、focus 限制仍由各生成路徑查證。
- 跟打第一拍為 `0 ms`，`durationMs = bars × timeSignature[0] × 60000 / bpm`。前端只捕捉半開區間 `[0, durationMs)` 內已對應鼓件的 MIDI Note On 或鍵盤按下事件，保留原順序。這是跟打介面的收集區間。評分 API 沿用 `PerformanceEvent.timeMs` 的非負有限數值與既有配對規則。


## 跟打教學 v1

命中由 hitWindowMs 配對。教學以未四捨五入的 offset 判準時，含 ±30 ms 邊界。舊總表的 earlyCount／lateCount 仍供重播。教練使用每小節、每鼓件各自的目標、配對、準時、窗外偏早／偏晚、漏打及多打數。原始事件索引在取證、提示、查核及介面保持一致。

零敲擊提示檢查輸入。整小節沒有配對時優先指出範圍，保留對原因的判斷。單鼓同一小節漏打至少兩次，其他鼓至少四分之三準時，才列入拆鼓練習。數細分須有穩定的整拍及反覆同方向的半拍偏差。對整列半拍的鼓件，程式也可在同鼓件且各拍唯一對應時比較配對窗外的敲擊，原評分仍保留漏打標記。列入降速時，選段至少有兩個小節，各自有至少兩下且至少三分之一目標出現同方向偏差或漏打；全段沒有配對時先重試。這些門檻是本專案第一版的教學判準，練習效果由後續跟打驗證。
