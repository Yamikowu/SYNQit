# D 工作區：測試用確定性工具（未來 Verifier Agent）

[完整 D 任務書與 AI 指令](../../docs/development/d-verifier/README.md) · [共同分級](../../docs/team/SCOPE.md) · [規則](../../contracts/RULES.md) · [評估](../../evaluation/README.md)

## 目前狀態

2026-10-31：已合併 D PR #2，service.py 已實作 validate_practice(request,candidate)，24 項工具測試通過；兩個歷史真實失敗與正式重驗見 [Verification Log](../../docs/school/verification/VERIFICATION_LOG.md)。contracts/validation.py 只做 Schema 形狀檢查；**基本格式檢查不能標為已完成 Verifier Agent**。

## 期中必做

以既有契約為基線的確定性檢查/必要測試，支援真實主線；D 主責測試、失敗診斷與 Verification Log。不能縮減既定 passed 語意或自動補候選掩蓋錯誤。真實案例與紀錄規則只在 SCOPE 維護。

## 期中加分

獨立評估 CLI、完整矩陣自動化/報表、更完整音樂性評估工具。不要求先完成大平台才能測試。

## 未來／期末

Verifier Agent 的自主工具稽核/診斷、Planner 回饋、MCP 協作與自動反覆修正；期中提出藍圖，程式/介面/規劃全保留。

## 交付

交付基礎工具/測試、評估清單與真實失敗/分析給 B；B 驗端到端，D 修自己的工具問題並補必要證據。原始紀錄到 evaluation，報告到 docs/school/verification，詳見 D 任務書。完成實作才更新可執行命令與完成狀態。
