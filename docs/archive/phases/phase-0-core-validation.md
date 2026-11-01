# Phase 0 — 核心技術驗證

來源：[Notion「Phase 0 — 核心技術驗證｜Agent 實作 Brief」](https://app.notion.com/p/3e988ed3e9318116b286c29c0d5778a9)。後續以此檔維護 Phase 0 任務。

## 給 coding agent 的任務

請在 SYNQit 現有程式庫中實作 **Phase 0 核心技術驗證原型**。先檢查現有專案、可執行指令與慣例；若尚無前端骨架，以 React + TypeScript + Vite 建立最小 Web Prototype。交付可在本機啟動、接上 MIDI Controller 後立即觀察輸入與聽到 Sample 的版本。請以實際執行結果回報，勿把靜態檢查當成硬體或音訊延遲驗證。

## 目標與成功條件

建立一條可追查的最短路徑：**MIDI Controller → Web MIDI Note 事件（含 Velocity）→ 固定 4×4 Pad 視覺回饋 + Web Audio Sample 播放 → 延遲觀察紀錄**。

完成後能回答：指定瀏覽器能否連上測試設備？實際送出的 Note 與 Velocity 是什麼？畫面和聲音是否跟著觸發？延遲是否有明顯問題、問題可能在哪一段？本階段收集證據，不預設達標毫秒數。

## 範圍

- Web MIDI：列出可用 MIDI Input，讓使用者選擇設備；處理無設備、拒絕權限、斷線與重新連線的基本狀態。
- MIDI 訊息：辨識各 Channel 的 Note On / Note Off；保留 Note Number、Channel、原始 Velocity（0–127）與事件時間。Note On 且 Velocity 0 視為 Note Off。其他訊息可忽略，但不得誤觸發 Pad。
- 畫面：固定 4×4 Pad，不提供編輯。收到對應 Note On 時即時高亮，顯示最近一次 Note、Velocity、Channel 與輸入時間；Note Off 或短暫回饋後回復。固定映射可先用 Note 36–51；若實機不同，只允許在程式常數／測試設定中調整，記錄實際映射。
- 聲音：使用 Web Audio API。啟動時載入並 decode 本地 Sample；在使用者操作後建立／resume AudioContext。Note On 時直接以已解碼 AudioBuffer 觸發播放，允許快速連打與重疊發聲。至少一個可使用的本地 Sample；各 Pad 暫時共用它即可。將 Velocity 轉成可聽辨的音量變化，且保留原始值供觀察。
- 延遲：記錄 MIDI 事件時間、進入處理流程時間、呼叫 AudioBufferSourceNode.start 的時間，以及相關可用的 AudioContext／輸出延遲資訊。提供簡單可重複的測試步驟和觀察紀錄。清楚區分「程式內時間差」與「敲擊到實際出聲的端到端延遲」；後者若無外部量測設備，不得宣稱精確毫秒數。

## 技術假設與限制

- 優先以支援 Web MIDI 的桌面瀏覽器、localhost／安全情境及有線 MIDI Controller 測試；在不支援的瀏覽器顯示明確提示。不要假設所有瀏覽器與平台都支援 Web MIDI。
- 瀏覽器可能要求使用者授權 MIDI，音訊也可能在使用者操作前被鎖定。需有清楚的連線／啟用聲音操作及狀態提示。
- Phase 0 的 MIDI 事件資料與音訊觸發邏輯保持簡單、清楚，避免把訊息解析完全埋在 React 畫面程式裡；不需提前打造完整產品架構。
- Sample 使用專案可合法使用的小型音檔；標示來源或授權。Sample 應預先解碼，敲擊時不可才發出網路請求或開始解碼。
- 延遲觀察時記錄瀏覽器／版本、OS、Controller、音訊輸出裝置（有線／藍牙）、Sample、測試方式與主觀聽感。若使用藍牙，單獨標記，避免和有線結果混在一起。
- 保持原型容易執行、容易閱讀；必要的依賴即可。不要為未知的未來需求引入複雜抽象。

## 不做的事

不做 Phase 1 Layout Editor、拖曳／Resize、Snap、Auto Arrange、儲存 Layout；不做 MIDI Learn 或完整 Controller Profile；不做 Sample 上傳、錄製、編輯；不做 Practice、Timing 判分、MCP、AI、DAW／MIDI Out、帳號、後端或精緻 UI。此處的 4×4 僅為寫死的測試畫面，Velocity 僅用於記錄、視覺／音量回饋。

## 實作步驟

1. **檢查專案與執行環境**：確認程式庫目前是否已有前端、測試指令與資產。選定一個支援 Web MIDI 的實測瀏覽器，記下硬體與音訊輸出環境。
2. **建立最小畫面與狀態**：顯示 Web MIDI 支援狀態、設備清單、目前選取設備、啟用聲音操作、4×4 固定 Pad、最近事件與簡易事件紀錄。錯誤訊息要讓使用者知道下一步。
3. **接收與解析 MIDI**：向瀏覽器請求 MIDI Access、監聽設備清單變化、綁定選取 Input 的訊息，解析 Note On/Off 與 Velocity，避免重複監聽；卸載或切換設備時清理 Listener。
4. **接上固定映射和視覺回饋**：Note 36–51 對應 16 個 Pad；高亮不依賴音訊是否成功。顯示原始 Velocity 數值；固定 Velocity 的設備也應正常回饋。
5. **接上 Web Audio**：預先載入／decode Sample，依使用者操作 resume AudioContext；每次 Note On 建立新的 BufferSource 和 GainNode 觸發，以 Velocity 影響 Gain，快速連打不截斷先前聲音。處理音檔或 AudioContext 失敗。
6. **觀察延遲與邊界情況**：以同一設備做輕敲、重敲、連打、快速重複同一 Note；觀察畫面與聲音。紀錄程式內時間差與主觀延遲；若有外部錄影／錄音或 loopback 量測，再把方法和測值另外列出。
7. **整理交付**：補上啟動說明、使用步驟、設備／瀏覽器限制、已驗證結果、未驗證項目與下一階段建議。只修本階段直接暴露的問題。

## 驗收標準

- 可依 README 在本機啟動；支援的瀏覽器能顯示 MIDI Input 並連接選定設備。
- 敲擊映射範圍內的 Pad 時，畫面能標示正確 Pad，顯示 Note、Channel、Velocity 原始值與時間；同一 Note 不同力度能看出數值差異。若設備只送固定 Velocity，需如實記錄。
- Note Off、Note On Velocity 0 與無關 MIDI 訊息不會再次播放 Sample；UI 狀態能回復，不會卡亮。
- 啟用聲音後，敲擊能播放事先載入的 Sample，Velocity 對音量有可辨差異；快速連打能重疊播放且不依賴每次重新載入音檔。
- 未授權、無設備、不支援 Web MIDI、音訊未啟用、設備中途拔除時，有可理解的狀態或錯誤提示；重新連接後可繼續測試。
- 延遲報告載明測試環境、步驟、觀察值／主觀結果、測量限制和可重現問題；未經實測不得宣稱「低於 X ms」。

## 測試清單

- [ ] 在目標瀏覽器確認 Web MIDI 權限與設備列表；另檢查不支援／拒絕權限狀態。
- [ ] 單次敲擊：確認 Note、Channel、Velocity、Pad、高亮與聲音。
- [ ] 輕敲與重敲：確認原始 Velocity 變化與音量差異；若硬體固定值，註記。
- [ ] Note Off、Note On Velocity 0、非 Note 訊息：確認不誤播放。
- [ ] 連打與同 Note 快速重複：確認視覺回復、聲音重疊、沒有明顯漏事件。
- [ ] 切換／拔插設備：確認 Listener、狀態及重新連接。
- [ ] 首次開啟與重整頁面：確認 AudioContext 啟用流程與 Sample 預載。
- [ ] 在有線音訊輸出下記錄延遲觀察；若測藍牙，分開記錄。
- [x] 執行專案現有的必要檢查，並如實列出未執行或受硬體環境限制的項目。結果見[測試紀錄](phase-0-test-record.md)。

## 交付物與回報格式

- 可執行的 Phase 0 原型程式、最小本地 Sample 與 README。
- 一份測試紀錄：瀏覽器／版本、OS、MIDI Controller、音訊輸出、Note 映射、Velocity 行為、各項測試結果及延遲觀察。
- 簡短總結：已證實的能力、未完成或環境限制、觀察到的延遲瓶頸、進入 Phase 1 前需要決定的問題。
- 回報中明確區分程式碼／自動檢查通過、瀏覽器實測通過、實體 MIDI 與音訊設備實測通過；沒有設備時不要宣稱已驗證硬體行為。

## 相關既有規劃

- [MVP、技術方向與待決策](../../product/mvp-and-roadmap.md)
- [輸入、Mapping 與 Controller Profile](../../product/input-mapping-controller-profile.md)
- [低延遲與 Timing 原則](../../product/latency-and-timing.md)
