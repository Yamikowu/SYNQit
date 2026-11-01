# D 工作區：測試與真實失敗證據

[目前實作／驗收](../docs/development/STATUS.md) · [D任務書](../docs/development/d-verifier/README.md) · [證據規則](../docs/team/SCOPE.md) · [紀錄保存政策](records/README.md)

已具備C真實原件、D正式工具與CLI重驗、至少兩個歷史失敗Log，以及新版對話／多輪驗收摘要。舊樣本與現行OpenRouter分開統計。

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

交付計畫、工具基線、真實案例/報告與缺口給 B，由 B 統整端到端驗收；D 只配合個人模組修正與診斷證據。此目錄已有原件、確定性重驗工具及真實失敗分析；Verifier Agent未實作，不能由CLI或格式檢查推定已完成。詳細步驟見 D 任務書。
