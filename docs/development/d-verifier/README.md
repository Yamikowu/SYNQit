# D 任務書：測試、失敗診斷、Verification Log

[共同分級（先讀）](../../team/SCOPE.md) · [團隊分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../server/verifier/README.md) · [評估資料](../../../evaluation/README.md)

你的主要產出是可重現的測試與真實失敗證據。server/verifier 與未來 Verifier Agent 規劃保留；**確定性檢查工具、基本格式驗證、人工評估都不能命名成已完成 Verifier Agent。**

## 讀取與修改範圍

讀 [規則](../../../contracts/RULES.md)、[Schema](../../../contracts/schema.json)、[Python 型別](../../../contracts/models.py)、[形狀驗證](../../../contracts/validation.py)、[manifest](../../../contracts/examples/manifest.json)。修改 server/verifier/、evaluation/、docs/school/verification/ 與本角色文件，不改 C Prompt/B 路由/A UI；工具接線與 B 協調。

## 期中必做：實作並展示

- 先列測試需求、預期與判定方法：正常生成、限制/邊界、實際失敗；覆蓋實際展示流程，不要求先完成全部組合批次框架。
- 支援既有 validate_practice(request,candidate) 確定性工具與測試。沿用 contracts/validation 做形狀檢查，既定規則查 RULES，不另寫一份不同數值。
- 因現有 Contract 的 passed 語意，工具回成功前須符合既定硬規則，不能只有 JSON 可解析就算通過；這是專案工程基線，不是要求完整 Agent。未知輸入不崩潰、不修改候選、不呼叫 LLM。
- 與 C 直接測真實模型，保存檢查前原始回應；至少兩筆真實失敗與 Verification Log/診斷是最後期中必交。
- 區分生成錯誤、工具檢出、UI 處理與人工曲風品質；來源證據/紀錄欄位依 SCOPE，不在這裡另訂。
- 與 B 完成 MCP/Verifier Agent 改造藍圖，說明每個真實問題將由哪個工具/角色抓出與修正；英文失敗分析段落。

## 期中加分：必做完成後才實作

獨立 evaluation CLI、全參數矩陣批次、報表、統計比較、更完整音樂性評估工具或測試自動化。可以先用可重現 Python 測試/簡單呼叫取得必做結果，不必為此先造一套測試平台。已有工具與測試保留。

## 未來／期末：期中提出設計

Verifier Agent 自主挑稽核工具、LLM 輔助診斷與證據追溯、回傳 Planner Agent 修正、自動反覆驗證與 MCP 協作。規劃重試/終止策略與人工介入，不必本輪寫完整執行系統。

## 模組完成與交付給 B

- 不等完整 UI：先以共用 fixture 測既定工具規則，再取得 C 的真實模型輸出做失敗診斷。
- 交可供 B 呼叫的確定性工具/必要測試、測試清單、真實執行紀錄與兩個失敗分析/Log；尚缺證據明列缺口，不能用人工資料代替。
- 接口與證據可獨立檢查，不需自己接通全系統或先做 CLI/批次平台。
- 依 [交接模板](../../team/HANDOFF_TEMPLATE.md) 寫本目錄 HANDOFF.md 與 PR，提供案例重現方式、實測/未測範圍與需要 C/B 配合的事項。

## 交付後的配合

B 負責端到端整合與整體測試。你提供測試/診斷證據和驗收建議，收到 B 回報時修自己的工具/測試，不包辦四人的模組測試或跨組接線。真實模型案例可繼續與 C 配合，但不是指定共同整合時段。

命令依 TECH_RULES，模組/案例重現方法寫工作區；原始資料到 evaluation/records，報告分析到 docs/school/verification。沒有完成的 CLI 不標可用。

## 可直接貼給 AI

```text
我負責 D/測試、失敗診斷與 Verification Log（未來 Verifier Agent），在 codex/verifier 分支，B 是負責人。
我的交付是自己的完整必做模組、測試與 HANDOFF；B 負責跨組整合與端到端驗收，不要替其他組實作或等待全系統完成才交件。
先讀 docs/team/SCOPE.md、docs/team/README.md、docs/team/TECH_RULES.md、docs/development/d-verifier/README.md，與連結契約及現有驗證工具骨架。
只完成期中必做：測試計畫、既有契約內確定性工具/必要測試、真實模型失敗紀錄與分析、未來 MCP/多代理藍圖。不要把格式檢查當 Verifier Agent，不先實作自主稽核/自動修正迴圈。
人工 fixtures 只能驗工具；至少兩個模型失敗必須有 C 的真實原始回應。缺資料就記缺口並與 C 配合，不能捏造或改輸出假冒。
保留現有程式/介面/未來規劃，不改 Contract 格式或默默縮減 passed 的語意；必要變更先列原因/影響。CLI/批次框架是加分。
執行相關檢查，原始證據與報告分開保存，依模板寫 docs/development/d-verifier/HANDOFF.md，清楚分級、標示實際完成及未執行檢查。
```
