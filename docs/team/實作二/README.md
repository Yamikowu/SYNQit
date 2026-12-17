# 實作二｜評分 API、MCP、下一步建議與歷程

交付 React Practice 可呼叫的後端。沿用 FastAPI 入口、共用契約、模型呼叫函式和規則驗證器。[團隊入口](../README.md) · [共用 API](../../../contracts/API.md#期末跟打與建議-api) · [驗收](../驗證/README.md)

## 1. 評分與保存

- 實作 `server/scoring/` 的 `score_performance`，沿用既有貪婪一對一配對及結果索引。HTTP 先做 Schema 和跨欄位檢查，再呼叫確定性評分。接受空打擊陣列與未排序的打擊時間。譜面排序與同拍同鼓唯一性需驗證。[評分規則](../../../contracts/RULES.md#評分-v1)
- 接上 `POST /api/score`，共用請求和回應沿用 v2。寫入成功後回 `ScoreSuccess`；其 `requestId` 為後續查詢的 `attemptId`。前端的 `X-SYNQit-Attempt-Id` 放 SQLite 唯一欄位，同一 ID 和同一請求重送回已保存結果，不新增紀錄。使用資料庫交易處理併發。可重現例為既有的 score request 與 success JSON。[範例索引](../../../contracts/examples/README.md)
- SQLite 放在 `evaluation/records/practice.sqlite3`，由 FastAPI 啟動時建立。保存 UTC 時間、原始規格化請求、評分及可空的已查證建議。歷程 API 投影最近 20 筆，比較同時間以 `attemptId` 降冪。練習時長按曲譜的 16 拍計算，不加入倒數或音尾。[HTTP 欄位與冪等行為](../../../contracts/API.md#期末跟打與建議-api)

## 2. MCP Server 與 Host

FastAPI 使用官方 Python MCP SDK 啟動 stdio MCP Server。工具清單、資源、角色 prompts 與證據欄位以 [MCP Server 說明](../../../server/mcp/README.md) 為準。正常建議路徑中，每一角色各用一次工具取得同一筆嘗試的統計與逐拍紀錄。

## 3. Tutor、Verifier 與歷程

Tutor 依同次跟打的證據產生可核對的文字回饋或練習提案。Verifier 再取一次 MCP 證據審查提案，Host 核對引用、鼓件片段和速度，通過後從原譜組出下一輪練習。提案可依診斷修正一次；文字回饋、已核准建議與備援的回應格式依 [API 契約](../../../contracts/API.md#下一步建議與歷程欄位)。

同一 Host 的並行請求可共用一次處理。已保存的結果能用同一評分 ID 讀取。見 [啟動與 API 範例](../../../README.md#practice-backend--評分建議與歷程) 及 [跨端驗證紀錄](../../school/verification/FINAL.md)。
