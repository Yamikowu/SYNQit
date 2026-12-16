# 確定性演奏評分

[評分規則](../../contracts/RULES.md#評分-v1) · [HTTP](../../contracts/API.md) · [MCP](../mcp/README.md)

`score_performance(pattern, performance, options)` 已實作：同樂器、時間窗內列出候選，以絕對偏差、譜面索引、演奏索引排序後 greedy 一對一配對。回傳原始索引、命中／漏打／多打、命中率及平均絕對偏差；沒有命中時平均為 null。額外打擊獨立計數。

`validate_score_request` 檢查 Schema、有限數值、譜面排序與同拍同鼓唯一性，不修改輸入，不套用生成專用 focus／difficulty。演奏可為空或未排序。HTTP 與 MCP 共用同一評分函式，模組本身不呼叫模型也不保存資料。

單元測試涵蓋現有 47/48 範例、空打擊、原索引、等距候選、重複打擊、greedy 與全域配對的差異，以及含端點的時間窗。
