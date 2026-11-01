# B 工作區：Server、API、設定與工具、串接

[目前實作／驗收](../docs/development/STATUS.md) · [B啟動與交接](../docs/development/b-server/HANDOFF.md) · [共同分級](../docs/team/SCOPE.md) · [技術規則](../docs/team/TECH_RULES.md) · [API](../contracts/API.md)

現行文字主線使用/api/chat-practice，一次呼叫回覆與生成，支援近期上下文、本機對話與D開關。舊interpret端點僅相容保留，新UI不走理解確認流程。

## 目前狀態

2026-11-01：B選項／生成／對話／只讀證據API、設定及C／D串接已完成，入口python -m server。實際驗收與未完成項目見STATUS；scoring保留骨架，沒有/api/score路由，完整MCP／Agent未實作。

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
