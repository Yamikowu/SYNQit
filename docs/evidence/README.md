# 歷史驗收與證據索引

這裡保留既有演奏功能及期中原型的驗收結果，依原日期閱讀。現在的功能、待辦與分工見 [團隊文件](../team/README.md)。

`runtime/` 保存原始 JSON 摘要與截圖；檔案內容保持原樣，其中的路徑與版本是當時快照。原始模型記錄另見 [evaluation/records](../../evaluation/records/README.md)。

2026-12-13 本輪新增 [實作二後端驗收](runtime/practice-backend.md)：評分／SQLite／MCP／建議與歷程，以及歷史案例重驗和明示的受控模型注入。以下各節仍依歷史日期閱讀。


## phase-0

### Phase 0 測試紀錄

### 執行環境

| 項目 | 紀錄 |
| --- | --- |
| 日期 | 2026-09-29 |
| OS | 開發環境 macOS 15.7.9；實機測試時再確認 |
| 瀏覽器／版本 | Codex 內建瀏覽器已做頁面檢查，版本未記錄；目標桌面 Chrome 尚未實測 |
| MIDI Controller | 尚未提供實體設備 |
| 音訊輸出 | 2026-10-02 使用者確認網頁可播放聲音；實際輸出設備及有線／藍牙方式待補記錄 |
| Sample | 專案原創 `phase0-kick.wav`，44.1 kHz／單聲道／約 0.28 秒 |
| 固定映射 | Note 36–51 → Pad 1–16；各 Channel 共用同一組 Pad |
| Velocity 行為 | 程式保留 0–127 原始值；實機是否可變尚未驗證 |

### 重複測試步驟

1. 用桌面瀏覽器打開 `http://127.0.0.1:5173/`，記下瀏覽器版本、OS、Controller 與音訊輸出。先用有線輸出；藍牙另開一份紀錄。
2. 按「連接 MIDI」，授權後選 Input；測試拒絕權限、無設備、拔插與重新連接。另用不支援 Web MIDI 的瀏覽器檢查提示。
3. 等 Sample 預載後按「啟用聲音」。重整頁面再試一次啟用流程。
4. 單次敲擊 Note 36 與 51，核對 Pad、Note、Channel、原始 Velocity、時間與聲音。
5. 輕敲、重敲同一 Pad，記錄 Velocity 是否變動，主觀比較音量。若硬體固定值，明確註記。
6. 測試 Note Off、Velocity 0 的 Note On、CC／其他訊息；確認沒有額外播放。
7. 連打與快速重複同一 Note；觀察高亮回復、聲音重疊與漏事件。
8. 讀取事件表的 MIDI 時間、進入處理時間、`start()` 呼叫時間與瀏覽器 latency。記錄主觀聽感。若使用外部量測，另記設備、接線、同步方式和測值。

### 結果

| 檢查 | 結果 | 證據／備註 |
| --- | --- | --- |
| MIDI 解析與固定映射單元測試 | 通過 | `npm test`：4 項通過 |
| TypeScript 與 Vite 建置 | 通過 | `npm run build`：成功產生 `dist/` |
| 瀏覽器載入與無設備狀態 | 部分通過 | Codex 內建瀏覽器顯示 16 Pad、Sample 已預載解碼、已授權但沒有 MIDI Input |
| 內建瀏覽器音訊啟用 | 未確認 | 點擊啟用後未觀察到狀態轉換；沒有確認出聲，需在目標桌面瀏覽器重測 |
| 網頁聲音播放（使用者實測回報） | 可出聲，測試條件待補 | 2026-10-02 使用者確認聲音由網頁播放；尚未記錄瀏覽器、觸發方式與輸出設備，MIDI 事件觸發及其他實機項目仍待確認 |
| MIDI 權限、設備列表與重連 | 待實機驗證 |  |
| Note／Velocity／Channel／Pad | 待實機驗證 |  |
| Note Off、Velocity 0、非 Note 不播放 | 待實機驗證 |  |
| Sample 音量差異與連打重疊 | 待實機驗證 |  |
| 有線輸出主觀延遲 | 待實機驗證 |  |
| 外部端到端延遲量測 | 未執行 | 沒有量測設備與方法，不能推算毫秒數 |

### 延遲觀察

- 程式內觀察值：待實機輸入後記錄。事件表中的 `start() - MIDI event` 僅涵蓋程式內路徑。
- 主觀聽感：待在指定輸出設備上測試。
- 可能瓶頸：尚無實測資料，不能判定。後續可比較有線與藍牙輸出，以及瀏覽器估計的 base／output latency。

### Phase 0 待補的實機驗證

用實體 Controller 確認 Note 映射與 Velocity 行為，並以有線音訊完成主觀或外部量測；再決定可接受的輸入到聲音延遲目標。Layout Core 可先獨立進行，Phase 2 的 Mapping + Play 整合前需補齊相關設備驗證。


## phase-1

### Phase 1 測試紀錄

### 環境與範圍

| 項目 | 紀錄 |
| --- | --- |
| 日期 | 2026-09-29 |
| 開發環境 | macOS 15.7.9、Node.js 24.18.0 |
| 瀏覽器 | Codex 內建瀏覽器；版本未取得。桌面 Chrome 尚未驗證。 |
| Layout | 960 × 600 邏輯畫布，預設 16 個 Trigger，格線 16 單位 |
| MIDI／音訊 | Phase 1 不與設備或 Sample 綁定；Phase 0 實測項目仍見[原紀錄](README.md#phase-0)。 |

### 自動檢查

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| Layout 幾何與儲存測試 | 通過 | `npm test`：Phase 0 + Phase 1 共 10 項通過。涵蓋 ID、邊界、Snap、群組位移、縮放、Auto Arrange、無法排列時的原狀保持、存檔驗證。 |
| TypeScript 與 Vite 建置 | 通過 | `npm run build` 成功。 |

### 瀏覽器操作

| 操作 | 結果 | 觀察 |
| --- | --- | --- |
| 首次載入 | 通過 | 顯示固定 960 × 600 畫布、16 個 Trigger、格線與未儲存狀態。 |
| 新增與改名 | 通過 | 新增後 16 → 17；標籤改成 `Kick`，ID 保持不變。 |
| Snap 與自由座標 | 通過 | 座標欄可逐字輸入 `333`，按 Enter 後 Snap 結果為 336；關閉 Snap 後可保留 X=333。 |
| 桌面拖曳與縮放 | 通過 | Pad 01 從 (192, 80) 移至 (240, 96)；從 112 × 80 縮放至 144 × 96。 |
| 多選與刪除 | 通過 | `Shift` 選取兩個 Trigger，刪除後 17 → 15。 |
| Auto Arrange | 通過 | 17 個 Trigger 依資料順序排列；Pad 01 在 (32, 32)，尺寸仍為 144 × 96。選取 Pad 03／Pad 07 後排列，因原位置會與其他 Trigger 重疊，改放在 (0, 0)／(128, 0)。 |
| 儲存、重整、載入 | 通過 | 儲存後重整，透過頁面內確認載入；恢復 17 個 Trigger、`Kick` 與 Pad 01 的 (333, 96)、144 × 96。 |
| 窄視窗拖曳 | 通過 | 600 px 視窗下畫布約 535 px 寬；拖曳約 30 × 20 px，Pad 01 邏輯座標從 (32, 32) 到 (80, 64)，符合 Snap 與比例換算。測完已還原視窗尺寸。 |
| Phase 0 入口 | 通過 | 可切換至原本固定 Note 36–51 畫面，Sample 顯示已預載並解碼；切回編輯器仍保留未儲存的 Layout。 |

### 尚待驗證

- 其他桌面瀏覽器、實體觸控螢幕的 Pointer 操作與不同縮放比例。
- 使用者實際的多份 Layout 工作流程需求；目前按 Brief 只存一份。
- 實體 MIDI、音訊出聲與延遲屬於 [Phase 0 待補測試](README.md#phase-0)，不能由這次 Layout 編輯器檢查推定通過。


## phase-2

### Phase 2 測試紀錄

### 2026-10-02 軟體檢查

| 檢查 | 結果 | 範圍 |
| --- | --- | --- |
| `npm test` | 通過，16 項 | 原有 Phase 0／1 測試，加上 Mapping 衝突、Profile 驗證、儲存／還原及放開停止播放器測試。 |
| `npm run build` | 通過 | TypeScript 與 Vite 正式建置。 |
| Codex 內建瀏覽器：Bind | 通過 | 16 Trigger 顯示、內建 Kick 指派、KeyA 綁定、音訊啟用與 Preview 操作。 |
| Codex 內建瀏覽器：儲存／重整 | 通過 | Layout 與 Profile 恢復；KeyA、Sample 指派保留；編輯器「儲存」可保存整個工作空間。 |
| Codex 內建瀏覽器：自訂音檔 | 通過 | 上傳本專案 `phase2-snare.wav`，重新整理後仍出現在 Sample 清單且維持指派。 |
| Codex 內建瀏覽器：Play | 通過 | 啟用聲音後，綁定的 KeyA 與畫面點按均使對應 Trigger 高亮；Play 畫面顯示已指派的自訂 Sample。此檢查不代表實體音訊量測。 |
| Codex 內建瀏覽器：Trim／Volume | 通過 | 設定 0.05–0.2 秒及 50% 音量，Preview 無錯誤；儲存並重整後數值保留。 |
| Codex 內建瀏覽器：按住模式 | 通過軟體操作 | 可選「按住播放，放開停止」並在重整後恢復；畫面短按及 KeyA 按下／放開後 Trigger 均未卡亮，console 無錯誤。播放器單元測試確認放開時停止聲源。實際長按聽感及實體 MIDI Note Off 待使用者回歸。 |
| 瀏覽器 console | 無警告／錯誤 | 檢查上述流程後的紀錄。 |

以上「音訊啟用」僅確認網頁顯示已啟用，Preview 操作沒有回報錯誤；本次未以實體輸出或錄音量測證明可聽品質與延遲。使用者先前已回報網頁可出聲，詳見 [Phase 0 測試紀錄](README.md#phase-0)。

### 使用者實測回報（2026-10-02）

使用者回報：**除了長按功能，目前其他基本功能都已測試且正常**。此回報補充了上表 Codex 自行執行的檢查；尚未取得逐項測試步驟、瀏覽器／OS、Controller 型號、音訊輸出方式及錄音格式，因此不把每個細項改寫為具體量測通過。

使用者指出缺少長按功能，並選擇「按住播放、放開停止」。程式已加入每個 Trigger 的播放方式設定；預設仍是單次播放。長按模式需補鍵盤、MIDI 與畫面指標的放開回歸測試。

### 待補的驗收證據

- 記錄使用者測試時的瀏覽器、OS、Controller、音訊輸出設備與有線／藍牙方式，並補上 MIDI Learn、Note／Channel／Velocity、重連與連打的觀察值。
- 若要宣稱輸入到實際出聲低於特定毫秒數，仍需外部端到端量測；目前沒有該測值。
- 錄音、觸控及其他瀏覽器如已測過，可補測試條件與結果。Codex 本次沒有麥克風與實體 MIDI 設備的直接驗證。
- 長按模式需確認 MIDI Note Off、鍵盤 keyup、畫面放開及視窗失焦時的聲音和高亮回復；本機程式檢查不能取代使用者的實際聽感。


## phase-2-5

### Phase 2.5 測試紀錄

### 2026-10-03 軟體檢查

| 檢查 | 結果 | 範圍 |
| --- | --- | --- |
| `npm test` | 通過，24 項 | 原有 Phase 0／1／2 測試，加上 Profile V1 → V2 遷移、MIDI Out 設定驗證、Note On／Off、同音重觸發、多來源放開、Input 斷線來源釋放、停止輸出與斷線傳送失敗測試。 |
| `npm run build` | 通過 | TypeScript 與 Vite 正式建置。 |
| Codex 內建瀏覽器：新 Profile | 通過 | MIDI Out 預設關閉；可設定 Trigger 輸出 Note 64，儲存並重整後仍保留。路由狀態在新工作階段顯示未啟用。 |
| Codex 內建瀏覽器：Phase 2 操作 | 通過 | 鍵盤 KeyA 綁定仍可操作，Play 顯示路由控制；無 Sample 的 Trigger 可顯示已設定的 MIDI 輸出。 |
| Codex 內建瀏覽器：600px 視窗 | 通過版面檢查 | Bind 與 Play 的新增控制可見，工具列換行後仍可操作；未驗證實際 MIDI 傳送。 |
| 瀏覽器 console | 無警告／錯誤 | 上述操作後檢查 error／warn 訊息。 |

瀏覽器檢查使用獨立的 `localhost:5174` 測試來源，避免改動既有 `127.0.0.1:5173` 工作空間。此環境未取得可用的 MIDI Output；因此瀏覽器操作沒有證明實際 `MIDIOutput.send()` 能送進虛擬端口。自動測試使用模擬端口，只證明程式訊息與狀態處理。

### 待補的實機驗收

- 記錄 macOS、瀏覽器、MIDI Controller、虛擬 Output、Logic Pro 版本與音訊設備。確認 Output 出現在 SYNQit 清單，Logic Pro 已啟用相同的虛擬輸入。
- 以 Controller → SYNQit → Logic Pro 測原樣 Channel／Note、Remap Channel／Note、原始 Velocity、Note Off、快速連打和長按；檢查 Logic 的事件監看或 MIDI 錄音結果。
- 分別測 Sample only、MIDI only、Sample + MIDI；再測鍵盤與畫面輸入。確認 Sample 的單次／按住模式不改變 MIDI Note 長度。
- 測雙來源同音、視窗失焦、切離 Play、停止所有輸出音符、Output 斷線／重連及權限拒絕。若端口斷開時有殘留音符，記錄 DAW 端的恢復方式。
- 若要宣稱端到端延遲達到特定數值，另用外部量測記錄敲擊到 Logic 實際出聲；程式內呼叫時間不算端到端量測。

**狀態：網頁功能已實作並通過目前可執行的軟體檢查；Phase 2.5 的 Web → Virtual MIDI → Logic Pro 實機驗收尚未完成。**


## practice-ui

2026-10-28 原 UI 作者交付的檢查摘要；後續接線結果見 STATUS 與 runtime 摘要。

### 自動檢查結果

| 命令／操作 | 實際結果 | 證明範圍與限制 |
| --- | --- | --- |
| `npm run contracts:check` | 通過；26 definitions、16 fixtures。 | 共用型別、fixtures 與參考規則；不是完成 D／B 的證據。 |
| `npm test` | 通過，10 個檔案、58 項測試。 | 含既有 28 項與新增 30 項；HTTP／Web Audio 為明確替身，元件為 jsdom。 |
| `npm run build` | 通過，TypeScript 與 Vite 產生 dist。 | 不代表真實 API／硬體或出聲已驗收。 |
| `git diff --check` | 通過。 | 差異格式檢查。 |

新增測試涵蓋：契約與 HTTP 狀態衝突、未知模式、固定人工條件、無 fallback、請求對帳、BPM／必要樂器、雙送出、取消後晚到成功／錯誤、非預期 AbortError 後重試、切頁保留結果、adapter 更換、StrictMode、首次掛載、音色／力度／音訊排程、完整長度／音尾、未來聲源停止、舊 session 失效與預載重試。

### 瀏覽器操作結果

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



## planner

2026-10-28／29 原生成模組作者的測試摘要。原交付時尚未執行的正式驗證，後續結果另見 Verification Log。

### 測試

| 命令 | 實際結果 | 證明範圍／限制 |
| --- | --- | --- |
| `python -m unittest discover -s server/planner -t . -v` | 8 tests OK | 離線替身：Prompt 組裝、成功解析、Markdown 外框、不修補違規候選、非 JSON、逾時、缺金鑰、原始紀錄寫檔。**不是真實模型證據** |
| `python -m unittest discover -s server/tests -t . -v` | 6 tests OK（此命令不含 C 的測試） | 契約與範例 |
| `python scripts/generate-contract-types.py --check` | in sync | 未改動共用型別 |
| `python -m mypy` | Success: no issues found in 16 source files | 靜態型別 |
| 真實呼叫 `generate_practice` | 成功，metadata 為 gemini／gemini-3.6-flash／planner-v2.1-strict | 單次真實呼叫，Gemini 免費層 |
| 重試／429 行為 | 未寫自動測試 | 重試邏輯只用真實過載（503）與額度（429）情況觀察過，**沒有對應單元測試** |

未執行：OpenAI 真實呼叫；真實模型接 UI 的端到端；D 的正式驗證；曲風品質人工評估；回應時間 KPI。



## midterm-evidence

### New read-only check supporting slide 8

The original run was Rule Validator-skipped. A later offline call of validate_practice(resolvedRequest, candidate) returned passed=true with zero snare events. This does not change the original outcome and does not establish intent correctness.

### Current chat latency observations

- `a3b21ece351c4f74b133bb382d5d5934/outcome.json`: 2754.784334 ms, Rule Validator passed.
- `a5c776a315d844feb38ab89889e225c7/outcome.json`: 3428.099083 ms, Rule Validator passed.
- Same chat-practice-v1.1 acceptance chain; n=2, backend elapsed only, not browser/audio latency or a latency distribution.
- 30 s is a proposed design target introduced for the presentation, not a teacher requirement or established SLA.

