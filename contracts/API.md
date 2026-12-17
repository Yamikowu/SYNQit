# API 與內部交接 v2

[契約總覽](README.md) · [規則](RULES.md) · [Python Protocol](models.py)

## HTTP 契約

所有 JSON API 使用 Content-Type: application/json，不回金鑰、供應商原始錯誤或 stack trace。

| 方法 / 路徑 | 輸入 | 成功 | 失敗 |
| --- | --- | --- | --- |
| GET /api/practice-options | 無 body | 200 OptionsResponse | 500 ApiFailure |
| POST /api/generate-practice | PracticeRequest | 200 GenerationSuccess | 下表 ApiFailure |
| POST /api/chat-practice | ChatPracticeRequest，可帶對話或依建議生成的參考譜 | 200 ChatPracticeSuccess（none/skipped/passed/rejected） | ApiFailure；詳細語意見下文 |
| POST /api/generate-practice-experiment | PracticeRequest | 200 ExperimentalGenerationSuccess | ApiFailure |
| POST /api/interpret-practice | InterpretationRequest | 200 InterpretationSuccess（舊流程相容） | ApiFailure |
| GET /api/practice-responses/{requestId} | 路徑ID | 200 ResponseInspectionSuccess | 400/500 ApiFailure |
| POST /api/score | ScoreRequest、選填嘗試 header | 200 ScoreSuccess | 400/500 ApiFailure |
| POST /api/practice-advice | PracticeAdviceRequest | 200 PracticeAdviceSuccess | 400/422/503/504/500 ApiFailure |
| GET /api/practice-attempts | 無輸入 | 200 PracticeAttemptsSuccess | 500 ApiFailure |

評分、建議與歷程的期末介面見 [對接規格](#期末跟打與建議-api)。下文固定條件request／envelope說明針對generate-practice；chat-practice的模型條件與D拒絕語意另見對應節。

GET 選項包含三種 style、兩種 difficulty、三種 focus（含 requiredInstrument）、可用鼓聲、BPM 範圍與固定拍號/小節數。選項 ID 不重複且須完整涵蓋 Schema enums。中文 label/description 供 UI 顯示；Planner/Verifier 使用固定英文 ID。

```json
{
  "version": 2,
  "clientRequestId": "client-demo-001",
  "style": "rock",
  "difficulty": "beginner",
  "targetBpm": 80,
  "focus": "steady_backbeat",
  "allowedInstruments": ["kick", "snare", "hihat"]
}
```

B 先 Schema 驗證請求，再檢查 focus 所需樂器是否在 allowedInstruments。steady_backbeat 需 snare，offbeat_hihat 需 hihat，kick_coordination 需 kick；衝突回 400 INVALID_REQUEST，不付費呼叫模型。這個跨欄位規則不由 Schema 單獨保證。

成功包含 version=2、ok、requestId、clientRequestId、完整 request 回顯、pattern、explanation、generation、validation。request 回顯由 B 使用原請求填，不信任模型自報；頂層 clientRequestId 必須與 request 內一致。pattern 內層 version=1。

## 錯誤

| HTTP | error.code | 意義 |
| --- | --- | --- |
| 400 | INVALID_REQUEST | 無效 JSON、欄位、未知選項/BPM 或 focus/鼓聲衝突 |
| 422 | LLM_OUTPUT_INVALID | 模型回覆無法解析 JSON 或無可用輸出 |
| 422 | VALIDATION_FAILED | 可解析候選不符 Schema/語意規則 |
| 503 | LLM_UNAVAILABLE | 模型服務失敗、限流或拒絕 |
| 504 | LLM_TIMEOUT | 模型逾時 |
| 500 | INTERNAL_ERROR | 未預期服務失敗 |

每個 ApiFailure 都有 version=2、ok=false、requestId、error。合法生成請求的 clientRequestId 回傳；無法取得合法值時可省略。GET/score 不使用 clientRequestId。它只是 UI 關聯碼，不是認證或冪等機制。UI 應忽略過期生成與評分回應。

VALIDATION_FAILED 必須包含 error.validation，passed=false、errors 非空，其他錯誤省略 validation。原始模型候選保存到去敏評估紀錄，不回成可播放成功。生成成功 validation 固定 passed=true、errors=[]；不代表已證明音樂曲風品質。

## 內部交接

1. B 驗證 request、選項組合，呼叫 C：`await generate_practice(request)`。
2. C 回傳 PlannerResult（candidate: object、generation）。候選只需 pattern/explanation；provider/model/promptVersion 由 C 填，requestId 由 B 填。
3. B 呼叫 D：`validate_practice(request, candidate)`。D 先驗 PlannerCandidate Schema，再驗速度、樂器子集合、難度與 focus，不修改輸入、不呼叫 LLM。
4. passed=true 後 B 組 GenerationSuccess；失敗回 422。期中只有 UI 手動重試，沒有自動修正迴圈。
5. A 瀏覽器排程播放/記錄。P1 跟練結束 POST /api/score，B 呼叫 `score_performance(pattern, performance, options)` 後回 ScoreSuccess。

C 在 server/planner/errors.py 實作 PlannerError，具 code/message（LLM_TIMEOUT、LLM_UNAVAILABLE、LLM_OUTPUT_INVALID），B 映射 HTTP。message 去敏，原始文字供評估，不送 UI。可解析但結構錯誤的 object 交 D 回 SCHEMA_INVALID，由 B 映射 VALIDATION_FAILED。類別已由 C 實作。

score 端點先驗 ScoreRequest 形狀與獨立的排序/重複/有限時間等規則；ScoreRequest 沒有完整生成 request，不聲稱重驗 style/difficulty/focus。ScoreSuccess 不帶 validation。A 不複製 Python 評分邏輯；即時播放不等待 API。

## 開發邊界

route 測試可明確注入 Planner/Verifier 替身，正式路由不得偷偷回人工成功。固定曲風選項不需要歌曲資料庫、MIDI parser、網路搜尋或 MCP transport。選項／生成主線及評分、建議、歷程後端已實作；本輪範圍與啟動見 [首頁](../README.md)，歷史實測見 [實作與驗收狀態](../docs/development/STATUS.md)。

## 自然語言解讀擴充（v2，2026-10-31）

此為本組產品選擇，非老師明定要求；沿用 React／Python，不新增聊天或 Agent。保留上方舊契約，新增 `POST /api/interpret-practice`：

- 請求：`InterpretationRequest`（version=2、clientRequestId、inputText、defaults）。文字 trim 後 1–2000 字元，空白／超長／非法 defaults 回 400；defaults 沿用完整 PracticeRequest，內外 clientRequestId 必須相同，focus／樂器須相容。defaults 是缺項預設，不是強制限制。
- C 僅抽取明確支援條件與問題，回 `InterpretationExtraction`；不補預設、不生成鼓譜。B 驗輸出 Schema，再只補缺項並驗請求相容性。模型輸出非法型別／enum／數值回 422 LLM_OUTPUT_INVALID，不強轉或忽略後補預設。
- 成功 200 `InterpretationSuccess`，包含原請求回顯、解讀階段 generation，及 `interpretation`。ready 有完整 resolvedRequest、defaultedFields，需使用者確認才生成；needs_revision 有非空 issues（ambiguous/conflict/unsupported），沒有可生成的 resolvedRequest。
- 文字明確要求優先。缺項可用預設且標明；明確要求 300 BPM／八小節／鋼琴／swing、矛盾或歧義要提示重送，不能靜默替換成支援條件。問題辨識仍依賴模型，不宣稱已獨立證明文字理解正確。
- 400／422／503／504／500 沿用 ApiFailure；解讀不使用 VALIDATION_FAILED，也不帶 validation。needs_revision 是有效的解讀結果，不是網路或供應商錯誤。
- 原始文字、解讀原文、解析、預設合併及使用者確認條件分開保存，記錄 stage、版本與 requestId。D 只檢查後續明確條件／候選，不能證明自然語言理解正確。

### 確認後生成與來源追溯

原 POST `/api/generate-practice` body／GenerationSuccess 完全不變，選項流程不必改。文字流程確認後建立新的生成 clientRequestId，額外送可選 header `X-SYNQit-Interpretation-Id`（解讀回應的 requestId）。

B 僅接受 32 位小寫 hex UUID，查詢受控紀錄目錄中的已保存 ready 解讀。不存在／非法／非 ready 回 400，不呼叫生成；儲存存取故障回 500。此 ID 只是來源索引，不是認證、冪等或伺服器多輪聊天狀態。

使用者可修改理解結果；紀錄保存 interpretedRequest、confirmedRequest、changedFields。回應 request 仍是使用者最後確認的完整請求，不把模型自報當原請求，也不把新的來源資訊加進舊 JSON envelope。

解讀／生成分開計時，各沿用 B 總期限；取消不保證中止供應商呼叫或免計費，晚到結果只留證據，不可作 ready 來源或更新 UI。新前端連到未實作解讀的舊後端（404／405）應明確提示不支援，舊選項／人工模式仍獨立可用，不能自動 fallback 人工成功。

## D 開關與未驗證實驗端點（v2，2026-10-31）

使用者要求暫時略過 D，以觀察模型原樣輸出。為保留舊成功契約，**不修改 GenerationSuccess／ValidationResult，也不把未執行寫成 passed=true**。新增 POST `/api/generate-practice-experiment`，輸入仍為 PracticeRequest，可沿用解讀來源 header。

- 請求 Schema、focus／鼓聲相容性、C 生成／解析、期限、去敏與保存機制保留；這個端點只略過 D 候選檢查，不修改模型 Prompt、候選或生成品質。
- 成功 200 `ExperimentalGenerationSuccess`：version／ok／requestId／clientRequestId／request／generation，另有 `candidateJson`（解析後候選序列化文字，未修補）及 `verification.status="skipped"`。ok 代表取得輸出，**不是符合需求或驗證通過**。
- 可選 rawModelText 為成功生成時 C 保存的原始模型文字（已去敏）；不回傳供應商錯誤 envelope。候選不符 PlannerCandidate Schema 仍可在 candidateJson 查看，UI 不得把它轉成正式 GenerationSuccess。
- ApiFailure 沿用原有錯誤碼；C 非 JSON／供應商／逾時仍是錯誤，原始證據留在 requestId 紀錄。實驗端點不使用 VALIDATION_FAILED，因為未呼叫 D。
- UI 預設 D 開啟；關閉後明顯標示實驗模式。只做 PlannerCandidate 基本形狀檢查以決定是否顯示格線，不檢查 BPM 與請求相等／focus／難度等，不宣稱準確度。所有實驗結果均禁止播放。
- 重新開啟時清除實驗結果、取消 pending 工作、停止聲音；後續生成走原 `/api/generate-practice`，D 邏輯完全保留。晚到的舊模式回應不得更新畫面。
- 原端點永遠 enforced，不接受透過 query/body/header 把原成功條件靜默放寬。舊客戶端與原 fixtures 不變；人工 fixture 模式不提供假的 D 開關。

B 的 request 紀錄標 verificationMode=enforced/skipped，實驗 outcome 記 skipped 且不含 ValidationResult。`python -m evaluation.verify_record <requestId>` 可對 B 保存的同一筆 candidate 補跑 D，另存 `d-recheck-*.json`，不呼叫模型、不修改原候選／原 skipped 紀錄。這份事後檢查不能倒改原 HTTP 結果，也不等於模型自評。


## 保存回應查閱（新增能力）

GET `/api/practice-responses/{requestId}` 使用 32 位小寫十六進位 ID，回傳 ResponseInspectionSuccess 或既有 ApiFailure。此端點只讀保存資料，不觸發生成、驗證或播放；不存在／無效 ID 回 400，內部讀取錯誤回安全的 500。原始模型文字與候選為選填；供應商錯誤原文不提供。providerErrorCode 僅表示供應商回應中的錯誤碼。保存投影不是當時完整 HTTP 回應，既有 v2 生成 API 不變。詳見 [對話與上下文](../docs/development/conversation.md)。


## 直接對話生成（新增）

POST `/api/chat-practice` 接受 ChatPracticeRequest（version:2、clientRequestId、inputText、defaults、verify）；一次模型呼叫回 ChatPracticeSuccess 或既有 ApiFailure。defaults.clientRequestId 必須與外層相同。文字明確要求優先，缺項參考 defaults。成功 reply 是模型對話文字；request 與 candidateJson 必須成對出現。沒有候選時 verification=none，不呼叫 D；有候選且 verify=false 時 skipped，不含 validation；verify=true 時 passed/rejected 並附 ValidationResult。D 拒絕仍以 200 保留對話與候選，絕不當作 GenerationSuccess 或啟用播放。這個新增端點的 rejected 語意不影響舊生成端點的 422 VALIDATION_FAILED。

模型格式錯誤仍為 422 LLM_OUTPUT_INVALID，供應商／逾時／內部錯誤沿用 503／504／500。不經理解確認關卡，不使用 interpretation provenance header。舊端點、型別與協定不變。新增型別由 Schema 生成；chat-* 範例為人工契約測試。原文、預設、模型條件、回覆、候選與 D 結果分開保存；D 不驗證自然語言理解。見 [對話與上下文](../docs/development/conversation.md)。


### 對話上下文（2026-11-01，向後相容）

新對話可用選填的 `previousPattern` 傳入畫面目前的譜，只供 Host 比對新譜的鼓件和拍位，不加入模型上下文。

ChatPracticeRequest 可加 history（0–6組ChatContextTurn）和currentPractice（ChatCurrentPractice）。前者保留先前使用者／模型文字及來源requestId；後者指目前要修改的譜面／條件及其歷史verification標記。這些欄位是模型參考，不是認證或新候選已通過D的證明；每次仍依verify執行。未提供欄位的舊呼叫保留單次行為。後端保存實際上下文，若system＋user prompt超過20000 UTF-8 bytes則400且不呼叫模型。回應格式不變。保存／裁切策略與原文責任見 [對話與上下文](../docs/development/conversation.md)。

<a id="期末跟打與建議-api待實作"></a>

## 期末跟打與建議 API

本節描述現行評分、建議及歷程的 HTTP 契約。瀏覽器在本機解析 MIDI，使用者確認後以 `PracticePattern` 接入相同跟打流程。[MIDI 簡化與計時規則](RULES.md#期末-midi-簡化與跟打時間)

| 方法與路徑 | 輸入 | 成功 |
| --- | --- | --- |
| `POST /api/score` | 既有 `ScoreRequest`，選填 `X-SYNQit-Attempt-Id` | `200 ScoreSuccess` |
| `POST /api/practice-advice` | `{version: 2, attemptId: string}` | `200 PracticeAdviceSuccess` |
| `GET /api/practice-attempts` | 無 body 或查詢參數 | `200 PracticeAttemptsSuccess` |

### 評分與重送

`ScoreRequest` 為 `{version: 2, pattern, performance, options}`。`performance` 每筆為 `{instrumentId, timeMs}`，允許空陣列及未排序的打擊。前端送 `options: {hitWindowMs: 100}`。後端先檢查 Schema、有限數值、譜面順序及唯一性，再執行確定性配對並保存結果。空打擊保留全漏打結果。成功沿用 `{version: 2, ok: true, requestId, result}`，其中 `result.version = 1`。[評分請求](examples/score-request.json) · [成功回應](examples/score-success.json) · [配對規則](RULES.md#評分-v1)

前端每次新跟打產生小寫 32 位 hex UUID，放入 `X-SYNQit-Attempt-Id`。重送沿用該 header 和請求。後端以 header 為唯一鍵，按解析後 JSON 值比較內容，物件鍵順序無關，陣列順序保留。相同內容回同一筆保存的 `ScoreSuccess`，不同內容或 header 格式錯誤回 400。未帶 header 的有效請求各自建立新紀錄。後端生成的 `requestId` 同樣採 32 位小寫 hex UUID，為其餘端點使用的 `attemptId`。

評分成功時可附上 `focusedAdvice: Advice`。有實際輸入且存在漏打、打早或打晚時，Host 按小節、鼓件與問題類型分組，依發生次數、漏打優先、最大絕對偏差、最早出現的組別選出一組。引用的第一筆是代表拍點，其餘最多三筆。練習以原速重複該小節同鼓件的完整拍位四次。結果卡與自訂練習都使用這個焦點，使用者可在模型審查完成前套用。

### 下一步建議與歷程欄位

| 型別 | JSON 欄位 |
| --- | --- |
| `Advice` | `{action, targetBpm, evidence, message, nextPattern, drill?, source?}` |
| `PracticeAdviceSuccess` | `{version: 2, ok: true, requestId, attemptId, advice?: Advice, feedback?: PracticeFeedback}` |
| `PracticeAttempt` | `{attemptId, createdAt, bpm, durationMs, result: ScoreResult, advice: Advice \| null}` |
| `PracticeAttemptsSuccess` | `{version: 2, ok: true, requestId, attempts: PracticeAttempt[]}` |

帶 `?` 的欄位為選填。建議成功回應須含 `advice`、`feedback` 或兩者。ID 為 32 位小寫 hex。建議及歷程回應的 `requestId` 用於追查該次 HTTP 請求，`attemptId` 指原評分紀錄。`createdAt` 為 UTC ISO 8601 字串，`durationMs` 為原譜 16 拍的毫秒數。`attempts` 最多 20 筆，依建立時間降冪，同時間以 `attemptId` 降冪，沒有資料時回空陣列。

`action` 為 `repeat` 或 `slow_down`。`repeat` 使用原 BPM。`slow_down` 使用 `max(40, 原 BPM - 10)`，且原 BPM 必須大於 40。降速需至少引用一項正值的 `earlyCount`、`lateCount` 或 `missCount`，並符合教學規則的多小節判準。`evidence` 是非空 `{metric, value}` 陣列，同一 metric 只出現一次。metric 可取 `hitCount`、`missCount`、`extraCount`、`lateCount`、`earlyCount`、`meanAbsoluteOffsetMs`。value 為有限數值，且等於同一次嘗試的工具回應。沒有命中時，略去值為 `null` 的平均偏差。早／晚各按負／正偏差的命中數計算。

新產生的建議包含 `drill={startBeat, beatCount, instrumentId, citations}`。起點是原譜從 0 起算的整數拍，長度可為 1、2、4、8 或 16 拍，終點不得超過第 16 拍。`instrumentId` 為單一鼓件或 `null`（全鼓組）。`citations` 包含 1 到 8 筆不重複的 `{eventIndex, timing}`，事件須在選定範圍內，且引用的狀態須與 MCP 實測相同。命中依偏差分成 `early`、`on_time`（±30 ms，含邊界）或 `late`，漏打為 `missed`。這個時間分類與總表按正負號計數的定義各自保留。

Verifier 依獨立取得的 MCP 證據查核提案，Host 也核對引用、練習範圍與速度。通過後由 Host 將選定的原譜拍點移到起始位置，再循環填滿四小節、設定 BPM 並生成說明。已獲核准的建議會保存，歷史建議可缺少 `drill`。若有一個鼓件在單一小節至少漏三擊、該鼓件整小節皆漏打，且漏擊比其他鼓件小節多，Host 先要求聚焦該小節與鼓件。模型未核准時，符合條件的評分備援以 `source: "score_focused"` 回傳局部原速練習，原速原譜備援維持 `source: "score_fallback"`。備援以原評分 ID 重試 AI 建議，評分仍可從歷程查詢。

評分回應的 `coaching` 是程式選出的觀察、練法與引用。`coachingExercise` 是同一段可直接播放的原譜。教練完成後，回應中的 `feedback` 帶有 `rulesVersion=coach-v1`、`observation`、`method`、`tip` 和原譜事件引用。`coachingStatus.feedback` 分辨 score、verified、legacy、unavailable，`coachingStatus.exercise` 分辨 score、verified、unavailable。新欄位皆選填。文字獲准而練習譜未獲准時只回文字，歷程保存其查核狀態。

Tutor 從同次演奏的教學選項選擇重點，Verifier 獨立取證後分別判定文字與練習譜。Host 核對原譜引用、練習範圍、速度及選用的方法。評分後可直接套用原速循環。依建議自訂時，`referenceDifficulty` 保留來源難度，`practiceTargetIndices` 指向 `referencePattern.events`。明確要求原速循環、降速練原句或單練某鼓件時，Host 直接取用原譜的相應片段並驗證來源譜基本規則。要求改編時才檢查目標鼓件同小節的配置變化。

明確的單鼓件要求與引用目標衝突時，`POST /api/chat-practice` 直接回文字說明，使用 `verification: "none"` 及 `generation.provider: "synqit"`。這種回應沒有候選譜，也沒有模型呼叫。使用者可改從跟打結果進入分級練習，各級沿用 `POST /api/score`。

### 新端點錯誤

| HTTP 與代碼 | 情況 |
| --- | --- |
| `400 INVALID_REQUEST` | 評分或建議輸入錯誤、重送 ID 與內容衝突、建議的嘗試不存在 |
| `422 VALIDATION_FAILED` | 建議修正後仍未通過查證，或模型提案無法解析成契約 |
| `503 LLM_UNAVAILABLE`／`504 LLM_TIMEOUT` | 建議所需的模型服務不可用或逾時 |
| `500 INTERNAL_ERROR` | 評分、儲存或 MCP 工具處理失敗 |

失敗沿用 `ApiFailure`。建議的 422 依既有 envelope 帶 `error.validation`，以 `SCHEMA_INVALID` 和對應 JSON Pointer 記錄格式、引用證據或行動條件錯誤。Verifier 的其他診斷保存在驗證紀錄，客戶端使用安全的 `error.message`。前端檢查 HTTP 狀態、應答型別及當前嘗試，畫面能保留已取得的評分。

### 執行與保存

SQLite 隨 FastAPI lifespan 建立，位於紀錄目錄內的 `practice.sqlite3`，預設為 `evaluation/records/practice.sqlite3`。同一 Host／單 worker 內，同次嘗試的建議請求共用 Task；每個 HTTP 回應仍有各自的 `requestId`。處理證據位於 `<紀錄目錄>/<attemptId>/advice/<首次請求 requestId>/`，保存兩階段工具查詢、模型原文、解析、診斷及修正前後結果。各角色用一次 MCP 呼叫取得統計與逐拍證據，證據目錄同時記錄階段耗時。單一 HTTP 連線取消不取消共用處理；已保存的建議或回饋在重送及重啟後可用同一評分 ID 讀取。

測試可向 `create_app` 注入 `advice_transport`，跨程序仍使用真正 MCP Client／Server。正式流程使用既有模型設定，不以替身補成功。
