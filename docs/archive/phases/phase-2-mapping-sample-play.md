# Phase 2 — Mapping + Sample + Play｜實作 Brief

本文件依[開發路線圖](../../product/mvp-and-roadmap.md)、[輸入與 Controller Profile](../../product/input-mapping-controller-profile.md)、[Sample 與 Output](../../product/sound-sample-daw-output.md)及現有 Phase 0／1 程式整理。Phase 2 要讓使用者把自己編輯的 Layout 綁定輸入、指定聲音，並在網頁上演奏。以下是本階段的實作預設；實測若推翻預設，先記錄證據，再更新本文件。

## 目前基礎與驗證狀態

- Phase 1 已有一份 `LayoutV1`、穩定 Trigger ID、編輯器與 `localStorage` 儲存；Layout 不含輸入或音訊設定，詳見[Phase 1 Brief](phase-1-layout-core.md)與[測試紀錄](phase-1-test-record.md)。
- Phase 0 有 Web MIDI Note 解析、設備選擇與固定 Note 36–51 的測試畫面；`SamplePlayer` 可預載一個 WAV，依 Velocity 播放。這是固定 4×4 測試流程，還未連到可編輯 Layout。
- 使用者於 2026-10-02 確認**網頁能播放聲音**。瀏覽器、觸發方式與輸出設備尚未記錄；實體 Controller 的 Note／Channel／Velocity、重連與輸入到出聲延遲仍待測，見[Phase 0 測試紀錄](phase-0-test-record.md)。不能以「網頁可出聲」推定 MIDI Mapping 已驗證。

## 目標與成功條件

完成 **Build → Bind → Play**：使用者在同一份 Layout 上，以 MIDI Learn 或電腦鍵盤綁定 Trigger，為 Trigger 指定內建、上傳或錄製的 Sample，切到 Play Mode 後可由 Controller、鍵盤或畫面點按觸發網頁播放。儲存並重整後，Layout、綁定與 Sample 仍可恢復。

第一版聚焦矩形 Trigger 的 Note On 演奏。輸入事件、Layout、Sample 設定維持分離，讓同一 Trigger 接受多種輸入，並讓未來 MIDI Out 能接在 Trigger 後面。

## 範圍與預設規則

| 主題 | Phase 2 預設 |
| --- | --- |
| 工作空間 | 延續 Phase 1 的一份工作中 Layout；一份對應的本機 Controller Profile。不在此階段做多 Profile 管理。 |
| MIDI 輸入 | 沿用 Phase 0 的單一已選 Input；支援 Note On/Off。MIDI Learn 只從目前選取的 Input 收第一個 Velocity 大於 0 的 Note On。 |
| MIDI 綁定 | 每筆綁定包含 Channel（1–16）與 Note（0–127）；同一 Channel + Note 在一份 Profile 中只觸發一個 Trigger。重複綁定須明示衝突並由使用者選擇取代或取消。 |
| 鍵盤綁定 | 使用 `KeyboardEvent.code` 儲存實體鍵位；一個鍵位只對應一個 Trigger。輸入框、可編輯內容、系統修飾鍵及按鍵自動重複不觸發演奏。 |
| 畫面輸入 | 滑鼠／觸控點按 Trigger 可播放；使用固定 Velocity 100，鍵盤也先使用 100。MIDI 保留裝置送出的原始 Velocity。 |
| Sample | 每個 Trigger 可指定一個 Sample；可以共用。內建 Sample 先提供專案可合法使用的少量音效；上傳及錄製的音訊保存在本機。 |
| Sample 編輯 | Preview、Trim、Volume、Replace、Delete。Trim 與 Volume 是非破壞設定；Preview 與 Play 使用相同設定。 |
| Play Mode | 顯示現有 Layout 的 Trigger，提供觸發高亮、目前 Input／音訊狀態與清楚的返回編輯入口；不允許在 Play Mode 誤拖曳修改 Layout。 |
| 音訊輸出 | 本階段只播放網頁 Sample。由 Controller 輸入觸發時，聲音仍從網頁的音訊輸出設備播放。 |

預設讓一個 Trigger 各有至多一筆 MIDI 綁定、一筆鍵盤綁定與一個 Sample 指派；畫面點按不需綁定。之後若要一個 Trigger 對應多個 MIDI Note，可擴充 Mapping 集合，不修改 `LayoutV1` 幾何資料。

## 資料與責任邊界

保留 `LayoutV1` 不變。新增獨立、版本化的 `ControllerProfileV1`，以 `layoutId` 和穩定 `triggerId` 關聯：

```ts
type MidiBinding = { channel: number; note: number };
type KeyboardBinding = { code: string };
type TriggerSetup = {
  triggerId: string;
  midi?: MidiBinding;
  keyboard?: KeyboardBinding;
  sampleId?: string;
  trim?: { startSeconds: number; endSeconds: number };
  volume: number; // 0–1
  playbackMode?: 'one-shot' | 'hold'; // 既有資料預設 one-shot
};
type ControllerProfileV1 = {
  version: 1;
  id: string;
  name: string;
  layoutId: string;
  triggers: TriggerSetup[];
};
```

- Mapping 核心以純函式把標準化輸入事件解析為 `triggerId`；React 負責 Learn 狀態、選取、Play 畫面與提示。音訊播放依 `triggerId` 查 Sample 指派，不以畫面位置或 Trigger 陣列索引查找。
- Profile 不複製 Layout 幾何。載入時驗證版本、ID、Channel、Note、鍵位衝突、Volume／Trim 範圍及 Trigger 參照；錯誤資料不得覆蓋可用的工作內容。
- Phase 1 的 `midid.layout.v1` 儲存與既有資料保持可讀。Profile 與自訂 Sample 可另用 IndexedDB；音訊 Blob 不放進 `localStorage`。儲存失敗、容量不足及音檔遺失時顯示可理解的錯誤，不宣稱已保存。
- 刪除 Layout Trigger 時移除其綁定與 Sample 指派；只有不再被任何 Trigger 使用的自訂 Sample 才可由使用者刪除。更換／刪除 Sample 不應破壞其他 Trigger 對同一 Sample 的指派。
- 儲存時檢查 Profile 的 `layoutId` 與目前 Layout 相符；若載入到不相符的 Layout，提示重新綁定，不依 Trigger 順序猜測對應。

## 主要操作流程

1. **綁定**：在編輯器選 Trigger，進入 Bind 面板。按 MIDI Learn 後顯示等待狀態；收到第一個有效 Note On 才建立綁定，忽略 Note Off、Velocity 0 與 CC。可取消、重新 Learn 或清除。若收到已被其他 Trigger 使用的 Channel + Note，先提示衝突，經使用者確認才取代。
2. **鍵盤**：點選「設定按鍵」，下一個合格 `code` 成為綁定；可取消或清除。瀏覽器保留鍵或與表單操作衝突的鍵不綁定。Play Mode 以 `code` 比對，避免鍵盤語系改變字元後失效。
3. **指派聲音**：從內建 Sample 選擇、上傳音檔或錄製新音效，再 Preview、設定 Trim／Volume 並指派 Trigger。上傳先檢查大小與能否解碼；不支援的音檔不進入資料庫。錄音需明確要求麥克風權限，顯示錄製／停止狀態與失敗提示；無權限時其餘播放功能仍可用。
4. **演奏**：切到 Play Mode，明確啟用音訊。收到已綁定 MIDI Note、合格鍵盤按下或畫面點按時，使用同一條觸發流程：解析 `triggerId` → 高亮 → 以該 Trigger 的 Sample 設定播放。沒有指派 Sample 時顯示可辨識的靜音狀態，不偷偷播放 Phase 0 預設聲音。
   - 使用者驗收後增加每個 Trigger 的播放方式：預設單次播放；可改為「按住播放，放開停止」。後者由 MIDI Note Off、鍵盤 keyup 或畫面 Pointer Up 停止，音檔播完不循環；視窗失焦或切離 Play 時也停止。
5. **儲存與恢復**：明確儲存 Layout、Profile 和自訂 Sample。重新整理後載入同一工作空間，綁定與 Sample 指派仍正確；若資料不完整，顯示缺失項目並允許修復，不靜默改綁其他 Trigger。

Velocity 只影響 Sample 播放音量，仍保留原始值供畫面和後續功能使用。輕重敲的增益曲線可沿用 Phase 0 作為初始值，但是否有可辨差異要以實體設備驗證；固定 Velocity 的硬體仍可正常演奏。

## 實作順序與檢查點

1. **輸入與 Profile 核心**：定義標準化輸入事件、Mapping 查找／衝突規則、Profile 驗證與儲存。沿用 Phase 1 Trigger ID；先用合成 MIDI 事件與鍵盤事件測純函式。
2. **Bind → Play 最短路徑**：把編輯後 Layout 接到 Play Mode；完成 MIDI Learn、鍵盤綁定、畫面點按及一個內建 Sample 的播放。保留 Phase 0 測試入口供診斷，不以固定 Note 36–51 當作新 Layout 的隱含映射。
3. **Sample 管理**：完成內建選擇、Upload、Record、Preview、Trim、Volume、Replace／Delete；加入可恢復的本機音檔儲存與錯誤處理。先驗證錄音在目標瀏覽器的格式和解碼流程，再決定接受的格式與大小限制並寫回文件。
4. **整合與實機驗收**：以實體 Controller 檢查 Learn 得到的 Note／Channel／Velocity、綁定衝突、重連、快速連打與播放；以有線音訊記錄主觀延遲，視設備條件補外部量測。依結果修正資料或操作預設。
5. **文件**：補上使用說明、儲存／權限限制、測試環境與 Phase 2 測試紀錄；更新 Phase 0 尚待實測項目，不把網頁能出聲等同於整條 MIDI 路徑通過。

前 1–3 步可在沒有 Controller 時先開發與自動測試；**Phase 2 完成驗收**需要第 4 步的實體 MIDI 證據。若設備尚未到位，可標記軟體流程已完成、硬體整合待驗，不宣稱整個 Phase 2 完成。

## 驗收標準

- 對任意現有 Trigger，MIDI Learn 能保存實測 Channel + Note；敲擊後正確高亮並由**網頁**播放該 Trigger 指派的 Sample。Note Off、Velocity 0、CC 與未綁定 Note 不誤播放。
- 鍵盤綁定與畫面點按可觸發同一 Trigger；在文字輸入、鍵盤長按、切換編輯／播放模式時不重複或誤觸發。
- 重複 MIDI／鍵盤綁定有清楚衝突處理；取消 Learn、無設備、斷線與重新連線後狀態正確，不累積監聽器或重複播放。
- 可選內建、上傳、錄製 Sample；Preview、Trim、Volume、Replace、Delete 的結果在 Play Mode 一致。音訊先解碼，快速連打允許重疊，Velocity 影響音量。麥克風拒絕授權或音檔無法解碼時能恢復操作。
- 儲存與重整後，Layout、Profile、Sample 指派和自訂音檔仍一致；刪除 Trigger／Sample、資料損壞或容量不足有明確處理，既有 Phase 1 Layout 不會被破壞。
- `npm test`、`npm run build` 通過；瀏覽器手動檢查至少涵蓋完整 Build → Bind → Play、重新整理、權限拒絕與窄視窗。實體 MIDI 與有線音訊結果另記設備／瀏覽器／輸出環境，不用程式內時間差冒充端到端延遲。

## 不做的事

不做 MIDI Out／DAW Routing（Phase 2.5）、CC／Knob／Slider、Practice／Timing 判分、MIDI 檔匯入、MCP／AI、帳號／雲端同步、多 Layout／Profile 管理、完整音訊剪輯器、效果器或混音器。這些不應阻塞本階段的 Build → Bind → Play。

## 交付物

- 可操作的 Bind 與 Play 畫面，以及沿用 Phase 1 編輯器與 Phase 0 診斷入口的完整本機流程。
- 獨立的 Mapping／Profile 核心與儲存、Sample 資產管理及播放模組；必要的資料驗證與行為測試。
- README 操作說明、Sample 來源／使用權資訊、Phase 2 測試紀錄與未驗證項目清單。

## 實作前需確認的事項

- 目標桌面瀏覽器與實體 Controller 的 Note、Channel、Velocity 是否符合預期；能否透過網頁播放對應 Sample，拔插後如何恢復。這是 MIDI Learn 與完成驗收的實測依據。
- 錄音在目標瀏覽器產生的格式、可解碼情況，以及合適的單檔大小與錄製時長上限。先做小型技術驗證，再把限制寫入使用說明。
- 以有線音訊觀察輸入到出聲的體感；若要設定毫秒目標，先確定外部端到端量測方法。

## 實作紀錄（2026-10-02）

- 已完成 Phase 1 Layout 與 Bind／Play 的整合，保留 Phase 0 獨立診斷入口。Mapping／Profile、內建／上傳／錄製 Sample、Preview／Trim／Volume、本機儲存與 Play 畫面均已接入。
- 使用者回報其他基本功能正常後，補上每個 Trigger 可選的「按住播放，放開停止」；單次播放維持預設，以保留既有鼓聲短敲行為。
- 目前上傳與錄音限制為單檔 10 MB、30 秒；檔案格式依目標瀏覽器實際可解碼內容決定。內建 Kick、Snare、Hi-Hat 為專案原創合成音效。
- 程式檢查、瀏覽器操作與未完成的實機驗收見 [Phase 2 測試紀錄](phase-2-test-record.md)。
