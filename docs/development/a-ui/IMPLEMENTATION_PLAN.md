# A／Practice 前端實作計畫與對照

狀態：A 必做的前端程式與自動測試已實作；人工模式已做部分瀏覽器檢查，真實後端與完整人工驗收待 B／使用者補齊。實際證據見 [HANDOFF](HANDOFF.md)，啟動與接線見 [Practice README](../../../src/practice/README.md)。本頁不代替 [SCOPE](../../team/SCOPE.md) 或 [Contract](../../../contracts/README.md)。

## 已確認的設計

- 採節奏格、Practice 獨立設計與深色音樂工作台。炭黑背景、深灰面板、萊姆綠主按鈕，鼓聲以顏色與文字共同辨識。
- 至少 1024px 使用 280px 左側條件欄與右側結果；更窄時直排。四小節卡至少 1280px 排成兩欄，其餘單欄；格線最小 360px，只在譜面區橫向捲動。
- 五項表單條件、選項與數值依共用契約，初始值沿用共用 request；必要鼓聲隨 focus 自動加入並鎖定。
- 結果含原始條件、四小節事件、說明與生成紀錄。修改草稿後保留舊結果並標明「上次生成結果」，不變更舊譜速度。
- 生成中鎖表單、可取消；新生成清除舊播放結果。手動重試使用新 ID，網路失敗不 fallback 人工資料。

## 實作架構

```mermaid
flowchart TD
    App[App 導覽與 active] --> Page[Practice 工作台]
    Page --> Flow[usePractice 非同步流程]
    Flow --> Form[條件表單]
    Flow --> API[PracticeApi]
    API --> HTTP[HTTP adapter]
    API --> Fixture[受限人工 adapter]
    HTTP --> Guard[共用 Schema 與請求對帳]
    Fixture --> Guard
    Guard --> Result[已接受結果]
    Result --> Grid[四小節節奏格與說明]
    Result --> Player[PracticePlayer]
    Player --> Audio[音訊時鐘排程與內建 Sample]
```

程式集中 `src/practice/`；App 僅加入入口、首次掛載及 active。沿用 React、TypeScript、Vite、Vitest 與內建音色，新增 Ajv、React Testing Library、jsdom。既有演奏播放器、Layout／Profile、Contract 與後端不變。

`PracticeApi` 的 `getOptions(signal)`／`generate(request, signal)` 對應契約既有的兩個 HTTP 端點。Ajv 使用 Draft 2020-12，直接驗 `$defs`，不轉型、不補值、不刪欄位；正式音樂語意檢查由後端完成，前端另檢查關聯 ID、條件回顯及播放資料一致性。

人工模式固定共用範例的音樂條件，只同步替換請求 ID。`VITE_PRACTICE_MODE` 預設 http；`VITE_API_BASE_URL` 與開發 proxy 的 `PRACTICE_API_PROXY_TARGET` 接線方式在工作區文件維護。API 金鑰僅在後端。

## 音訊與生命週期

- 預載並解碼三個內建音檔，使用者手勢建立／resume AudioContext，音檔可獨立重試。
- 每次播放以 `currentTime + 0.05` 秒作起點，依契約 beat／BPM 排入整份譜，沿用既有力度增益曲線。
- 結束取完整四小節與最後音尾的較晚者。停止／重播清除已啟動與尚未發聲的全部聲源，舊 session 的完成通知失效。
- 切頁停止並取消待回應請求，保留完成結果；失焦或隱藏分頁停止但不自動重播。卸載清理聲源、請求、計時器與 AudioContext，測試含 StrictMode。

## 分階段驗收

| 階段 | 實作 | 目前證據 |
| --- | --- | --- |
| 1 | Practice 入口、介面、Schema、人工模式 | 已實作；自動測試驗證首次掛載、保留狀態與契約邊界。 |
| 2 | 表單、獨立視覺、四小節與說明 | 已實作；元件測試與 Zen 桌面人工模式檢查。 |
| 3 | 預載、啟用、播放／停止／重播 | 已實作；Web Audio 替身驗排程與取消，Zen 確認啟用／播放狀態，實際聽感未量測。 |
| 4 | HTTP、取消、錯誤恢復 | 已實作；HTTP 替身驗證，真實 B API 未接通。 |
| 5 | 回歸與交接 | 自動檢查與交接文件已提供；未完成的瀏覽器項目在 HANDOFF 明列。 |

鍵盤／MIDI 跟練、評分、倒數與播放線依 SCOPE 為加分；Agent、MCP、匯入與個人化留後續。B 收件後負責真實模型主線與全系統驗收，A 修回報的前端模組缺陷。
