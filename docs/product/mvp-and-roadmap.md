# MVP、技術方向與待決策

> 長期產品背景；期中工作以 [團隊範圍](../team/README.md) 與 [Contract v2](../../contracts/README.md) 為準。返回 [規劃導覽](README.md)。


> 這頁只放「還沒決定」以及第一版範圍，避免把討論中的想法誤寫成產品承諾。

## 目前技術方向

暫定 React + TypeScript + Vite。第一版傾向 Web Prototype，不先做帳號／後端。MIDI、Mapping、Practice、Timing 邏輯不要與 React UI 綁死，保留未來桌面 App / Electron / 原生音訊整合的可能。

## 第一版資料

先使用 LocalStorage / IndexedDB。等真的需要跨裝置同步、分享、排行榜、社群等，再加入 Backend / Account。

## 目前產品骨架

**Build → Bind → Play → Practice**

- Build：建立 Layout
- Bind：綁定 MIDI / Computer Keyboard 等 Input
- Play：Sample 或 MIDI Out 演奏
- Practice：匯入 MIDI / Pattern 做視覺練習與 Timing 判定

## 待決策

- MVP 是否包含 MIDI File Import？
- MVP 是否包含 MIDI Out / DAW Mode？
- Record Sample 要第一版做，還是先只有 Upload？
- 第一版是否只支援 Trigger / Note On？
- CC、Encoder、Slider 何時加入？
- Gameplay 第一版採哪一種視覺？
- Web Prototype 到什麼條件才需要桌面 App？
- 可接受的實測延遲與 Timing 誤差目標要定多少？

## 第一階段已收斂範圍

第一階段先不以 Practice / Melodics 式教學為主，核心是 **Finger Drum → Play**。

預計包含：

- DIY Layout Editor
- 自由拖曳與 Snap On / Off
- Auto Arrange
- MIDI Device / Computer Keyboard / Mouse-Touch Input
- MIDI Learn / Mapping
- 保留 Velocity
- Sample：Built-in / Upload / Record
- 錄製 Sample 的簡單 Edit：Preview、Trim、Volume、Replace / Delete
- Play Mode
- Layout / Controller Profile 本地儲存

**MIDI Out → Logic Pro / DAW**：希望納入；若實作或 Web 限制會拖慢核心 MVP，可作為 Phase 1.5。

Practice / MIDI File Import 暫時後移。

## AI + MCP 方向

MCP 是正式產品方向，同時可作為學校作業展示，但不應先於基本 Core 實作。

原則：**人操作 UI 與 AI 操作 MCP，最後都呼叫同一套 SYNQit Core。**

例如：

```text
React UI ─┐
          ↓
      SYNQit Core
          ↑
AI → MCP ─┘
```

第一批 MCP Tools 可圍繞 Layout：

- get_current_layout
- create_layout
- add_trigger
- move_trigger
- resize_trigger
- delete_trigger
- set_trigger_label
- arrange_grid

## AI Controller Setup（後續）

AI 可降低建立 Controller Profile 的門檻：

- **Describe with AI**：例如「4×4 pads + 2 knobs」
- **Find my device**：依設備名稱搜尋既有 Profile / 規格
- **Scan Controller**：拍攝控制器照片，AI Vision 偵測 Pads / Knobs / Sliders / Jog Wheels 等並產生初始 Layout
- **Community Layout**：搜尋其他使用者分享的 Profile
- **Manual Build**：永遠保留手動建立

照片辨識主要負責 **Layout 推測**；真正 MIDI Mapping 應以實際硬體訊號為準，再透過 MIDI Learn / Quick Learn 確認。

若 AI 搜尋圖片、3D Model 或其他素材，必須檢查授權，不直接抓取來源不明素材。

## 開發大步驟

### Phase 0 — 核心技術驗證

先做最小 Prototype：Controller → MIDI Event → 畫面反應 → Sample 播放。

重點驗證 Web MIDI、Velocity、Web Audio 與實際延遲。詳見 [Phase 0 實作 Brief](../archive/phases/phase-0-core-validation.md)。

### Phase 1 — Layout Core

建立最小 Layout Editor：

- Add / Move / Resize / Delete Trigger
- Snap On / Off
- Grid
- Auto Arrange
- Save / Load Layout

UI 先求操作清楚，不急著做精緻視覺。

實作範圍與操作規則見 [Phase 1 實作 Brief](../archive/phases/phase-1-layout-core.md)。

### Phase 2 — Mapping + Sample + Play

完成真正可玩的 SYNQit：

- MIDI Learn
- Computer Keyboard Mapping
- Built-in / Upload / Record Sample
- Simple Sample Edit
- Velocity → Sample response
- Play Mode
- Controller Profile

實作範圍、順序與驗收條件見 [Phase 2 實作 Brief](../archive/phases/phase-2-mapping-sample-play.md)。

### Phase 2.5 — DAW Routing

驗證 MIDI Out / Virtual MIDI → Logic Pro。

若 Web 能穩定完成就保留 Web；若平台限制明顯，再評估 Desktop App。

實作範圍、路由安全規則與實機驗收條件見 [Phase 2.5 實作 Brief](../archive/phases/phase-2-5-daw-routing.md)。

### Phase 3 — MCP

把已驗證的 Core 能力暴露成 MCP Tools。

先讓 AI 能讀取、建立、修改、排列 Layout，而不是讓 MCP 自己另做一套邏輯。

### Phase 4 — AI Setup Assistant

加入自然語言建立 Layout、設備搜尋、Community Profile；之後再加入 Controller Photo Scan → AI Vision → 自動 Layout → MIDI Learn 驗證。

### Phase 5 — UI / UX Polish

核心流程穩定後再建立完整 Design System、動畫、Play Mode 視覺與品牌風格。UX 骨架要早決定，但精緻 UI 不阻塞前期功能。

### Phase 6 — 新 Mode / Practice

之後再加入 Finger Drum Practice、DJ / Scratch Mode、Keyboard Mode 等。不同 Mode 可以有自己的玩法與教學介面，共用底層 Input / Layout / Mapping 能力。

## 目前仍待決策

- MIDI Out 在 Web 的實際可行性與跨平台方案
- Record Sample 要支援哪些音訊格式與最小編輯能力
- Layout 第一版是否只支援 Trigger，還是同步做 Knob / Slider
- 實測後可接受的 Input → Sound 延遲目標
- AI / MCP 學校作業需要展示到哪一層

原始來源：[Notion「MVP、技術方向與待決策」](https://app.notion.com/p/3d488ed3e9318108b28be44e1092842d)。
