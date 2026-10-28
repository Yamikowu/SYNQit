# B 工作區：Server、API、設定與工具、串接

[完整 B 任務書與 AI 指令](../docs/development/b-server/README.md) · [共同分級](../docs/team/SCOPE.md) · [技術/環境與檢查](../docs/team/TECH_RULES.md) · [API](../contracts/API.md)

## 目前狀態

目前有 Python 型別/Protocol、Schema 形狀檢查、契約測試，以及生成/驗證/評分的 service.py 骨架。三個 service 仍拋 NotImplementedError；沒有已完成 HTTP、LLM、Practice 或完整 MCP。npm run dev 只啟動前端。這次文件整理不改程式，不把骨架描述為成品。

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

[Python 型別](../contracts/models.py)、[形狀驗證](../contracts/validation.py)、[契約測試](tests/test_contracts.py) 保留，分別不是業務/音樂語意完成的證據。依 TECH_RULES 建環境與檢查，不在各 README 複製另一套命令。B 完成 HTTP 後補本頁真實啟動/測試入口。

## 交付

前兩天交可接線的必做 API/工具/測試與交接；後三天按 [整合清單](../docs/team/INTEGRATION.md) 協調主線、錯誤、報告。詳細交付以 B 任務書為準。
