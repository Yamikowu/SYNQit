# A：UI / Practice

> **本輪交付依據：[角色詳細任務書](../../docs/development/a-ui/README.md)。前兩天開發、後三天整合；B 是負責人。以下為模組參考，驗收優先級以角色任務書為準。**


> 必讀：[共同技術規則](../../docs/team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


## 先讀與開始開發

[總覽](../../docs/README.md) · [團隊分工](../../docs/team/README.md)

[共用契約](../../contracts/README.md) → [API 回應](../../contracts/API.md) → [成功範例](../../contracts/examples/generation-success.json) → [現有架構](../../docs/development/architecture.md)

先用 contracts/examples 的人工資料平行開發，再接真實流程；規則以 contracts 為準。


## 責任與現況

負責需求輸入、節奏視覺、播放、跟練、結果顯示。本目錄目前只有規格，Practice 尚未實作。現有 Layout / Bind / Play 留在原位置。

## 要做什麼

- 曲風、難度、目標 BPM、focus、allowedInstruments、生成按鈕；提供 loading、失敗與手動重試。
- 先用 contracts 的固定範例實作四小節節奏格、倒數、播放線、開始/停止。
- 在瀏覽器以 Web Audio 時鐘排程音效；不要用網路或 LLM 決定即時播放時機。
- 明確將 kick/snare/hihat 對應到現有 Sample 與 Trigger，接用鍵盤/MIDI。
- 記錄 instrumentId、相對起點 timeMs，跟練結束後 POST /api/score 交給 B 的 Python 評分工具並顯示結果。
- 停止、切頁、失焦時清除播放/輸入狀態；避免重複註冊事件和殘留音符。
- 處理多次生成的過期回應；無效譜不得啟動播放。

## 修改邊界

主要新增於此目錄。A 統一處理 App.tsx、Phase2.tsx 與全域設定的必要整合。現有 Profile 在 Phase2 內部，不要只寫 localStorage 當成更新工作中狀態；透過明確介面接入。先不做大規模狀態重構。

## 輸入 / 輸出

依 contracts 接 API 與 PracticePattern；輸出 PerformanceEvent。B 提供選項/生成 API 與 P1 評分，C 提供候選譜，D 提供驗證結果。UI 不保管模型金鑰、不實作 Prompt、不另寫一份評分規則。

## 完成標準

固定範例可播放與跟練；真實生成可顯示；錯誤可理解；鍵盤可完成無硬體 Demo。執行 npm test、npm run build，並記錄瀏覽器音訊啟用、停止/重播與實際跟練檢查。時間偏差不是硬體端到端延遲證明。
