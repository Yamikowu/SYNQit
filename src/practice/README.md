# A 工作區：Practice UI 與播放

[目前實作／驗收](../../docs/development/STATUS.md) · [多輪對話](../../docs/development/conversation.md) · [本次分工](../../docs/team/README.md) · [歷史 UI 驗收](../../docs/evidence/README.md#practice-ui) · [Contract](../../contracts/README.md)

## 現況

Practice 將操作分成選節奏、跟打、看結果。可匯入 MIDI、用 AI 建立節奏，或在人工範例模式載入固定譜面。四小節鼓譜就緒後，先啟用聲音，再用鍵盤或 MIDI Pad 跟打。評分和下一輪建議出現在鼓譜下方，過去的紀錄可從頁首開啟。

AI 對話會保存近期上下文、選取譜面與歷史律動於瀏覽器。跟打評分、建議與歷程由 FastAPI 提供。軟體與實機驗收範圍見 [期末驗證](../../docs/school/verification/FINAL.md)。

跟打評分後可在「分級練習」選原譜的單一鼓件。以小鼓為例，從慢速主要拍點開始，依序加回完整小鼓、恢復原速，再打完整原譜。系統會合併相同的級別。每級至少 80% 的譜面拍點要落在 ±30 ms 內，而且沒有多打，達標後才會顯示「下一級」。這些練習由程式使用原譜組成，評分沿用原本的歷程；可用「返回最初原譜與成績」結束分級練習。

## 啟動

環境與安裝依 [TECH_RULES](../../docs/team/TECH_RULES.md)，使用專案指定 Node 版本與 `npm ci`。人工模式可直接執行：

```sh
VITE_PRACTICE_MODE=fixture npm run dev
```

Windows PowerShell 可先設定 `$env:VITE_PRACTICE_MODE="fixture"`，再執行 `npm run dev`。或依根目錄 `.env.example` 建立自己的 `.env.local`（不提交）。開啟終端網址，點導覽列的 Practice。

人工範例為 Rock／初學／80 BPM／穩定反拍／Kick + Snare + Hi-Hat。按「載入人工範例」與「啟用聲音」後，可選「聽示範」，也可在「選擇輸入」選「鍵盤」。人工範例模式在綁定頁無可用鍵位時提供 F／J／K。切離 Practice、視窗失焦或隱藏分頁會停止。

兩種模式都能沿用「綁定與聲音」的鍵盤設定。鼓件由內建音色、名稱或已設定的 MIDI Note 辨識，也可在綁定頁指定「練習用鼓件」。MIDI 檔案會自動套用 AD2 或 General MIDI 對應，可在匯入預覽切換鼓組或調整指定音符。

選擇工作空間的 Sample 或 MIDI Out 後，可以在匯入設定區直接按「試聽跟打譜」。連線 MIDI Out 時也可「試聽原 MIDI」，保留被三鼓件跟打譜略過的音符。正式模式選「用 AI 建立節奏」後，可以輸入練習需求或在「進階設定」直接選條件，通過規則檢查後可在原區塊試聽。AI 對話、D 確定性檢查與技術資訊各有折疊區。改選來源或建立新節奏失敗時，目前可練的鼓譜仍保留。

## B 的 HTTP 接線

未設定模式時使用 HTTP；不會在錯誤後切換人工成功。

| 環境變數 | 用途 |
| --- | --- |
| `VITE_PRACTICE_MODE=http` | 使用真實選項／生成 API；未知模式會顯示設定錯誤。 |
| `VITE_API_BASE_URL` | 可留空走同源；也可指定後端 origin 或前綴路徑，末尾不要加 `/api`。 |
| `PRACTICE_API_PROXY_TARGET` | 本機 Vite 的 `/api` proxy 目標，依後端實際服務位址設定。使用 proxy 時將 API base 留空。 |

選項使用 `GET /api/practice-options`。對話使用 `POST /api/chat-practice`，固定條件使用 `POST /api/generate-practice`；跟打使用評分、建議及歷程端點。路徑、回應與錯誤依 [API](../../contracts/API.md)；更改環境變數後重啟 Vite，正式 build 的 VITE_ 設定在建置時決定。上述前端變數只放公開設定，模型金鑰不得放入。

`api.ts` 提供 `PracticeApi` 與 `createHttpApi(baseUrl?, fetcher?)`：

```ts
getOptions(signal?: AbortSignal): Promise<OptionsResponse>
generate(request: PracticeRequest, signal?: AbortSignal): Promise<GenerationResponse>
```

生成的合法 API 失敗保留 `ApiFailure`；選項 API 失敗拋出保留原回應的 `PracticeApiError`。連線、非 JSON、契約與設定問題使用 `PracticeClientError`，不編造後端 error.code。HTTP status 與 body 必須符合既有契約。

Ajv 直接驗證共用 Schema 的對應定義；成功結果另與送出請求對帳，檢查播放資料的一致性，不自行補音符或排序掩蓋錯誤。正式完整音樂語意檢查仍在 D／B；前端不產生 validation.passed，也不宣稱硬規則通過就證明曲風品質。

## 模組

- `Practice.tsx`／`PracticeForm.tsx`／`PatternGrid.tsx`：頁面、條件與三列鼓聲的十六分音符格線。
- `usePractice.ts`：選項、生成、取消、非同步序號與音訊狀態。表單草稿與已接受結果分開保存。
- `api.ts`／`fixture-api.ts`／`validation.ts`／`settings.ts`／`errors.ts`：資料邊界與模式設定。
- `useFollow.ts`／`midi-import.ts`：跟打捕捉、評分、建議、歷程及匯入轉換。
- `timeline.ts`／`player.ts`：beat 換算、共用音訊起點、力度、完整片段與音尾結束、聲源清理。

Practice 第一次進入才掛載；App 的 `active` 在切頁時讓它停止並取消請求，保留完成結果。播放器預載三個內建音檔，hihat 明確映射 `builtin:hat`；不依賴硬體或先建立 Controller Profile。

## 驗證與限制

```sh
npm run contracts:check
npm test
npm run build
```

測試區分純函式、HTTP 替身、jsdom 元件流程與 Web Audio 替身。實體 Pad、真實模型與聲音驗收依 [驗證任務書](../../docs/team/驗證/README.md) 執行。
