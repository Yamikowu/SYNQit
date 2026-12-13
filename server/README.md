# Python 後端模組

[環境與啟動](../README.md) · [本次分工](../docs/team/README.md) · [API](../contracts/API.md) · [MCP](mcp/README.md)

`python -m server` 是 HTTP Host 的啟動入口。現有選項、生成、對話、相容解讀與只讀回應功能保留；本輪增加確定性評分、SQLite、建議與歷程 API。

| 模組 | 責任 |
| --- | --- |
| `api/` | v2 契約檢查、HTTP envelope、生成及練習流程 |
| `planner/` | 現有模型設定、transport、生成及解析 |
| `verifier/` | 生成譜的確定性規則工具 |
| `scoring/` | 演奏 greedy 一對一評分，HTTP／MCP 共用 |
| `practice_store.py` | SQLite 交易、重送唯一鍵、最近 20 筆與建議保存 |
| `advice.py` | 固定 Tutor／Verifier 編排、MCP 查證、Host 核對與一次修正 |
| `mcp/` | 真實 stdio Server、唯讀工具／資源及角色 prompts |

SQLite 隨 FastAPI lifespan 建立，預設 `evaluation/records/practice.sqlite3`。新建議的處理 Task 自動啟動 MCP 子程序；模型只收到嘗試 ID、所需量測指標及提案，不接觸檔案路徑或金鑰。兩階段查詢及模型輸出保存在嘗試證據目錄。

完整安裝、UI／Host 啟動及檢查命令統一放在根目錄 README。自動測試和 `evaluation.verify_practice` 使用模型替身與真正 MCP 子程序；真實模型、前端 Pad／MIDI 整合及實體硬體驗收另記，不由後端離線測試宣稱通過。
