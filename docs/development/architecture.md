# SYNQit 目前實作架構

[目前實作／驗收](STATUS.md) · [使用方式](usage.md) · [Contract](../../contracts/README.md)

React 提供 Practice、Layout、綁定、Play 與 Phase 0。FastAPI 提供節奏生成、評分、建議和歷程。共用 Schema 位於 `contracts/schema.json`，Python／TypeScript 型別由它產生。

## Practice 執行路徑

1. **取得節奏。** AI 對話將原文、預設、近期對話及選取譜面送到 `POST /api/chat-practice`。一次模型呼叫回傳文字及可選候選。啟用規則檢查時，FastAPI 在程序內驗證候選，部分缺拍可依規則補齊後重驗。也可使用 MIDI 匯入或人工範例。
2. **跟打與評分。** React 捕捉鍵盤或 Pad 打擊，以播放第一拍為時間基準。`POST /api/score` 在 FastAPI 呼叫確定性配對函式，再存入 SQLite。
3. **查證建議。** `POST /api/practice-advice` 由 FastAPI Host 編排。MCP Client 經 stdio 啟動本機 MCP Server。Host 取出角色 prompts，再替 Tutor 與 Verifier 各自讀取同一次練習的統計與逐拍證據。Tutor 提案後，Host 核對引用與 BPM，Verifier 以新取得的工具結果審查；必要時最多修正一次。已查證的建議或經程式核對的文字回饋保存至 SQLite。

生成與評分的正式 HTTP 路徑直接使用 Python 函式。MCP 提供相同評分與驗譜能力給獨立 Client，Practice 的建議路徑實際透過 MCP 取證。代理由 Host 固定安排角色和工具。參見 [MCP 元件與啟動方式](../../server/mcp/README.md)、[期末架構圖](../school/mcp/SYNQit_Architecture.pdf)及[三個驗證案例](../school/verification/FINAL.md)。

## 自由演奏的輸入與輸出

```mermaid
flowchart LR
  MIDI[所選 MIDI Input] --> Parser[Note On / Off 解析]
  Keyboard[電腦鍵盤] --> Input[Phase 2 輸入處理]
  Pointer[滑鼠 / 觸控] --> Input
  Parser --> Input
  Input --> Mapping[Controller Profile 綁定]
  Mapping --> Trigger[穩定的 Trigger ID]
  Trigger --> Visual[Play 畫面高亮]
  Trigger --> Setup[Sample 指派 / Trim / Volume / 播放方式]
  Setup --> Player[Web Audio 播放器]
  Player --> Output[網頁音訊輸出]
  Trigger --> MidiSetup[MIDI Out Channel / Note / 開關]
  MidiSetup --> Router[MIDI Output Router]
  Router --> MidiOutput[所選 MIDI Output]
```

MIDI Controller 提供的是**輸入訊號**；網頁 Sample 由 Web Audio 播放。若使用者設定並啟用 MIDI Out，Trigger 也能向所選端口送出 MIDI Note，由 DAW 或外部音源負責發聲。MIDI Note On 帶原始 Velocity；鍵盤與畫面點按使用固定 Velocity 100。未綁定的 MIDI Note 不觸發 Trigger；沒有 Sample 的 Trigger 仍可輸出 MIDI。

## 模組與狀態歸屬

| 模組 | 目前責任 |
| --- | --- |
| [`src/App.tsx`](../../src/App.tsx) | 持有目前 Layout 與導覽入口：Layout 編輯、綁定與 Sample、Play、Practice、Phase 0 測試。啟動時嘗試載入上次的 Layout；編輯器與 Phase 2 共用這份 Layout。 |
| [`src/practice/Practice.tsx`](../../src/practice/Practice.tsx)、[`usePractice.ts`](../../src/practice/usePractice.ts) | 對話、選項、候選顯示、取消與播放狀態。 |
| [`src/practice/conversation.ts`](../../src/practice/conversation.ts) | 本機對話保存、恢復與近期上下文。 |
| [`useFollow.ts`](../../src/practice/useFollow.ts)、[`midi-import.ts`](../../src/practice/midi-import.ts) | 跟打、評分／建議／歷程與 MIDI 轉換。 |
| [`src/practice/player.ts`](../../src/practice/player.ts)、[`timeline.ts`](../../src/practice/timeline.ts) | 節奏轉時間與 Web Audio 排程。 |
| [`server/api/app.py`](../../server/api/app.py)、[`chat.py`](../../server/api/chat.py) | HTTP 入口、對話生成、期限、候選與證據處理。 |
| [`server/planner/service.py`](../../server/planner/service.py)、[`server/verifier/service.py`](../../server/verifier/service.py) | 模型 transport／生成與確定性規則檢查。 |
| [`practice.py`](../../server/api/practice.py)、[`advice.py`](../../server/advice.py)、[`practice_store.py`](../../server/practice_store.py) | 期末 HTTP 路由、MCP Client 與雙角色編排、SQLite 持久化。 |
| [`src/layout/core.ts`](../../src/layout/core.ts) | `LayoutV1`、預設 4×4 Trigger、幾何操作、Snap／Auto Arrange、資料驗證。操作不依賴 React。 |
| [`src/layout/LayoutEditor.tsx`](../../src/layout/LayoutEditor.tsx) | Build 畫面的選取、拖曳、縮放、屬性編輯及儲存／載入操作。儲存與載入會經由 `App` 接到整個工作空間。 |
| [`src/phase2/core.ts`](../../src/phase2/core.ts) | `ControllerProfileV2`、V1 遷移、MIDI／鍵盤綁定、衝突處理、Trigger 的 Sample／MIDI Out 設定及 Profile 驗證。Mapping 以 Trigger ID 關聯 Layout。 |
| [`src/phase2/Phase2.tsx`](../../src/phase2/Phase2.tsx) | Bind 與 Play 畫面，管理所選 MIDI Input／Output、MIDI Learn、鍵盤／指標事件、按住來源、觸發高亮、錄音流程及兩種輸出設定。此層目前負責事件協調。 |
| [`src/phase2/midi-output.ts`](../../src/phase2/midi-output.ts) | 管理工作階段 MIDI 路由、Note On／Off 配對、同音重觸發與停止輸出；送出失敗時關閉路由。 |
| [`src/phase2/samples.ts`](../../src/phase2/samples.ts) | 內建 Sample 清單、自訂音檔的 IndexedDB 讀寫及解碼／大小／長度檢查。 |
| [`src/phase2/player.ts`](../../src/phase2/player.ts) | 預載 AudioBuffer、啟用 AudioContext、套用 Trim／Volume／Velocity、建立每次播放的聲源；按住模式提供放開停止。 |
| [`src/midi.ts`](../../src/midi.ts)、[`src/Phase0.tsx`](../../src/Phase0.tsx)、[`src/audio.ts`](../../src/audio.ts) | Phase 0 的 Note 解析、固定 Note 36–51 測試畫面及單一 Sample 播放。Phase 2 共用 Note 解析，沒有沿用固定 Pad 映射。 |

## 資料模型

**Layout** 與 **Profile** 分開：

- `LayoutV1` 保存 Layout ID、名稱、960 × 600 邏輯畫布、格線尺寸，以及 Trigger 的穩定 ID、標籤、顏色、整數位置與尺寸。移動、縮放、改名、排列不改 Trigger ID。舊 Layout 缺少顏色時，讀取後使用中性灰預設色；既有位置和尺寸不變。
- `ControllerProfileV2` 以 `layoutId` 指向一份 Layout；每個 `TriggerSetup` 以 `triggerId` 指向 Trigger。它可保存一筆 MIDI 輸入 `{channel, note}`、一個 `KeyboardEvent.code`、Sample、Trim、Volume、播放方式、Sample 開關及一組 MIDI Out Channel／Note／開關。同一份 Profile 不允許兩個 Trigger 使用相同 MIDI **輸入** Channel + Note 或鍵位。舊 V1 讀取時遷移，新路由預設關閉。
- Profile 不複製 Layout 幾何；音訊 Blob 不放進 Layout 或 Profile。刪除 Trigger 時，相關設定會從工作中的 Profile 移除，儲存前再次依目前 Layout 清理與驗證。
- 既有設定沒有 `playbackMode` 時採**單次播放**；可為個別 Trigger 改成**按住播放、放開停止**。音檔播完不自動循環。

資料操作與儲存行為見 [操作說明](usage.md)。

## 輸入、觸發與聲音

1. 使用者在安全頁面授權 Web MIDI 並選一個 Input。共用的 `parseNoteMessage` 只解析 Note On／Off，將 Velocity 0 的 Note On 視為 Note Off；CC 等訊息不進入播放流程。MIDI Learn 取第一個有效 Note On，記下 Channel + Note。
2. Play 以 Profile 查出 `triggerId`。鍵盤綁定使用 `KeyboardEvent.code`；文字輸入、修飾鍵與按鍵自動重複不觸發。畫面 Trigger 可直接以滑鼠或觸控觸發。
3. 單次播放每次建立新的 `AudioBufferSourceNode` 與 GainNode，可快速重疊播放；Note Off／keyup／畫面放開不截斷音效。按住模式則追蹤每個 MIDI Note、鍵盤鍵位或指標來源，在 Note Off、keyup、Pointer Up／Cancel、切離 Play 或視窗失焦時停止該次播放並清除高亮。
4. 播放器以已解碼的 Sample 和 Trigger 設定決定起訖時間及增益。MIDI 使用原始 Velocity 0–127；鍵盤與指標固定使用 100。瀏覽器要求使用者明確按「啟用聲音」；重新整理後須再次啟用。
5. 若已選 Output 並啟用 MIDI 路由，Trigger 按下與放開會獨立送 Note On／Off；Sample 的單次／按住模式不決定 MIDI Note 長度。路由記住送出時的端口／Channel／Note，失焦、切離 Play 或停用時嘗試送出 Note Off。Output 斷線時可能無法送達，需在 DAW 端處理殘留音符。

## Sample 與本機儲存

- 內建 Kick、Snare、Hi-Hat 是 [`public/samples/`](../../public/samples) 中的專案原創 WAV。使用者也可上傳音檔或透過 `MediaRecorder` 錄音；瀏覽器須能解碼，單檔限制 10 MB、30 秒。Trim 與 Volume 是 Profile 設定，不改寫原始 Blob；Preview 與 Play 共用播放器。
- `localStorage` 的 `midid.layout.v1` 存 Layout，`midid.profile.v2` 存新 Profile。若無 V2，讀取時可驗證並遷移舊 `midid.profile.v1`；舊鍵不會在載入時覆蓋。儲存工作空間時 Layout 與 V2 Profile 先驗證，再寫入；若寫入失敗，程式嘗試還原原本的存檔。重新整理後自動載入上次儲存內容；編輯器也提供明確載入與未儲存修改確認。Output 端口與路由啟用狀態不持久化。
- IndexedDB 的 `midid.samples.v1`／`samples` store 保存上傳或錄製的音訊 Blob 與名稱、格式、時長。上傳／錄音成功後即寫入音檔；Profile 的 Sample 指派仍需儲存工作空間。正在被任一 Trigger 使用的自訂 Sample 不可刪除。
- 這些資料都屬於目前瀏覽器的網站資料；清除網站資料會移除存檔和自訂音檔。沒有帳號、雲端同步或匯入／匯出。

## 驗證邊界與下一步

`npm test` 覆蓋 Phase 0 MIDI 解析、Phase 1 Layout 幾何／驗證、Phase 2 Mapping／播放器，以及 Phase 2.5 Profile 遷移與 MIDI 輸出協調；`npm run build` 檢查 TypeScript 與 Vite 建置。瀏覽器操作與尚待補記的實機條件列於 [Phase 2 測試紀錄](../evidence/README.md#phase-2)及[Phase 2.5 測試紀錄](../evidence/README.md#phase-2-5)。Logic Pro 虛擬 MIDI 路由和輸入到出聲延遲尚未實機驗收。

Play 的事件協調位於 `Phase2.tsx`，Mapping、音檔儲存、播放器及 MIDI 輸出各有模組。Practice 以相同工作空間綁定與輸出設定取得鼓件及音源。API 與資料格式以 [Contract](../../contracts/README.md) 為準。

品牌名稱為 SYNQit；`midid.*` 是既有瀏覽器儲存識別碼，仍需相容讀取既有 Layout、Profile 與音檔。
