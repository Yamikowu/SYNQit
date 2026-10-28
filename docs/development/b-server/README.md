# B 任務書：Server、API、設定與工具、流程串接

[共同分級（先讀）](../../team/SCOPE.md) · [團隊分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../server/README.md)

你是 B，也是專案負責人。你負責跨組整合與整體驗收；C/D 交付可獨立驗證的模組，個別缺陷可回報作者修正。讀 [API](../../../contracts/API.md)、[Python 型別](../../../contracts/models.py)、[形狀驗證](../../../contracts/validation.py)、[規則](../../../contracts/RULES.md)、[範例](../../../contracts/examples/README.md)。

## 修改範圍

server/api/、data/、scoring/、後端入口、Python 共用依賴與整合測試；開發階段按共同 Git 邊界；整合時可修改跨模組接線/配置，個別邏輯問題優先回報原作者。本次分級不要求新增/修改 Contract 格式；若必要先列理由和影響，不為減工作量偷改 validation。

## 期中必做：實作並展示

- 提供選項 API 與生成 API，讀受控設定；請求形狀、選項組合與欄位依既有契約檢查。
- 唯一 Python HTTP 入口，將請求交 C 的生成函式；候選交 D 的確定性工具，依契約回有效譜或錯誤。這是一般函式串接，不需要 Agent orchestration 框架。
- requestId、原請求回顯、timeout/解析/驗證錯誤、去敏與手動重試行為遵守 API 文件。
- 配合 C/D 保存真實原始模型輸出與 requestId，不能只留「已攔截」而丟掉診斷證據。
- 提供真實啟動與依賴方式、少量關鍵路由測試（成功、無效請求、模型/候選失敗）；替身只在明確測試模式使用，正式路由不假成功。
- 負責跨組主線整合與 KPI 量測；負責 MCP 工具/服務與未來協作藍圖、英文架構段落。藍圖必交，不要求 MCP 服務跑起來。

## 期中加分：必做完成後才實作

- 現有 score_performance 與 score API 的實作/測試，供 A 跟練結果使用。
- 更完整錯誤矩陣、批次回歸/統計、可視化診斷工具。
- 保留所有已存在評分/工具能力，不因加分分級移除。

## 未來／期末：期中提出設計

完整 MCP Client/Server/transport、自主工具選擇、Planner/Verifier 多代理執行、自動修正與終止策略。把工具輸入/輸出、設定/資料來源、錯誤與授權邊界說清楚，對應 D 真實失敗案例。不是本輪再造一個框架或重建專案。

## 自己的模組交付

- 建立唯一 Python HTTP 服務、受控設定/基本工具、契約錯誤處理與必要路由測試，記錄真實啟動/依賴。
- C/D 尚未交付時，可在路由測試明確注入替身，不在正式服務默默假成功。
- 保留既有 generate_practice / validate_practice / score_performance 介面與分級；不為整合擅改 Contract。
- 在本目錄依 [交接模板](../../team/HANDOFF_TEMPLATE.md) 記錄自身模組狀態，方便檢查而非制定日期門檻。

## 你負責的整合與驗收

你接收 A/C/D 的分支、介面與 HANDOFF，合併並處理跨模組接線/配置，完成真實 LLM→檢查→API→UI 顯示播放。端到端測試與整體展示由你負責，不要求組員先各自完成全系統。

依 [整合清單](../../team/INTEGRATION.md) 驗證主線、錯誤、證據、KPI 與藍圖；遇模組邏輯缺陷回報原作者修，必要時可修改整合入口/proxy，避免被檔案分工卡住。必做穩定後才決定加分，不刪現有程式或規劃。

共享檢查依 TECH_RULES，新增路由測試方式寫工作區。端到端未跑就標未執行，不把替身成功當真實流程。

## 可直接貼給 AI

```text
我負責 B/Server 與整合，在 codex/server-data 分支。
我負責跨組整合與全系統驗收；A/C/D 只交付各自模組、測試與說明，必要時回報原作者修正。
先讀 docs/team/SCOPE.md、docs/team/README.md、docs/team/TECH_RULES.md、docs/development/b-server/README.md，再讀相關 Contract 與骨架。
只完成期中必做：Python 選項/生成 API、既有基本工具接線、真實 LLM 流程、契約錯誤/證據與必要測試。不要為了完整架構先實作 MCP、Agent、自主工具選擇或自動修正。
保留 C/D 介面、評分與未來規劃；不改 Contract 資料格式，不刪除未來程式。契約通過語意不能放水，必要變更先列原因/影響。
C/D 未完成可在測試明確注入替身，正式路由不可假成功。遵守各組邊界、保留前端 React 和 Python 技術決策。
執行相關檢查，更新真實啟動方式，依模板交付 docs/development/b-server/HANDOFF.md；區分實作、測試替身、真實模型與未完成項目。
```
