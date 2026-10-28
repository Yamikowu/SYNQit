# API 與內部交接 v2

[契約總覽](README.md) · [規則](RULES.md) · [Python Protocol](models.py)

## HTTP 契約（待 B 實作）

所有 JSON API 使用 Content-Type: application/json，不回金鑰、供應商原始錯誤或 stack trace。

| 方法 / 路徑 | 輸入 | 成功 | 失敗 |
| --- | --- | --- | --- |
| GET /api/practice-options | 無 body | 200 OptionsResponse | 500 ApiFailure |
| POST /api/generate-practice | PracticeRequest | 200 GenerationSuccess | 下表 ApiFailure |
| POST /api/score（P1） | ScoreRequest | 200 ScoreSuccess | 400/500 ApiFailure |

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

C 在 server/planner/errors.py 實作 PlannerError，具 code/message（LLM_TIMEOUT、LLM_UNAVAILABLE、LLM_OUTPUT_INVALID），B 映射 HTTP。message 去敏，原始文字供評估，不送 UI。可解析但結構錯誤的 object 交 D 回 SCHEMA_INVALID，由 B 映射 VALIDATION_FAILED。類別目前待 C 建立。

score 端點先驗 ScoreRequest 形狀與獨立的排序/重複/有限時間等規則；ScoreRequest 沒有完整生成 request，不聲稱重驗 style/difficulty/focus。ScoreSuccess 不帶 validation。A 不複製 Python 評分邏輯；即時播放不等待 API。

## 開發邊界

route 測試可明確注入 Planner/Verifier 替身，正式路由不得偷偷回人工成功。固定曲風選項不需要歌曲資料庫、MIDI parser、網路搜尋或 MCP transport。HTTP 及業務服務尚未完成，本文不代表已有 API。
