# B 任務書：Server、API、設定與工具、流程串接

[共同分級（先讀）](../../team/SCOPE.md) · [五天分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../server/README.md)

你是 B，也是專案負責人。協調整合但不替 C/D 重寫其模組。讀 [API](../../../contracts/API.md)、[Python 型別](../../../contracts/models.py)、[形狀驗證](../../../contracts/validation.py)、[規則](../../../contracts/RULES.md)、[範例](../../../contracts/examples/README.md)。

## 修改範圍

server/api/、data/、scoring/、後端入口、Python 共用依賴與整合測試；按共同 Git 邊界協調，不自行改 A/C/D 模組。本次分級不要求新增/修改 Contract 格式；若必要先列理由和影響，不為減工作量偷改 validation。

## 期中必做：實作並展示

- 提供選項 API 與生成 API，讀受控設定；請求形狀、選項組合與欄位依既有契約檢查。
- 唯一 Python HTTP 入口，將請求交 C 的生成函式；候選交 D 的確定性工具，依契約回有效譜或錯誤。這是一般函式串接，不需要 Agent orchestration 框架。
- requestId、原請求回顯、timeout/解析/驗證錯誤、去敏與手動重試行為遵守 API 文件。
- 配合 C/D 保存真實原始模型輸出與 requestId，不能只留「已攔截」而丟掉診斷證據。
- 提供真實啟動與依賴方式、少量關鍵路由測試（成功、無效請求、模型/候選失敗）；替身只在明確測試模式使用，正式路由不假成功。
- 協調 Day 3 主線整合與 KPI 量測；負責 MCP 工具/服務與未來協作藍圖、英文架構段落。藍圖必交，不要求 MCP 服務跑起來。

## 期中加分：必做完成後才實作

- 現有 score_performance 與 score API 的實作/測試，供 A 跟練結果使用。
- 更完整錯誤矩陣、批次回歸/統計、可視化診斷工具。
- 保留所有已存在評分/工具能力，不因加分分級移除。

## 未來／期末：期中提出設計

完整 MCP Client/Server/transport、自主工具選擇、Planner/Verifier 多代理執行、自動修正與終止策略。把工具輸入/輸出、設定/資料來源、錯誤與授權邊界說清楚，對應 D 真實失敗案例。不是本輪再造一個框架或重建專案。

## 前兩天交付

| 時間 | 可驗收成果 |
| --- | --- |
| Day 1 | 選定一次共用 Python HTTP 套件、設定載入與 API 入口；和 C 確認模型/憑證/費用，告知 A URL/proxy |
| Day 2 | 依契約接 generate_practice/validate_practice 介面、關鍵錯誤/測試、啟動文件與交接；不等待評分或 MCP |

C/D 未完成時可用注入替身驗路由；正式主線未接好就明確寫未整合，不回人工成功。B/A 約定端口為目標設定，實際命令完成前不假稱可執行。

## 後三天整合與測試

Day 3 合併小 PR，由內向外串一次真實 LLM→檢查→API→UI 播放，問題交原作者。Day 4 修主線錯誤、協助兩個案例、決定加分是否展示；Day 5 凍結、重現啟動、藍圖與問答。共同逐項清單見 [INTEGRATION](../../team/INTEGRATION.md)，不在本頁複製驗收門檻。

共享檢查依 TECH_RULES，新增路由測試執行方式補於工作區。已保留但非必做的 stub 不阻擋期中；不能用測試替身的成功冒充真實模型證據。交接依 [模板](../../team/HANDOFF_TEMPLATE.md) 放本目錄 HANDOFF.md。

## 可直接貼給 AI

```text
我負責 B/Server 與整合，在 codex/server-data 分支。
先讀 docs/team/SCOPE.md、docs/team/README.md、docs/team/TECH_RULES.md、docs/development/b-server/README.md，再讀相關 Contract 與骨架。
只完成期中必做：Python 選項/生成 API、既有基本工具接線、真實 LLM 流程、契約錯誤/證據與必要測試。不要為了完整架構先實作 MCP、Agent、自主工具選擇或自動修正。
保留 C/D 介面、評分與未來規劃；不改 Contract 資料格式，不刪除未來程式。契約通過語意不能放水，必要變更先列原因/影響。
C/D 未完成可在測試明確注入替身，正式路由不可假成功。遵守各組邊界、保留前端 React 和 Python 技術決策。
執行相關檢查，更新真實啟動方式，依模板交付 docs/development/b-server/HANDOFF.md；區分實作、測試替身、真實模型與未完成項目。
```
