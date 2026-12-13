# D 工作區：測試用確定性工具（未來 Verifier Agent）

[分工與期末交付](../../docs/team/README.md) · [規則](../../contracts/RULES.md) · [評估](../../evaluation/README.md)

## 目前狀態

2026-10-31：已合併 D PR #2，service.py 已實作 validate_practice(request,candidate)，24 項工具測試通過；兩個歷史真實失敗與正式重驗見 [Verification Log](../../docs/school/verification/VERIFICATION_LOG.md)。contracts/validation.py 只做 Schema 形狀檢查；**基本格式檢查不能標為已完成 Verifier Agent**。

## 期中必做

以既有契約為基線的確定性檢查/必要測試，支援真實主線；D 主責測試、失敗診斷與 Verification Log。不能縮減既定 passed 語意或自動補候選掩蓋錯誤。真實案例與紀錄欄位依 [驗證指南](../../docs/school/verification/README.md)。

## 期中加分

獨立評估 CLI、完整矩陣自動化/報表、更完整音樂性評估工具。不要求先完成大平台才能測試。

## 未來／期末

Verifier Agent 的自主工具稽核/診斷、Planner 回饋、MCP 協作與自動反覆修正；期中提出藍圖，程式/介面/規劃全保留。

## 交付

兩位實作者負責工具與呼叫端接線，驗證者測完整流程並保存失敗／改善證據。原件到 evaluation，報告到 docs/school/verification；責任依團隊文件。
