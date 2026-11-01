# Phase 2.5 — DAW Routing｜實作 Brief

本文件依[開發路線圖](../../product/mvp-and-roadmap.md)、[Output 規劃](../../product/sound-sample-daw-output.md)、[目前架構](../../development/architecture.md)與 Phase 2 程式整理。目標是把既有的 `Input → Trigger` 接到可選的 MIDI Output，先以 macOS 上的 Logic Pro 驗證實際路由。下方「規劃時基礎」保留實作前快照；目前完成情況見末尾實作紀錄及[測試紀錄](phase-2-5-test-record.md)。

## 目標與完成條件

使用者在同一份 Layout／Profile 中，替 Trigger 設定輸出的 Channel（1–16）與 Note（0–127），選擇一個可用的 MIDI Output，明確啟用路由後，以 MIDI Controller、鍵盤或畫面 Trigger 演奏。SYNQit 依 Trigger ID 送出 Note On／Off；Sample 與 MIDI Out 可各自開關，也可同時使用。Logic Pro 能接收並錄下正確的 Note、Channel、Velocity 與長度。

完成判定分兩層：

1. **網頁功能完成**：設定、遷移、狀態與失敗處理通過自動測試及瀏覽器操作。
2. **Phase 2.5 實機驗收完成**：在記錄的瀏覽器、macOS、Virtual MIDI 路徑與 Logic Pro 環境中，確認 Note On／Off、錄音、重複敲擊、斷線與停止時無卡音。沒有實機結果時只標記軟體流程完成。

## 規劃時基礎與驗證缺口

- Phase 2 的 `ControllerProfileV1` 以穩定 Trigger ID 保存 MIDI／鍵盤輸入、Sample 與播放方式；`src/phase2/Phase2.tsx` 已將 MIDI、鍵盤及畫面輸入解析成 Trigger，但目前只高亮並播放 Web Audio Sample。
- `src/midi.ts` 已解析 Note On／Off，將 Velocity 0 的 Note On 視為 Note Off。現在的 Note Off 只作用於「按住播放」的 Sample；MIDI Out 必須獨立追蹤每個按下來源，不能沿用 Sample 的 `one-shot`／`hold` 長度規則。
- 現有 `requestMIDIAccess({ sysex: false })` 可作為列出 Input／Output 的入口；實際 `MIDIAccess.outputs`、`MIDIOutput.send()`、端口狀態與權限仍須在目標環境測試。[Web MIDI 規範](https://www.w3.org/TR/webmidi/)定義 Output 與 `send()`，但瀏覽器可用性及路由設備不能只憑規範推定。[MDN 的相容性與權限說明](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)也須在實機確認。
- [Phase 2 測試紀錄](phase-2-test-record.md)尚缺完整實體 Controller／長按回歸與輸入到出聲的外部量測。這些可和本階段開發並行，但不能寫成已驗收。

## 第一版範圍與規則

| 主題 | Phase 2.5 預設 |
| --- | --- |
| 平台 | 先以目前 React／Vite 網頁及 macOS 上的目標桌面瀏覽器驗證；只有實測顯示 Web 路徑不穩或不能用，才評估 Desktop App。 |
| Output | 每次工作階段選一個 MIDI Output；從 `MIDIAccess.outputs` 顯示名稱與連線狀態。沒有自動選第一個端口，也不因重連自動恢復送出。 |
| 啟用 | 使用者選好 Output 後明確開啟「MIDI 路由」。重新整理預設關閉；Sample 播放不依賴 MIDI Output 是否可用。 |
| Trigger | 每個 Trigger 至多一組 MIDI Out `{ channel, note }`；可個別啟用／關閉。輸入綁定與輸出 Note 可以不同，形成 Remap；沒有配置時不送 MIDI。 |
| Sample | 原 Sample 指派與設定保留；加入個別 Sample 啟用開關。預設維持既有播放行為，MIDI Out 預設關閉。兩種 Output 可同時啟用。 |
| Velocity | MIDI 輸入沿用原始 1–127；鍵盤與畫面沿用固定 100。輸出保持此值，不套用 Sample Volume／Trim。 |
| Note 長度 | MIDI Out 的 Note On 從輸入按下發出，Note Off 從同一來源放開發出；與 Sample 是 `one-shot` 或 `hold` 無關。MIDI Note Off／Velocity 0、鍵盤 keyup、畫面 pointerup／cancel 均要收尾。無實體按下／放開配對的無障礙 click 應送一個有界的短音，時長由實作常數定義並測試。 |
| Pass-through | 第一版只做 Trigger 層級的 Note Remap。若要「原樣輸出」，可把輸出 Channel／Note 設成與 MIDI 輸入相同；未綁定事件不直通。鍵盤／畫面輸入沒有原始 MIDI Note，必須用設定值。 |

## 資料與模組邊界

`LayoutV1` 的幾何、Trigger ID 與 Phase 0 固定 4×4 診斷流程不變。將 Profile 升成版本 2，保留既有輸入與 Sample 欄位，新增各 Trigger 的 `sampleEnabled`（舊資料預設 `true`）與 `midiOut?: { channel: number; note: number; enabled: boolean }`。舊 `ControllerProfileV1` 載入時明確遷移為 V2；先完整驗證，再寫入新鍵 `midid.profile.v2`。遷移失敗不得覆蓋舊存檔；儲存工作空間仍需處理 Layout 與 Profile 的一致性及寫入失敗還原。

Output 端口物件、選取狀態與工作階段啟用開關屬於執行期，不存入 Profile。重新整理、權限變動或端口 ID 變動後須由使用者重新選擇與啟用；不按名稱猜測端口。Profile 只保存「要送什麼」，不保存「目前已安全連到哪裡」。

在 Phase 2 的 `Input → Trigger ID` 後建立獨立的輸出協調層：同一個 Trigger 事件分送視覺、Sample 與 MIDI Out。MIDI 傳送與按下來源追蹤應放在可單獨測試的模組；React 畫面只管理設定、端口選擇、狀態與錯誤提示。不要從 Layout 位置、Trigger 陣列索引或 Phase 0 固定 Note 推導輸出。

## Note On／Off 與安全收尾

- 每個按下來源以 Input 端口／Channel／Note、鍵盤 `code` 或 Pointer ID 區分；送出 Note On 時記住當下的 Output 端口、Channel 與 Note。放開時使用這份紀錄送 Note Off，即使使用者在持音中改了設定也不會關錯音。
- 對同一個 Output Channel + Note 同時由多個來源觸發時，以來源集合追蹤：新的敲擊需能重新觸發該音符；只有最後一個來源放開才送最終 Note Off。重複的同來源 Note On／放開不得留下未配對音符。這項策略需用實機驗證 Logic 的重觸發表現。
- 切離 Play、視窗失焦、關閉 MIDI 路由、切換 Output、Input 斷線或元件卸載時，先對目前端口送出所有已追蹤的 Note Off 並清空狀態；提供使用者可見的「停止所有輸出音符」操作。Output 已斷線時不能保證 Note Off 送達，須顯示警告並保持路由關閉，讓使用者在 DAW 端處理殘留音符後再啟用。
- `send()` 失敗或端口狀態不再可用時停止後續 MIDI 傳送並提示。不得把網頁 Sample 失敗當成 MIDI Out 失敗，或因 MIDI Out 失敗阻斷已可用的 Sample。
- 避免選擇會把 SYNQit 輸出回送到目前 Input 的路由；若使用者選到同名或疑似回送端口，先提示檢查設定，實機檢查是否出現 MIDI 回授。網頁無法單靠端口名稱證明沒有環路。

## 實作順序與檢查點

1. **Web 路由技術驗證**：在目標 macOS／瀏覽器授權 Web MIDI，列出 Output，選一條虛擬端口，送固定 Note On／Off，確認 Logic Pro 看見並可錄下。記錄瀏覽器與 OS、Output 名稱、權限／重啟／拔插結果。此步若失敗，先辨識是權限、端口不可見、路由設定還是延遲／可靠度問題，再決定是否需要 Desktop 探索。
2. **Profile V2 與純邏輯**：完成 V1 遷移、輸出設定驗證（Channel／Note 範圍、Trigger 參照）、Sample／MIDI 開關及儲存還原；加上輸入事件到輸出動作與按下來源配對的測試。
3. **Output 端口與 UI**：列出端口、明確選擇／啟用、斷線提示、單一 Trigger 的 MIDI Out Channel／Note 編輯與 Sample 開關；用現有 Play 入口接入輸出協調層。
4. **收尾與回歸**：處理 Note Off、失焦、切頁、改設定、端口切換、重連、快速連打、多來源重疊及 Panic；確認 Phase 2 的 Sample、MIDI Learn、儲存與 Phase 0 診斷不退化。
5. **實機驗收與文件**：用 Controller → SYNQit → 虛擬 MIDI → Logic Pro 錄下原樣與 Remap Note，分別測 Sample only、MIDI only、兩者同時；記下測試環境、預期與實際事件、卡音及體感延遲。若要宣稱毫秒延遲，另用外部端到端量測，不能以 `send()` 呼叫時間代替。

macOS 的可測路徑可先試 Apple 文件所述的 [Logic Pro Virtual In](https://support.apple.com/guide/logicpro/record-midi-messages-from-another-music-app-lgcp9f309701/12.3/mac/15.6)，並以 [Audio MIDI Setup 的 IAC Driver](https://support.apple.com/guide/audio-midi-setup/transfer-midi-information-between-apps-ams1013/3.6/mac/27) 作為另一條虛擬 MIDI 路徑。兩者是否出現在實際瀏覽器的 Output 清單、Logic 是否接收，都要記錄實測結果，不能視為已通過。

## 驗收標準

- 舊 Profile 載入後，原有輸入、Sample 指派、Trim、Volume 和播放方式保持一致；新設定可儲存並在重整後恢復，但路由不會自行啟用。
- Controller、鍵盤與畫面觸發同一 Trigger 時，依設定送出正確 Channel、Note、Velocity；Note Off 能與 Note On 成對。未綁定或 MIDI Out 關閉的 Trigger 不送出 MIDI。
- Sample only、MIDI only、Sample + MIDI 三種組合皆可操作；沒有指定 Sample 的 Trigger 仍可送 MIDI。Sample 的單次／按住設定不改變 MIDI 按下／放開語義。
- 快速敲擊、同音重觸發、雙來源按住、失焦、切離 Play、切換／拔除 Output 及停用路由時，不會由 SYNQit 保留錯誤的按下狀態；無法送達的 Note Off 有明確警告及恢復步驟。
- `npm test`、`npm run build` 通過；瀏覽器測試覆蓋權限拒絕、無 Output、儲存／重整與操作回歸。Logic Pro 實機測試另記錄收到的事件、錄音結果與測試環境。只有實機證據齊全才標記 Phase 2.5 完成。

## 本階段不做

不做 CC／Knob／Slider、Program Change、SysEx、MIDI Clock、MPE、多 Output 同時路由、全域未綁定事件直通、DAW 錄音控制、Practice 判分、MCP、雲端 Profile、音訊效果器或跨平台 Desktop 包裝。若 Web 技術驗證顯示目標環境無法達成路由，再另立 Desktop 評估與驗收，不把 Desktop 化當成本階段的預設實作。

## 交付物

- 可操作的 MIDI Out／DAW 路由設定與 Play 流程，包含明確端口狀態和停止所有輸出音符操作。
- Profile V2 遷移與儲存、獨立 MIDI 輸出協調模組及必要的行為測試。
- 更新後的使用說明、Web 路由技術驗證與 Logic Pro 實機測試紀錄；保留尚未驗證項目的明確標示。

## 實作紀錄（2026-10-03）

- 已加入 Profile V2、V1 載入遷移、Sample／MIDI Out 個別開關、輸出端口選擇及明確啟用路由。
- Play 的 MIDI、鍵盤與畫面輸入已接到獨立 MIDI Out 協調模組；Note On／Off 配對、同音重觸發、失焦／切頁／斷線收尾及停止所有輸出音符已接入。
- 程式測試、瀏覽器操作與待補的實機證據見 [Phase 2.5 測試紀錄](phase-2-5-test-record.md)。目前不能宣稱 Logic Pro 路由已驗收。
