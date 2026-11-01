# Phase 1 — Layout Core｜實作 Brief

本文件規劃 SYNQit 的第一個可編輯 Layout。範圍依[開發路線圖](../../product/mvp-and-roadmap.md)與[輸入、Mapping 與 Controller Profile](../../product/input-mapping-controller-profile.md)整理；以下數值與操作規則是 Phase 1 的建議預設，實作時若有變更，應同步更新本文件。

## 目標

使用者能在本機建立一個 Trigger Layout，新增、移動、縮放、改名、刪除 Trigger，切換 Snap、使用 Auto Arrange，並儲存及重新載入。Layout 是獨立資料，不包含 MIDI Note、鍵盤按鍵、Sample 或音訊輸出設定。

成功時，重新整理頁面後可載入同一份 Layout；編輯器畫面上的 Trigger 數量、ID、標籤、位置與尺寸，應與儲存前一致。此階段先驗證 Layout 編輯與資料正確性，不以實體 MIDI 設備作為驗收前提。

## 範圍決定

| 主題 | Phase 1 預設 |
| --- | --- |
| 控制元件 | 只做矩形 Trigger / Pad；Knob、Slider 等留待後續決定。 |
| Layout 數量 | 一份工作中的 Layout 與一份本機儲存版本；提供明確的儲存、載入操作。 |
| 畫布 | 固定邏輯尺寸 960 × 600；視窗縮放只改顯示比例，不改存檔座標。 |
| 座標 | `x`、`y`、`width`、`height` 使用畫布邏輯單位，存為整數。 |
| 格線 | 預設 16 單位；可選 8、16、32，格線可顯示，Snap 可獨立開關。 |
| 預設內容 | 初次開啟提供 4×4 Trigger 範例，可直接編輯；它不是 MIDI 映射。 |
| 本機儲存 | `localStorage` 與版本化 JSON；不建立帳號或後端。 |

若測試顯示 960 × 600 或格線尺寸不合適，可以在實作前調整；資料模型仍維持與瀏覽器像素分離。

## 資料與責任邊界

```ts
type LayoutV1 = {
  version: 1;
  id: string;
  name: string;
  canvas: { width: number; height: number };
  gridSize: 8 | 16 | 32;
  triggers: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
};
```

- Trigger ID 建立後保持穩定。移動、縮放、改名及 Auto Arrange 不重建 ID；後續 Mapping 才能以 ID 指向它。
- Phase 1 資料不儲存 `note`、`channel`、`velocity`、鍵盤按鍵、Sample URL 或輸出。遵守 **Input ≠ Layout ≠ Output**。
- Layout 操作與驗證放在不依賴 React 的純函式；React 負責指標互動、選取與畫面。儲存讀寫獨立於操作函式。
- 載入時檢查版本、ID 唯一性、數值是否有限、尺寸下限與畫布邊界。資料無效時顯示錯誤，保留目前畫面，不用壞資料覆蓋工作內容。
- `localStorage` 寫入失敗時提示使用者；只有成功寫入才清除「未儲存」狀態。

## 編輯操作

1. **新增**：按「新增 Trigger」建立一個有唯一 ID 的矩形，預設尺寸 96 × 80，放在畫布內可見位置。標籤可立即修改。
2. **選取與屬性**：點擊選取；`Shift` + 點擊可多選。側邊屬性欄提供標籤及數值化座標／尺寸，供精確編輯與非拖曳操作。空白處點擊取消選取。
3. **移動**：拖曳選取的 Trigger；以畫布邏輯座標計算位移，拖曳時保持在畫布內。多選時整組移動且維持相對位置。
4. **縮放**：拖曳選取 Trigger 的右下角控制點，或修改屬性欄數值；最小尺寸 32 × 32，最大不超出畫布。多選時一次只編輯一個尺寸。
5. **Snap 與格線**：Snap 開啟時，移動與縮放結果對齊目前格線；關閉時可使用任意整數座標。切換 Snap 不應立即改動既有物件；下一次操作才套用。
6. **Auto Arrange**：有選取時排列選取項目，未選取時排列全部；按 `triggers` 陣列順序，預設 4 欄、間距一格。保留各 Trigger 的 ID、標籤和尺寸，只改位置。先試選取集合原位置；若會與未選取項目重疊，從畫布左上方尋找可容納的位置。若仍放不下，顯示錯誤並保持原 Layout。
7. **刪除**：明確按鈕或 `Delete`／`Backspace` 刪除選取項目；輸入框取得焦點時快捷鍵不刪除 Trigger。空選取不動作；刪除後標示未儲存。
8. **儲存／載入**：儲存目前 Layout 到一個固定本機 key；載入以最後一次成功儲存的版本取代工作內容。載入會丟失未儲存修改時，先顯示清楚的確認。初次無存檔時保持預設範例。

允許使用者手動重疊 Trigger；畫布邊界、尺寸下限與資料驗證仍須成立。Auto Arrange 的輸出不重疊。

## 畫面與 Phase 0 銜接

- 提供「Layout 編輯」與「Phase 0 測試」兩個清楚入口。編輯器的範例 4×4 由 Layout 資料產生；[Phase 0 原型](phase-0-core-validation.md)保留固定 Note 36–51 的測試行為，不把尚未定義的 Mapping 假裝成已完成。
- 目前固定 Pad、MIDI 監聽與音訊程式集中在 `src/App.tsx`。開始實作時先將 Phase 0 畫面與新編輯器分開，再讓新 Layout 核心供編輯器使用；避免把資料操作藏進 JSX。
- [Phase 0 測試紀錄](phase-0-test-record.md)中的實體 MIDI、出聲與延遲項目仍待補。這些可與 Layout Core 並行，進入 Phase 2 的 Mapping + Play 整合前再完成相關設備驗證。

## 不做的事

不做 MIDI Learn、Note／鍵盤綁定、以編輯後 Layout 觸發 Sample、Controller Profile、Sample 上傳／錄製、MIDI Out、Practice、雲端同步、匯入／匯出、多份 Layout 管理、Knob／Slider、碰撞禁止、Undo／Redo 或完整視覺設計系統。這些屬於後續階段或另行決定的範圍。

## 建議實作順序

1. 建立 `LayoutV1`、初始 4×4 資料、純函式操作與驗證；先測邊界、尺寸、Snap 與 ID 不變性。
2. 從目前 `App.tsx` 拆出 Phase 0 畫面，加入 Layout 編輯入口與固定邏輯畫布。
3. 完成新增、選取、拖曳、縮放、改名、刪除及屬性欄；確認滑鼠／觸控座標在畫面縮放後仍正確。
4. 完成格線、Snap 與 Auto Arrange；測試多選、不同尺寸及超出畫布的處理。
5. 完成版本化本機儲存、載入與錯誤提示；補上使用說明並做瀏覽器手動驗收。

## 驗收標準

- 能新增、選取、移動、縮放、改名、刪除 Trigger；操作後座標與尺寸不越界，ID 保持穩定。
- Snap 開／關與格線尺寸的效果可直接觀察；關閉 Snap 後可自由擺放，切換開關不改動既有位置。
- Auto Arrange 可處理全部或選取項目，保留 ID／標籤／尺寸且不重疊；放不下時不產生部分結果。
- 儲存、重新整理、載入後資料一致；損壞或舊版資料有可理解的錯誤提示，工作內容不被覆蓋。
- Phase 0 的固定 MIDI 測試入口仍可使用；Phase 1 編輯器不宣稱已支援 Mapping 或 Sample 播放。
- `npm test` 與 `npm run build` 通過；瀏覽器手動測試至少涵蓋桌面操作、縮窄視窗後的指標座標與本機儲存流程。

## 交付物

- 可操作的 Layout 編輯器、獨立的 Layout 資料／操作／儲存模組。
- 核心幾何與資料驗證測試、README 使用說明、手動驗收紀錄。
- 實作後更新本 Brief 的預設值變更、已通過項目與剩餘限制。

## 實作紀錄（2026-09-29）

- 按本 Brief 的預設值完成單份 Layout 編輯器，未更動畫布尺寸、格線選項或資料欄位。
- Phase 0 保留獨立測試入口，Phase 1 編輯內容不具備 MIDI／Sample 綁定。
- 自動檢查、瀏覽器操作與剩餘限制詳見 [Phase 1 測試紀錄](phase-1-test-record.md)。
