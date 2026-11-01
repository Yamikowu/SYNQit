# A／Practice 前端交接

> 歷史作者交接：下文為PR #1交付時點，未建立PR等敘述不代表現況。#1已Merged至main；新功能與跨組驗收以 [STATUS](../STATUS.md) 為準。


> B 整合補記（2026-10-31）：本交接對應 #1 `7e8c376`，已合併整合分支。下方未提交／未建立 PR 為交付前歷史；目前狀態與新增驗收見 [B 交接](../b-server/HANDOFF.md)。

依 [交接模板](../../team/HANDOFF_TEMPLATE.md) 記錄；範圍依 [SCOPE](../../team/SCOPE.md)，資料格式與數值依 [Contract](../../../contracts/README.md)。

## 角色與版本

- 角色：A／UI 與播放。
- 工作分支：`syu`；基於目前 HEAD `814906d`。此次改動尚在工作目錄，未建立 commit／PR，未替 B 合併或整合。
- 模組狀態：程式已實作，可透過人工模式及模組測試獨立驗證；完整瀏覽器人工驗收尚有缺項。
- 整體接線狀態：未整合。真實 Python API／LLM 與端到端驗收由 B 接手。
- 紀錄日期：2026-10-28（Asia/Taipei）。

## 分級交付

| 級別 | 工作 | 實際狀態與證據 | 未完成影響 |
| --- | --- | --- | --- |
| 期中必做 | 條件表單、四小節格、說明與狀態 | 已實作；元件測試與 Zen 桌面人工模式檢查。 | 真實條件生成待 B API。 |
| 期中必做 | HTTP／人工 adapter 與資料邊界 | 已實作；HTTP 測試替身涵蓋成功、錯誤、無效資料與請求對帳。 | 尚無真實後端執行證據。 |
| 期中必做 | 預載／啟用／播放／停止／重播 | 已實作；Web Audio 替身驗排程、力度、取消與 session。Zen 確認啟用與播放狀態。 | 實際可聽品質、停止／重播聽感仍待人工確認。 |
| 期中必做 | 取消、過期回應、切頁／失焦、StrictMode | 已實作；流程／播放器／入口測試。 | 瀏覽器完整操作回歸仍待補。 |
| 期中加分 | MIDI／鍵盤跟練、倒數、播放線、評分 | 本輪未新增；既有程式／介面保留。 | 不阻擋必做交付。 |
| 未來／期末 | Agent／MCP、匯入、個人化 | 本輪未實作；既有設計保留。 | 不列 A 的本輪前置條件。 |

修改範圍：`src/practice/`、必要的 `src/App.tsx` 與入口測試、`vite.config.ts`、`package.json`／lockfile、`.env.example`、A 的文件。`contracts/`、`server/`、既有演奏播放器、Sample 原件與 Layout／Profile 格式未修改。沒有 Contract 變更需求。

新增依賴：Ajv 8.20.0（runtime）、React Testing Library 16.3.3、jsdom 30.1.3（dev）。未新增路由、全域狀態或後端框架。

## 重現與操作

Node 與安裝依 [TECH_RULES](../../team/TECH_RULES.md)。本次檢查使用 macOS 27.0.1、Node v24.22.1。

```sh
nvm use
npm ci
VITE_PRACTICE_MODE=fixture npm run dev
```

1. 開啟 Vite 顯示的網址，進入 Practice。畫面應顯示「人工範例，非 AI 生成」，固定條件不能修改。
2. 按「載入人工範例」，確認四小節、原始條件、80 BPM 與說明；三列音色分別為 Kick、Snare、Hi-Hat。
3. 等待音檔載入，按「啟用聲音」，再播放。測停止、從頭重播、切頁後返回；結果保留但不自動播放。
4. 人工範例只代表共用 request 的固定條件，不代表已呼叫模型。真實模式錯誤不回退人工資料。

完整使用、環境變數與模組說明見 [工作區 README](../../../src/practice/README.md)。本輪曾以獨立 `127.0.0.1:5176` 來源啟動，避免操作其他來源的既有存檔；未寫入 Layout／Profile。

## 提供 B 的接線資料

- `PracticeApi`：`getOptions(signal?) -> Promise<OptionsResponse>`、`generate(request, signal?) -> Promise<GenerationResponse>`。
- HTTP：`createHttpApi(baseUrl?, fetcher?)`，只接既有 `GET /api/practice-options` 與 `POST /api/generate-practice`。
- `VITE_PRACTICE_MODE=http` 為預設；`VITE_API_BASE_URL` 留空走同源，或指定後端 origin／前綴（末尾不加 `/api`）。使用本機 proxy 時，base 留空，`PRACTICE_API_PROXY_TARGET` 設 B 提供的實際目標。
- 設定變更後重啟 Vite；正式建置的 VITE_ 變數於 build 時決定。前端不持有模型金鑰。
- B 需提供真實啟動命令、API 位址與同源／CORS 策略，接上 C／D 後驗證真實條件生成與播放。這個外部缺項不影響目前模組測試。
- 成功回應須符合共用契約、回顯 request 與 IDs 對帳。合法生成失敗保留 ApiFailure；選項失敗使用 PracticeApiError，帶原 failure。連線／非 JSON／契約／設定錯誤使用前端 PracticeClientError，不編造後端 code。
- 表單草稿與結果 request 分開保存；重新生成或重試有新 ID。取消與晚到回應會失效，不修改結果補成功。
- 目前共享首頁／歷史架構文件仍有舊狀態描述；B 合併時可依本交接統一專案整體狀態，不能把 A 的人工模式視為整體已接通。

## 自動檢查結果

| 命令／操作 | 實際結果 | 證明範圍與限制 |
| --- | --- | --- |
| `npm run contracts:check` | 通過；26 definitions、16 fixtures。 | 共用型別、fixtures 與參考規則；不是完成 D／B 的證據。 |
| `npm test` | 通過，10 個檔案、58 項測試。 | 含既有 28 項與新增 30 項；HTTP／Web Audio 為明確替身，元件為 jsdom。 |
| `npm run build` | 通過，TypeScript 與 Vite 產生 dist。 | 不代表真實 API／硬體或出聲已驗收。 |
| `git diff --check` | 通過。 | 差異格式檢查。 |

新增測試涵蓋：契約與 HTTP 狀態衝突、未知模式、固定人工條件、無 fallback、請求對帳、BPM／必要樂器、雙送出、取消後晚到成功／錯誤、非預期 AbortError 後重試、切頁保留結果、adapter 更換、StrictMode、首次掛載、音色／力度／音訊排程、完整長度／音尾、未來聲源停止、舊 session 失效與預載重試。

## 瀏覽器操作結果

實測使用目前電腦的 Zen 瀏覽器，版本未取得；獨立本機人工模式，未授權 MIDI 或麥克風。

| 操作 | 結果與限制 |
| --- | --- |
| 既有首頁與 Practice 入口 | 確認原有 Layout 首頁與新增入口可見。 |
| 人工資料標示與鎖定表單 | 確認「人工範例，非 AI 生成」、固定條件與載入操作。 |
| 四小節格與說明 | 確認四張小節卡、三列音色、拍點、原始條件、80 BPM 與人工說明；桌面截圖已目視檢查。 |
| 音檔預載／音訊啟用 | 確認瀏覽器顯示「音檔已就緒」與「聲音已啟用」。 |
| 播放 | 確認真實瀏覽器進入「正在播放四小節練習」，播放按鈕停用、停止啟用；未取得實體輸出錄音或聽感量測。 |
| 瀏覽器重播／停止／失焦／切頁 | 自動測試已通過；原生操作後續遇到外部 UI 狀態變更，未取得足夠連續瀏覽器證據，列待補。 |
| 窄畫面、水平捲動與鍵盤完整操作 | CSS 與可及性結構已實作，尚未完成瀏覽器逐項操作驗收。 |
| 真實 API／模型流程 | 未執行，尚無已完成的 B／C／D 真實主線。 |
| MIDI／端到端延遲 | 未執行，本輪無硬體驗收或延遲數值。 |

瀏覽器控制服務最初不可用、原生 Chrome 控制逾時；後改用 Zen 完成上表部分項目。不能把網頁音訊狀態或 Web Audio 替身冒充實際可聽品質。

## 已知限制與下一步

1. B 收件後接通真實 API，依 INTEGRATION 驗證模型→檢查→UI。A 配合修自己的 UI／adapter／播放缺陷。
2. 補實際聽感、停止／重播、切頁／失焦、窄畫面與鍵盤操作，將環境及觀察記入本頁；如有問題先修必做。
3. npm 安裝回報依賴樹共有 5 個 advisory（1 low、2 moderate、2 high）；本次未執行全面 audit／升級既有框架，來源與修補策略仍待專案維護者檢查。
4. 完成剩餘人工驗收後再建立交付 commit／PR。加分與未來功能依共同範圍另行安排，不以假分數或人工模型紀錄補齊。
