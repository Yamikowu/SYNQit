# SYNQit MCP Server 與 Host

[完整啟動](../../README.md) · [HTTP 契約](../../contracts/API.md) · [實作二需求](../../docs/team/實作二/README.md)

使用官方 Python MCP SDK 2.3.0。FastAPI 作為 Host；React 維持 HTTP。Host 為每個建議處理 Task 以目前的 Python interpreter 啟動真正 stdio 子程序，結束時由 SDK 關閉。多個相同嘗試請求共用 Task，不重複模型流程；建議完成後由 SQLite 回保存值。

| 能力 | 輸入／輸出 |
| --- | --- |
| `score_performance` | `{request: ScoreRequest}` → `ScoreResult`；無保存副作用 |
| `get_attempt_evidence` | `{attemptId}` → BPM、命中／漏打／多打／早晚拍與平均絕對偏差 |
| `get_attempt_timing` | `{attemptId}` → 依原譜索引排列的拍點、鼓件、帶正負號的偏差（ms）及準時／早／晚／漏打狀態 |
| `get_attempt_evidence_and_timing` | `{attemptId}` → `{evidence, timing}`，從同一筆 SQLite 讀取回傳兩種資料 |
| `validate_practice` | `{request: PracticeRequest, candidate}` → 既有 `ValidationResult` |
| `synqit://practice/rules` | 共用規則 Markdown |
| `synqit://practice/attempts/{attemptId}` | 與 evidence 工具相同的唯讀 JSON |
| `practice_tutor`／`practice_verifier` | 分別提供角色、格式與查證條件；Host 另傳該輪輸入 |

工具以 read-only annotations 宣告；Server 只以 SQLite `mode=ro` 讀取嘗試，不建立或寫入資料庫。HTTP Host 在啟動時先初始化資料庫。未知／非法 ID 及工具故障回 MCP error，不捏造空證據。stdout 只供 MCP 協定使用，診斷走 stderr。子程序只接 SDK 最小環境及受控資料庫路徑，不傳模型金鑰。

若要讓其他 MCP Client 獨立啟動，在專案根目錄、啟用 `.venv` 後使用：

```sh
python -m server.mcp --database /absolute/path/to/evaluation/records/practice.sqlite3
```

此程序等待 Client 經 stdin/stdout 傳協定訊息，沒有網頁或額外 HTTP port。正常 UI 使用者只需啟動 Host 與 Vite，無須另跑這條指令。

Host 固定編排兩個獨立模型角色。Tutor 依逐拍偏差和分布選擇速度、片段和鼓件。兩個角色各用一次 `get_attempt_evidence_and_timing` 取得相同嘗試的證據。Verifier 在提案後獨立重查，判斷練法和引用是否有依據。Host 核對逐拍引用的索引、狀態、範圍及速度，通過後將原譜片段循環成四小節。最多修正一次。符合條件時，Host 可提供明確標示的依評分練習選項。文字回饋與練習譜分別取得 Verifier 判定，Host 依教學選項核對方法、範圍及引用，獲准文字可單獨回傳。

每次建議的證據目錄含 `mcp-session.json` 的 `startupMs`、各 prompt／工具／模型原文紀錄的 `elapsedMs`，以及 `outcome.json` 或 `failure.json` 的整次處理時間。可複製的免模型效能量測見 [評估](../../evaluation/README.md#mcp-查詢效能)。

`python -m unittest server.tests.test_mcp server.tests.test_practice` 使用真實 MCP 子程序與注入模型。`python -m evaluation.verify_practice` 另保存可檢查的 V1-01／V1-02 歷史重驗及 V1-03 受控重現證據，不呼叫外部模型。這不代表模型已自主選工具，也不代表已觀測到新的真實模型失敗。
