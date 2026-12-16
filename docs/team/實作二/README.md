# 實作二｜評分 API、MCP、下一步建議與歷程

交付 React Practice 可呼叫的後端。沿用 FastAPI 入口、共用契約、模型呼叫函式和規則驗證器。[團隊入口](../README.md) · [共用 API](../../../contracts/API.md#期末跟打與建議-api待實作) · [驗收](../驗證/README.md)

## 1. 評分與保存

- 實作 `server/scoring/` 的 `score_performance`，沿用既有貪婪一對一配對及結果索引。HTTP 先做 Schema 和跨欄位檢查，再呼叫確定性評分。接受空打擊陣列與未排序的打擊時間。譜面排序與同拍同鼓唯一性需驗證。[評分規則](../../../contracts/RULES.md#評分-v1)
- 接上 `POST /api/score`，共用請求和回應沿用 v2。寫入成功後回 `ScoreSuccess`；其 `requestId` 為後續查詢的 `attemptId`。前端的 `X-SYNQit-Attempt-Id` 放 SQLite 唯一欄位，同一 ID 和同一請求重送回已保存結果，不新增紀錄。使用資料庫交易處理併發。可重現例為既有的 score request 與 success JSON。[範例索引](../../../contracts/examples/README.md)
- SQLite 放在 `evaluation/records/practice.sqlite3`，由 FastAPI 啟動時建立。保存 UTC 時間、原始規格化請求、評分及可空的已查證建議。歷程 API 投影最近 20 筆，比較同時間以 `attemptId` 降冪。練習時長按曲譜的 16 拍計算，不加入倒數或音尾。[HTTP 欄位與冪等行為](../../../contracts/API.md#期末跟打與建議-api待實作)

## 2. MCP Server 與 Host

- FastAPI 作為 Host，使用官方 Python MCP SDK 的 stdio Client 啟動本機 MCP Server。前端維持 HTTP。Server 診斷輸出走 stderr。測試以可替換的模型 transport 控制代理回應，跨程序測試依然透過實際 MCP Client 與 Server。
- 提供下列唯讀工具與資源。Host 驗證工具回應，將查證流程的輸入、診斷和結果保存到嘗試證據。模型只看所需指標和受控 ID，工具輸出視為資料。

| MCP 能力 | 輸入與輸出 |
| --- | --- |
| `score_performance` | `{request: ScoreRequest}` → `ScoreResult`，與 HTTP 共用同一函式 |
| `get_attempt_evidence` | `{attemptId}` → `{attemptId, bpm, hitCount, missCount, extraCount, lateCount, earlyCount, meanAbsoluteOffsetMs}` |
| `validate_practice` | `{request: PracticeRequest, candidate}` → `ValidationResult`，沿用既有生成規則，供歷史案例重驗 |
| Resources | `synqit://practice/rules` 提供規則，`synqit://practice/attempts/{attemptId}` 提供同款唯讀嘗試證據 |
| Prompts | `practice_tutor` 與 `practice_verifier` 提供角色任務、輸出格式及判斷條件，Host 另傳該輪輸入 |

`lateCount`／`earlyCount` 分別計算 `matches` 中偏差大於／小於 0 的數量。缺少嘗試 ID 或工具失敗應回錯誤，Host 保留診斷並使用 API 的失敗 envelope。[MCP 設計背景](../../school/mcp/BLUEPRINT.md) · [官方 Python SDK](https://github.com/modelcontextprotocol/python-sdk)

## 3. Tutor → Verifier → 歷程

1. 建議端點讀取已評分嘗試。Host 用 MCP 取得證據，Tutor 提出 `action`、`targetBpm` 及引用的 `evidence`。引用限定現有指標與數值，無從查證的敘述不提供給前端。
2. Verifier 用 MCP 重新查詢同一嘗試，獨立輸出 `approved` 與診斷。Host 核對 action、BPM 和引用值，兩層都通過才保存並回應。Host 用引用指標組成說明，並複製原譜形成 `nextPattern`。再次請求已完成的建議時回保存值。
3. 提案不符時將診斷交給 Tutor 修一次，再跑相同查證。若仍不符，回 `422 VALIDATION_FAILED`。供應商不可用、逾時或 MCP 故障直接回相應錯誤，保留已完成的評分。對同一嘗試的並行建議請求共用同一次處理，成功後只保存一筆建議。[建議欄位與規則](../../../contracts/API.md#期末跟打與建議-api待實作)

新增 HTTP 資料型別、跨欄位規則、Schema 生成與測試範例時以共用契約為準。實作二負責後端與契約實作，實作一一起核對 adapter 和結果，同一版本跑通後交驗證者。README 要能指引他人啟動 UI、Host 與 MCP 子程序。

## 本輪交付

後端與共用契約已完成，採 Host 固定編排、獨立 Tutor／Verifier 模型呼叫與真實 stdio MCP。[啟動與 API 範例](../../../README.md#practice-backend--評分建議與歷程) · [MCP 元件](../../../server/mcp/README.md) · [實際檢查與待驗範圍](../../evidence/runtime/practice-backend.md)。前端操作與實體 Pad 的跨端驗收仍須依實作一／驗證流程完成。
