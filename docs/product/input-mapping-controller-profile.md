# 輸入、Mapping 與 Controller Profile

> 長期產品背景；期中工作以 [團隊範圍](../team/README.md) 與 [Contract v2](../../contracts/README.md) 為準。返回 [規劃導覽](README.md)。


> 這一頁記錄 SYNQit 如何把各種實體輸入統一成可玩的虛擬 Controller。核心原則：**Input ≠ Layout ≠ Output**。

## DIY Layout

使用者自行建立 Layout，不綁死 4×4 或特定品牌。第一版優先支援 Trigger / Pad，未來再考慮 Piano Key、Knob、Slider、Encoder、XY Pad。

## Input Source

同一個 Trigger 可以綁不同輸入來源：

- MIDI Device
- Computer Keyboard
- Mouse / Touch

例如 `MIDI Note 36`、`Keyboard A`、滑鼠點擊都可以觸發同一個 Pad 01。

## MIDI Learn

選擇 Pad → Learn / Bind → 敲實體 Controller → 收到 MIDI 訊號 → 自動綁定。使用者不需要先理解 MIDI Note 編號。

## Controller Profile

Layout + Input Mapping + Output 設定可以儲存成 Controller Profile。第一版先本地儲存，未來再考慮匯入／匯出、分享與雲端同步。

## 重要分類

**Input Source** 與 **Instrument / Layout** 分開。例如 MIDI Piano Keyboard 仍然是 `Input = MIDI Device`、`Layout = Piano`；DIY Drum Pad 則是 `Input = MIDI Device`、`Layout = Custom 4×4`。

## Layout Editor 操作原則

Layout 預設協助使用者排整齊，但不限制自由排列。

- **Snap to Grid**：可開關，自動吸附格線。
- **Grid Size**：可調整吸附間距。
- **Auto Arrange**：將選取的 Controls 自動整理成規則排列，例如 4×4。
- Snap 關閉後允許完全自由位置，支援不規則、人體工學或 DIY Controller。

未來可再加入 Align、Distribute、Group、Lock 等編輯能力。

## Velocity

只要硬體有送出 MIDI Velocity，SYNQit Input Engine 應保留這個資料，不把輸入簡化成單純的「按下／放開」。

例如 Finger Drum Mode 可用 Velocity：

- 控制 Sample 播放音量／力度
- 做視覺回饋
- 未來 Practice 判斷 Accent / Ghost Note 等演奏表現

若硬體只送固定 Velocity，SYNQit 仍可正常使用，只是沒有力度資訊。

## Device 與 Mode 分離

**Controller / Device 只描述「硬體有哪些 Controls 與它們送什麼訊號」；Mode 決定「使用者要拿這些 Controls 做什麼」。**

因此同一台 DJ Controller 可以：

- 選 Finger Drum Mode，用 Performance Pads 打 Sample
- 選 DJ / Scratch Mode，用 Jog Wheel、Crossfader 等控制

同一台硬體不被綁死成單一玩法。

Mode 與 Activity 也分開：

- Mode：Finger Drum、DJ / Scratch、Keyboard、Custom…
- Activity：Play、未來的 Practice

第一階段聚焦 **Finger Drum → Play**。

原始來源：[Notion「輸入、Mapping 與 Controller Profile」](https://app.notion.com/p/3d488ed3e931817d8084d69685dad81d)。
