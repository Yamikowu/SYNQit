# MCP／多代理歷史藍圖（2026-10-31）

> 紀錄期中提出的改造方向。現行跟打建議使用真實 stdio MCP 與固定 Tutor／Verifier 編排，見 [實作架構](../../development/architecture.md#practice-執行路徑)及 [MCP 元件](../../../server/mcp/README.md)。

2026-10-31。現有 System 1 是 B HTTP → C 一般 LLM 函式 → D 確定性工具 → UI，沒有自主工具選擇或自動修正。

```mermaid
flowchart LR
  UI[React UI] --> B[B Host / 現有 HTTP]
  B --> P[未來 Planner Agent]
  B --> V[未來 Verifier Agent]
  P --> Client[MCP Client]
  V --> Client
  Client --> Server[未來 Python MCP Server]
  Server --> O[受控選項與 Contract]
  Server --> D[確定性檢查 / 已實作函式]
  Server --> E[證據紀錄]
  V -->|診斷與 caseId| P
  V -->|通過或終止| B
```

## 工具與資料邊界

| 工具 | 輸入 → 輸出 | 資料來源／目前狀態 |
|---|---|---|
| get_practice_options | 無 → OptionsResponse | 共用 Schema 與受控 options；B 函式與 HTTP 已實作，MCP 包裝未實作 |
| validate_practice | PracticeRequest + unknown candidate → ValidationResult | Contract RULES；D 確定性函式已實作，不修改候選；MCP 包裝未實作 |
| analyze_pattern | candidate → 帶 beat／path 的診斷 | 未來設計；不能越過 Schema 門檻，也不等於曲風品質已證明 |
| read_generation_evidence | caseId/requestId → 去敏原文與版本索引 | 現有本機紀錄；未來只允許受控目錄中的識別碼，不接受任意檔案路徑 |
| score_performance | pattern + performance + options → ScoreResult | 保留 Protocol／骨架；加分未實作，不宣稱可呼叫 |

## 角色與錯誤回饋

Planner Agent 未來自行選取選項／限制工具後生成候選；由 Host 保存未修正輸出及版本，再交 Verifier Agent。Verifier Agent 先選 Schema／確定性工具取得可追溯結果，引用 caseId、code、path，另區分人工曲風評估；不可憑模型自評放行。

V1-01 對應 Schema 工具抓力度與 beat 範圍；V1-02 在形狀修正後，才由確定性工具抓 focus／排序。不以 MCP transport 本身宣稱消除幻覺。每輪保留原件、新候選與診斷，不覆寫失敗證據。

未來最多兩輪修正（初次生成後至多再呼叫模型兩次），每輪都經同一 Contract；總任務期限建議 180 秒，成本上限三次模型生成。Schema／語意反覆失敗、期限／成本用完或無新進展即終止。認證、配額、供應商／工具故障不進修正循環，交 UI 說明與人工重試。只有驗證通過才允許 UI 播放。

## 授權與限制

金鑰只在後端設定；代理拿不到 credential、任意檔案讀寫或自由 HTTP 工具。MCP Client／Server、授權 transport、自主選工具、多代理協作與修正循環全部未實作。未來採最小工具清單及單次任務權限，工具輸出視為資料，不視為新增指令。英文報告應稱現況為 a deterministic function pipeline，藍圖為 a proposed agent-based redesign。
