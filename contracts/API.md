# API 與內部交接 v1

## HTTP

所有 JSON API 使用 Content-Type: application/json。不得回傳金鑰、模型供應商原始錯誤或 stack trace。

| 方法 / 路徑 | 請求 | 成功 | 失敗 |
| --- | --- | --- | --- |
| GET /api/songs | 無 body | 200 SongListResponse | 500 ApiFailure |
| POST /api/generate-practice | PracticeRequest | 200 GenerationSuccess | 下列狀態的 ApiFailure |

來源全文由 B 依 songId 在服務內讀取，不由 UI 自行供應。SongListResponse 附 sourceVersion；若來源更新，舊版本請求回 409，UI 重新取清單。期中沒有必需的 score HTTP endpoint；scorePerformance 是純函式，A/B 決定在瀏覽器執行或結束後交後端，不改配對規則。

| HTTP | error.code | 意義 |
| --- | --- | --- |
| 400 | INVALID_REQUEST | 無效 JSON、欄位、難度或 BPM |
| 404 | SONG_NOT_FOUND | songId 不存在 |
| 409 | SOURCE_VERSION_MISMATCH | 清單來源版本已變更 |
| 422 | LLM_OUTPUT_INVALID | 模型回覆無法解析為 JSON 或缺少有效候選結構 |
| 422 | VALIDATION_FAILED | 可解析候選不符合 Schema/語意規則 |
| 503 | LLM_UNAVAILABLE | 供應商失敗、限流或拒絕生成 |
| 504 | LLM_TIMEOUT | 模型逾時 |
| 500 | INTERNAL_ERROR | 未預期的服務錯誤 |

每個 ApiFailure 都有 Server requestId。合法 PracticeRequest 的 clientRequestId 必須在回應回傳；請求無法解析或該欄位非法時可省略。GET 錯誤不帶 clientRequestId。clientRequestId 是 UI 關聯碼，不是認證或冪等保證；UI 只顯示目前尚有效請求的結果。

VALIDATION_FAILED 必須包含 `error.validation`，passed=false 且 errors 非空；其他錯誤省略此欄位。候選練習譜與原始模型回覆不放失敗回應，保存於去敏後評估紀錄。成功的 validation 固定 passed=true、errors=[]。

## 內部函式（非 HTTP）

簽名見 index.ts，Python 可實作等價介面。

1. B 載入並檢查可信來源，核對 songId/sourceVersion。
2. B 呼叫 C：`generatePractice(source, request)`。回傳 `{candidate: unknown, generation}`；candidate 是解析後的 PlannerCandidate 形狀，不能只憑 TypeScript 型別當合法。模型只需輸出 pattern/explanation；provider/model/promptVersion 由服務填寫，不讓模型自報。
3. B 呼叫 D：`validatePractice(source, request, candidate)`，從 unknown 做 Schema 與語意檢查；不修改輸入、不呼叫 LLM。
4. 通過後 B 才能組合 GenerationSuccess；explanation 也需通過 Schema。失敗用 422 回傳，期中不自動重試。
5. A 排程播放、記錄演奏；B 的 `scorePerformance(pattern, performance, options)` 回傳 ScoreResult。

C 的模型/API/解析失敗須交 B 映射為上表錯誤；D 不負責 HTTP。B 填 Server requestId，A 填 clientRequestId。驗證通過時只表示通過已定義規則，不代表音樂品質或轉譜準確度。

## 安全與執行狀態

金鑰只在後端環境，請求/模型資料須去敏後保存。固定來源片段不需要模型自主搜尋或挑工具。此文件沒有實作路由、網路部署或 MCP transport；MCP 與完整多代理協調見 [學校 MCP 藍圖](../docs/school/mcp/README.md)。
