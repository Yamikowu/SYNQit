# D：Verifier / 生成譜驗證

## 先讀與開始開發

[總覽](../../docs/README.md) · [團隊分工](../../docs/team/README.md)

[Schema](../../contracts/schema.json) → [驗證規則](../../contracts/RULES.md) → [有效／無效範例](../../contracts/examples/README.md) → [評估任務](../../evaluation/README.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


## 責任

檢查 Planner 產生的候選譜是否有效、符合需求；目前未實作，期中先做確定性程式檢查，不等同完成 Verifier Agent。

## 要做什麼

- 與團隊先訂難度限制和必要保留拍點，形成明確規則。
- 依 contracts 提供 validatePractice(source, request, candidate)。不改寫輸入、不呼叫模型，不默默修正失敗資料。
- 檢查欄位、型別、有限數值、四小節範圍、允許樂器、velocity、重複事件、要求的 BPM/拍號，以及已定義的難度/保留拍點。
- 回傳 passed 和具 code/path/message 的錯誤清單；B 負責 HTTP 回應與流程，C 負責生成修正。
- 不能用格式通過推論音樂品質通過；主觀音樂性由 evaluation 的人工評估另列。
- 和 B 合作定義未來 MCP 驗證工具與 Verifier Agent 使用流程。

## 驗收與範圍

用 evaluation/fixtures 的有效/無效資料驗證每條規則，包含時間窗/數值邊界。通過才允許 API 回傳可播放譜；測試需證明失敗有具體定位。期中先回傳失敗，不必做 Planner 自動修正循環。正式失敗分析與模型評估見 evaluation/README.md。
