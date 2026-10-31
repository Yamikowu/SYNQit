# D 工作區：測試與真實失敗證據

> 2026-10-31 整合：已有 C 原始紀錄與 D 正式重驗；[Verification Log](../docs/school/verification/VERIFICATION_LOG.md) 列兩案例與分母。`python -m evaluation.verify_records` 可重現，不會重新呼叫模型。下方骨架描述為初始任務狀態。

[完整 D 任務書與 AI 指令](../docs/development/d-verifier/README.md) · [共同分級與證據規則](../docs/team/SCOPE.md) · [技術/命令](../docs/team/TECH_RULES.md)

## 期中必做

測試清單、真實模型原始紀錄、至少兩個失敗診斷與 Verification Log，與 C/B 對齊 request/版本，和 A 驗整體錯誤處理。證據欄位與判定規則只引用 SCOPE 和 contracts，不在此重寫。D 不包辦各組模組測試。

- [fixtures](fixtures/README.md)：人工有效/無效資料，測工具，不當模型證據。
- [records](records/README.md)：去敏後的真實執行原件，保留解析失敗/無效候選。
- [報告分析](../docs/school/verification/README.md)：引用原件寫診斷，不偽造結果。

## 期中加分

獨立 CLI、全矩陣/批次自動化、報表與更廣統計。已有腳本/紀錄保留；這些未完成不阻止手動或小測試入口進行真實評估。

## 未來／期末

Verifier Agent 的自主稽核與 Planner 修正、多代理回歸平台。期中交設計，不把一般測試或格式檢查稱為完整 Agent。

## 時程與狀態

交付計畫、工具基線、真實案例/報告與缺口給 B，由 B 統整端到端驗收；D 只配合個人模組修正與診斷證據。此目錄目前僅有規格與 Python package 骨架，沒有宣稱已取得兩個真實失敗或完成 Agent。詳細步驟見 D 任務書。
