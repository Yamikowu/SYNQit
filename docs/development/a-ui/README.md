# A 任務書：UI 與 Practice（前兩天交付）

[共同五天計畫](../../team/README.md) · [技術規則](../../team/TECH_RULES.md) · [工作區](../../../src/practice/README.md)

## 你在做什麼

使用者輸入三曲風/兩程度/三 focus、BPM 與可用鼓聲；你把 AI 直接產生的四小節鼓譜變成能看、能聽、能用鍵盤跟練的介面。使用 React + TypeScript；B 是專案負責人，負責 Python API。你不需要懂模型或替 C/D 寫後端。

## 必讀（依順序）

1. 上方共同計畫與技術規則。
2. [前端型別](../../../contracts/index.ts)、[HTTP](../../../contracts/API.md)、[時間/譜規則](../../../contracts/RULES.md)。
3. [共用範例導覽](../../../contracts/examples/README.md)，特別是 options-response、generation-success、generation-failure、score-success。
4. [現有架構](../architecture.md)、src/App.tsx、src/phase2/Phase2.tsx、src/phase2/player.ts、src/phase2/samples.ts。先理解可重用能力，不複製整套 Play。

## 可以修改什麼

主工作區 src/practice/；可為接入口修改 App.tsx、Phase2.tsx、必要前端設定。不要重寫既有 Layout/Bind/Play，不改 server/、contracts/ 或 D 的測試資料。若需要契約欄位先找 B。

## 實作清單與建議檔案（名稱可調整，責任不可混）

- Practice.tsx：從既有導覽進入；由 GET /api/practice-options 顯示 style/difficulty/focus、BPM 與 allowedInstruments。預設三種鼓聲全選；focus 所需樂器不得被取消，或明確禁止提交並說明原因。顯示生成按鈕與練習說明。
- api.ts：單一前端 adapter，提供練習選項、生成與 P1 評分；fixture/http 使用相同輸入輸出型別，不把資料寫死在元件。
- fixture-api.ts：載入共用 JSON 範例。只能明確開啟的開發模式，畫面標「人工範例」，不可在 API 失敗時自動冒充真實回應。
- timeline.ts / player.ts：依 BPM、beat 算時間與 Web Audio 排程；四小節節奏格、目前播放位置、倒數、開始/停止/重播。使用已解碼音色，使用者手勢啟用音訊。
- input.ts：至少鍵盤可跟練，固定 kick=KeyA、snare=KeyS、hihat=KeyD，畫面顯示對照；文字欄位聚焦/按鍵重複不演奏。未開始或倒數時不記錄。
- performance：記錄 instrumentId/timeMs，時間對齊練習起點；音訊排程與 performance 時鐘要明確轉換。BPM 改變只影響新請求，演奏中不偷偷改曲。
- practice.css：可清楚辨識節奏即可，不做落下式遊戲或重新設計整個網站。

## Day 1

先用 options-response / generation-success 顯示完整選項、鼓譜與播放；手動開啟聲音後可聽到四小節。提供固定按鍵跟練與停止，先不等後端。完成實際 HTTP adapter 的請求/回應處理，不需要 API 已上線。

## Day 2

接 fixture 成功/失敗切換、錯誤與手動重試；加入過期請求保護、停止/切頁/失焦清理。提供 Vite /api proxy 對應 http://127.0.0.1:8000（目標，由 B 建服務）；HTTP 模式不得回落到 fixture。人工 fixture 只對應其自帶 request；若切換到沒有對應範例的條件，要明確提示或限制 fixture 選項，不能假裝固定範例是動態生成。提交能獨立操作的 PR 與 HANDOFF.md。

## 狀態與錯誤必須完整

選項載入、生成中、成功、失敗、音訊未啟用、播放中、停止/完成。重複生成須取消或忽略舊結果；新條件/新結果不能與舊播放重疊。只允許通過契約/驗證的結果播放；顯示錯誤 code/message，不播錯誤候選。Python 回錯顯示錯誤，不由 UI 自行補譜。

## P1（P0 完成才做）

跟練結束 POST /api/score，顯示 hit/miss/extra/accuracy/偏差；分數只能來自 Python API。評分失敗不刪除演奏紀錄、不阻止重播。MIDI 跟練若沿用容易可加入，無實體設備時明確標示未驗收，不影響鍵盤 Demo。

## 驗收與測試

- npm run contracts:check、npm test、npm run build 通過。
- 針對有風險的時間轉換、過期回應、事件清理做必要測試，不只測固定常數。
- 實際瀏覽器操作：選曲風→生成→啟用聲音→倒數→播放→A/S/D 跟練→停止→重播；切頁/失焦不殘留聲音或事件。
- 無 API 可用時 fixture 模式仍可展示，但明確標示人工資料；正式 HTTP 模式要由 Day 3 與 B 實測。
- 不宣稱已驗證真實 MIDI 硬體或端到端延遲，除非真的測過。

## Day 3–5 接線責任

你自己接 B API 並修前端問題，不只交畫面等 B 改。Day 4 P0 穩定才接評分，Day 5 提供示範操作與備援錄影。

## 直接貼給 AI

```text
我負責 A/UI，在自己的 codex/practice-ui 分支，B 是專案負責人。
請讀 docs/team/README.md、docs/team/TECH_RULES.md、docs/development/a-ui/README.md，以及文件連結的v2 契約和現有程式。
依任務書完成 A 的 P0，不只提出計畫；先用共用 JSON fixture 做可操作畫面/播放/鍵盤跟練，同時提供 HTTP adapter。
fixture 模式必須標示，API 失敗不能冒充真實生成。只修改 A 範圍，契約或後端需求記入交接，不擅自改別組。
完成必要測試、建置與可用的瀏覽器操作檢查；未能執行的檢查如實寫明。
交付 docs/development/a-ui/HANDOFF.md，說明啟動、模式切換、測試結果、待接線項目和實際完成範圍。
```
