# D：真實執行原始紀錄

[驗證案例指南](../../docs/school/verification/README.md) · [評估入口](../README.md) · [報告分析](../../docs/school/verification/README.md)

必做：保存真實模型原始回應、對應請求/版本與檢查/人工判定，依上方驗證案例指南；不覆蓋原始失敗，不提交秘密。模型不可用時如實列缺口，不用 fixture 冒充。

加分：批次/比較紀錄；未來：代理工具呼叫與修正證據鏈。設計與現有紀錄保留，沒有實際執行不得預填通過或失敗。


## Git 與日常紀錄

新生成紀錄預設由 `.gitignore` 排除，仍完整保存在本機；不修改服務保存路徑，不移走或刪除任何原件。已追蹤的歷史證據不受忽略規則影響，仍會推送，也可繼續重現既有 Verification Log。

本輪的 `practice.sqlite3` 與其 WAL／SHM 檔也留在本機，保存評分、重送 ID 與已查證建議。每次建議的不可覆寫證據位於 `<attemptId>/advice/<run requestId>/`，含兩角色 prompt、輸入、原文、工具查詢、Host 診斷及結果。`python -m evaluation.verify_practice` 會另建 `system2-<ID>/`，保存獨立測試資料庫與三案例證據，明示受控模型注入。

要交付新案例時，先逐筆檢查原文是否包含金鑰、個人資料或供應商帳號資訊，確認要分享的範圍；分析／去敏摘要與必要截圖放 `docs/school/verification/` 或 `docs/evidence/runtime/`。摘要須清楚區分已隨 Git 提供的原件和僅留本機的原件，不能宣稱另一位組員只靠摘要即可完整重現。

若確定需要隨 Git 分享原始證據，審查後以 `git add -f <指定檔案>` 精準加入；不要對整個目錄強制加入。需去敏時另建並標示分享副本，不覆寫原件。`.gitignore` 不會移除已追蹤檔案，仍需審查這些檔案的修改。
