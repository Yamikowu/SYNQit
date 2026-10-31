# A 工作區：Practice UI 與播放

> 已新增 D 開關（HTTP 模式預設開啟）。關閉為未驗證文字／譜面預覽、播放停用；勾回來恢復正式生成主線，見 [D 實驗說明](../../docs/development/b-server/D_EXPERIMENT.md)。

> 自然語言入口已加入 HTTP 模式：文字 → 理解預覽／預設來源 → 可修改選項 → 確認生成；直接選項與 fixture 模式保留。詳見 [最新交接](../../docs/development/b-server/NATURAL_LANGUAGE.md)。

[A 任務書](../../docs/development/a-ui/README.md) · [實作計畫](../../docs/development/a-ui/IMPLEMENTATION_PLAN.md) · [交接與實測](../../docs/development/a-ui/HANDOFF.md) · [Contract](../../contracts/README.md)

## 現況

已實作深色 Practice 工作台、五項條件表單、四小節節奏格／說明、HTTP 與人工範例 adapter、契約檢查、音訊預載／啟用／播放／停止／重播，以及取消、過期回應和離頁清理。

原有 Layout、Bind、Play、Phase 0、Sample 與存檔格式保留。後端仍由 B/C/D 負責；目前前端獨立驗證使用人工資料與測試替身，沒有宣稱真實模型端到端已接通。

## 啟動

環境與安裝依 [TECH_RULES](../../docs/team/TECH_RULES.md)，使用專案指定 Node 版本與 `npm ci`。人工模式可直接執行：

```sh
VITE_PRACTICE_MODE=fixture npm run dev
```

Windows PowerShell 可先設定 `$env:VITE_PRACTICE_MODE="fixture"`，再執行 `npm run dev`。或依根目錄 `.env.example` 建立自己的 `.env.local`（不提交）。開啟終端網址，點導覽列的 Practice。

人工模式固定為共用 request 的 Rock／初學／80 BPM／穩定反拍／Kick + Snare + Hi-Hat，表單鎖定，畫面標示「人工範例，非 AI 生成」。按「載入人工範例」，等待音檔就緒，按「啟用聲音」再播放；停止和從頭重播不重新呼叫模型。切離 Practice、視窗失焦或隱藏分頁會停止，回來不自動重播。

## B 的 HTTP 接線

未設定模式時使用 HTTP；不會在錯誤後切換人工成功。

| 環境變數 | 用途 |
| --- | --- |
| `VITE_PRACTICE_MODE=http` | 使用真實選項／生成 API；未知模式會顯示設定錯誤。 |
| `VITE_API_BASE_URL` | 可留空走同源；也可指定後端 origin 或前綴路徑，末尾不要加 `/api`。 |
| `PRACTICE_API_PROXY_TARGET` | 本機 Vite 的 `/api` proxy 目標，由 B 提供實際服務位址。使用 proxy 時將 API base 留空。 |

選項：`GET /api/practice-options`。生成：`POST /api/generate-practice`。路徑、回應與錯誤依 [API](../../contracts/API.md)；更改環境變數後重啟 Vite，正式 build 的 VITE_ 設定在建置時決定。上述前端變數只放公開設定，模型金鑰不得放入。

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
- `timeline.ts`／`player.ts`：beat 換算、共用音訊起點、力度、完整片段與音尾結束、聲源清理。

Practice 第一次進入才掛載；App 的 `active` 在切頁時讓它停止並取消請求，保留完成結果。播放器預載三個內建音檔，hihat 明確映射 `builtin:hat`；不依賴硬體或先建立 Controller Profile。

## 驗證與限制

```sh
npm run contracts:check
npm test
npm run build
```

測試區分純函式／HTTP 替身、jsdom 元件流程與 Web Audio 替身。實跑結果與瀏覽器操作範圍見 HANDOFF，不能拿替身當真實 API 或實體出聲證據。跟練、倒數、播放線與評分為加分，本次未新增；完整 Agent／MCP 為後續。
