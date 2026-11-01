# D：Verification Log 與失敗診斷報告

[共同分級/證據規則](../../team/SCOPE.md) · [D 任務書](../../development/d-verifier/README.md) · [原始紀錄](../../../evaluation/records/README.md) · [改造藍圖](../mcp/README.md)

## 期中必做

從真實模型執行中完成至少兩個具體失敗分析，引用原始紀錄而非人工候選；必要欄位與判定標準只在 SCOPE 維護。解釋簡單 LLM 為何不足、已有基本工具能否檢出、未來哪個 MCP 工具/代理可改善，以及尚未驗證的限制。

保留 System 1 原始失敗，即使 Prompt 後來改善仍可追溯。沒有失敗就記實際通過與缺口、繼續測，不預填虛構 Log。曲風適切性若由人工判斷，要寫評估人與理由，不以格式通過證明。

## 期中加分

更多案例、前後版本比較、統計與圖表，資料/分母如實。

## 未來／期末

自動稽核 Log、Verifier Agent 證據鏈、Planner 自動修正成效比較。期中提出設計並保留現有能力，不要求完成實作。

2026-10-31 已完成 [Verification Log v1.0](VERIFICATION_LOG.md) 與 [逐筆正式重驗](record-review.json)，原始失敗未覆蓋；後續真實對話／D／UI及多輪驗收已完成有限樣本，見 [目前狀態與證據](../../development/STATUS.md)；聽感、乾淨環境重現及模型理解品質仍須分開確認。

自然語言擴充的真實樣本、理解／生成分階段判定與限制見 [新增 Log](NATURAL_LANGUAGE_LOG.md)，既有兩失敗原件不變。
