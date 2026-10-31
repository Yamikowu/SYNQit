# B 工作區：Server、API、設定與工具、串接

> 自然語言擴充：同一服務另提供 POST `/api/interpret-practice`；先理解／確認，再走原生成 API。最新測試與真實驗收見 [交接](../docs/development/b-server/NATURAL_LANGUAGE.md)。

[完整 B 任務書與 AI 指令](../docs/development/b-server/README.md) · [共同分級](../docs/team/SCOPE.md) · [技術/環境與檢查](../docs/team/TECH_RULES.md) · [API](../contracts/API.md)

## 目前狀態

2026-10-31：B 的選項／生成 API、設定與證據串接已實作，C 生成與 D 確定性工具已整合，React Practice 已接 HTTP。入口為 `python -m server`；安裝、環境、測試與未驗項目見 [B 整合交接](../docs/development/b-server/HANDOFF.md)。本輪真實模型解讀／生成與 UI 操作已驗收，聽感待確認；scoring 保留骨架；完整 MCP／Agent 未實作。

## 期中必做

選項/生成 API、受控設定/基本工具、C/D 函式串接、契約輸入/輸出與錯誤、必要路由測試、真實模型主線與證據串接。B 為負責人，協調而不包辦別組。MCP/多代理架構文件必交，服務實作不列本輪前置條件。

## 期中加分

既有 score_performance、score API 的實作/測試，進階診斷/批次工具。若仍是 stub，保留並標未完成，不阻擋必做驗收。

## 未來／期末

完整 MCP/Agent orchestration、自主工具選擇、自動修正與終止策略等；保留全部介面/規劃，期中交藍圖。

## 子工作區

| 位置 | 負責人 / 用途 |
| --- | --- |
| [api](api/README.md) | B：HTTP 與流程 |
| [data](data/README.md) | B：曲風/程度/重點設定 |
| [planner](planner/README.md) | C：當期 LLM 模組，未來 Planner Agent |
| [verifier](verifier/README.md) | D：當期確定性工具與測試，未來 Verifier Agent |
| [scoring](scoring/README.md) | B：加分評分能力 |

[Python 型別](../contracts/models.py)、[形狀驗證](../contracts/validation.py)、[契約測試](tests/test_contracts.py) 保留，分別不是業務/音樂語意完成的證據。依 TECH_RULES 建環境與檢查，不在各 README 複製另一套命令。啟動與完整測試入口已記於 B 整合交接。

## 交付

完成必做 API/工具/測試後，由 B 按 [整合清單](../docs/team/INTEGRATION.md) 執行跨組主線、錯誤與報告驗收。詳細交付以 B 任務書為準。
