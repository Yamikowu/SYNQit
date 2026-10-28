# D 任務書：測試、失敗診斷、Verification Log

[共同分級（先讀）](../../team/SCOPE.md) · [五天分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../server/verifier/README.md) · [評估資料](../../../evaluation/README.md)

你的主要產出是可重現的測試與真實失敗證據。server/verifier 與未來 Verifier Agent 規劃保留；**確定性檢查工具、基本格式驗證、人工評估都不能命名成已完成 Verifier Agent。**

## 讀取與修改範圍

讀 [規則](../../../contracts/RULES.md)、[Schema](../../../contracts/schema.json)、[Python 型別](../../../contracts/models.py)、[形狀驗證](../../../contracts/validation.py)、[manifest](../../../contracts/examples/manifest.json)。修改 server/verifier/、evaluation/、docs/school/verification/ 與本角色文件，不改 C Prompt/B 路由/A UI；工具接線與 B 協調。

## 期中必做：實作並展示

- 先列測試需求、預期與判定方法：正常生成、限制/邊界、實際失敗；覆蓋實際展示流程，不要求先完成全部組合批次框架。
- 支援既有 validate_practice(request,candidate) 確定性工具與測試。沿用 contracts/validation 做形狀檢查，既定規則查 RULES，不另寫一份不同數值。
- 因現有 Contract 的 passed 語意，工具回成功前須符合既定硬規則，不能只有 JSON 可解析就算通過；這是專案工程基線，不是要求完整 Agent。未知輸入不崩潰、不修改候選、不呼叫 LLM。
- 與 C 從 Day 1 開始測真實模型，保存檢查前原始回應；至少兩筆真實失敗與 Verification Log/診斷是最後期中必交。
- 區分生成錯誤、工具檢出、UI 處理與人工曲風品質；來源證據/紀錄欄位依 SCOPE，不在這裡另訂。
- 與 B 完成 MCP/Verifier Agent 改造藍圖，說明每個真實問題將由哪個工具/角色抓出與修正；英文失敗分析段落。

## 期中加分：必做完成後才實作

獨立 evaluation CLI、全參數矩陣批次、報表、統計比較、更完整音樂性評估工具或測試自動化。可以先用可重現 Python 測試/簡單呼叫取得必做結果，不必為此先造一套測試平台。已有工具與測試保留。

## 未來／期末：期中提出設計

Verifier Agent 自主挑稽核工具、LLM 輔助診斷與證據追溯、回傳 Planner Agent 修正、自動反覆驗證與 MCP 協作。規劃重試/終止策略與人工介入，不必本輪寫完整執行系統。

## 前兩天交付

| 時間 | 可驗收成果 |
| --- | --- |
| Day 1 | 測試清單、fixture 工具基線、和 C 開始真實邊界測試；人工 fixture 只測工具 |
| Day 2 | 契約內確定性工具/必要測試、已有真實紀錄與診斷初稿、交接；沒找到兩例就列缺口，Day 3–4 繼續，不能造假 |

有效/無效 fixture 應依 manifest 預期；不把人工修改候選當成模型結果。所有既定規則需有合理覆蓋，但不要求為每種曲風組合都跑付費模型。執行過/未執行/通過/失敗分開記。

## 後三天整合與測試

Day 3 與 B 驗證真實端到端，UI/模型問題交原作者；Day 4 完成兩個真實案例、Log 與藍圖改善對照；Day 5 英文診斷與問答彩排。D 不包辦其他人的模組測試。

共享命令依 TECH_RULES，模組測試與實際案例重現方式寫工作區；CLI 若未做，不寫成可用。原始紀錄在 evaluation/records，報告分析在 docs/school/verification，互相連結而不複製規則。交接依 [模板](../../team/HANDOFF_TEMPLATE.md) 放本目錄 HANDOFF.md。

## 可直接貼給 AI

```text
我負責 D/測試、失敗診斷與 Verification Log（未來 Verifier Agent），在 codex/verifier 分支，B 是負責人。
先讀 docs/team/SCOPE.md、docs/team/README.md、docs/team/TECH_RULES.md、docs/development/d-verifier/README.md，與連結契約及現有驗證工具骨架。
只完成期中必做：測試計畫、既有契約內確定性工具/必要測試、真實模型失敗紀錄與分析、未來 MCP/多代理藍圖。不要把格式檢查當 Verifier Agent，不先實作自主稽核/自動修正迴圈。
人工 fixtures 只能驗工具；至少兩個模型失敗必須有 C 的真實原始回應。缺資料就記缺口並與 C 配合，不能捏造或改輸出假冒。
保留現有程式/介面/未來規劃，不改 Contract 格式或默默縮減 passed 的語意；必要變更先列原因/影響。CLI/批次框架是加分。
執行相關檢查，原始證據與報告分開保存，依模板寫 docs/development/d-verifier/HANDOFF.md，清楚分級、標示實際完成及未執行檢查。
```
