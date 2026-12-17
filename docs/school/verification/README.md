# 驗證紀錄與案例指南

[期末交付要求](../../team/README.md) · [原始紀錄政策](../../../evaluation/records/README.md) · [現行 MCP 架構](../../development/architecture.md#practice-執行路徑)

## 本次要交什麼

至少三個具體 System 1 問題，每個案例都要有 System 2 工具／代理護欄的處理方式，以及可重現的前後對照。真實模型輸出與人工測試資料明確區分；沒有測得的改善標待驗。

每個案例記錄：

- caseId／requestId、日期、程式版本、模型／Prompt 版本及契約版本。
- 使用者輸入、上下文、預期結果、System 1 原始輸出與實際影響。
- 重現步驟、原件／截圖位置及已分享原件的範圍。
- 工具輸入／輸出、診斷 code／path、Verifier 決定與修正歷程。
- System 2 最後接受或拒絕的結果，及前後差異。
- 未解決問題、人工判斷理由與限制。統計說明分母，供應商故障另列。

候選修正前先保存，每輪另存。Schema 通過、音樂規則通過、意圖理解、曲風與教學效果分開評估。只有保存的原件能支持該次執行結果。

## 現有證據

- [驗證同學的期末交接與最新實測資料](../../team/驗證/期末交接.md)
- [期末三案與完整流程驗證](FINAL.md)
- [逐拍練習建議前後對照](TIMING_ADVICE.md)：兩筆命中率接近的真實跟打、逐拍 MCP 查證及錯誤引用的受控修正。
- [Verification Log v1.0](VERIFICATION_LOG.md)：歷史兩個模型失敗案例及 prompt 批次比較，尚非期末三個 System 2 改善案例。
- [逐筆重驗結果](record-review.json)：原歷史候選的正式規則檢查。
- [自然語言與多輪紀錄](NATURAL_LANGUAGE_LOG.md)：解讀／生成與修改幅度的觀察。
- [實作與驗收狀態](../../development/STATUS.md)：真實驗收及目前待確認項目。
- [歷史驗收與 runtime 摘要](../../evidence/README.md)：原始截圖與 JSON 摘要。

新增案例可在本目錄建立個別文件，從此入口連入；保留原有案例的時間與結果。
