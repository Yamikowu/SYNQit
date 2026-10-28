# C：Planner / LLM 生成

## 先讀與開始開發

[總覽](../../docs/README.md) · [團隊分工](../../docs/team/README.md)

[資料型別](../../contracts/index.ts) → [規則](../../contracts/RULES.md) → [來源](../../contracts/examples/song-excerpt.json) → [候選輸出](../../contracts/examples/planner-candidate.json)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


## 要做什麼

- 和 B 確認執行環境，串接一家 LLM；金鑰由後端環境讀取，不放前端或 Git。
- 設計版本化 Prompt，輸入來源鼓譜、難度、目標 BPM 與明確限制。
- 要求結構化 PracticePattern 與改編說明，不編造歌曲、Sample 或內部 Trigger ID。
- 解析輸出，區分模型拒絕、API 失敗與解析失敗；把可驗證候選結果交給 D。
- 回傳模型名稱、Prompt 版本與必要 request 資訊，供 D 重現評估。原始回應保存方式與 D 約定並排除敏感資料。
- 根據 D 的測試結果改善 Prompt，保留前後版本，不能覆蓋掉原始失敗證據。

## 介面與邊界

依 contracts 提供 generatePractice；B 呼叫此模組，UI 不直接呼叫模型。不要自己開第二個 HTTP 入口、寫評分器或改 UI。格式解析不取代 D 的語意/難度驗證。期中不需自主工具選擇與自動重試修正。

## 驗收

用共用來源完成真實模型呼叫，可輸出候選譜與說明；錯誤可辨識；能提供真實測試紀錄。模型呼叫測試與無網路的解析測試分開，紀錄實際模型與 Prompt 版本。
