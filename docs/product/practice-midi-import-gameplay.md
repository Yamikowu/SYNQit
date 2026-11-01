# Practice、MIDI Import 與 Gameplay

> 長期產品背景；期中工作以 [團隊範圍](../team/README.md) 與 [Contract v2](../../contracts/README.md) 為準。返回 [規劃導覽](README.md)。


> Practice Engine 是旁邊的「裁判」，不是聲音 Output。它只需要知道使用者在什麼時間 Trigger 了什麼，因此不管聲音來自 SYNQit、DAW 或外部硬體，都可以共用練習系統。

## MIDI File Import

使用者可匯入自己的 `.mid`，系統解析 Track、Note、Start Time、Duration、Velocity、Tempo 等，再映射到 Controller Layout。

這是用來解決「只能練平台提供內容」的限制之一。

## Practice Engine

基本流程：MIDI / Pattern → 視覺提示 → 使用者 Trigger → Timing 判定 → Feedback / Score。

第一階段候選功能：

- Perfect / Good / Miss
- Early / Late
- Accuracy
- Combo
- Score
- 完成率

未來再考慮 Loop、降速、弱點分析、自動重練與難度調整。

## Gameplay 尚未定案

目前不寫死 Falling Notes。不同 Layout / Instrument 可能需要不同視覺方式，例如 Falling Notes、Grid Highlight 或 Piano Roll。

## 尚待討論

- MIDI 如何自動對應不同 Layout？
- MIDI 需要的 Note 多於 Controller Trigger 時怎麼處理？
- Piano、Pad、E-Drum 可以共用多少 Practice Engine？
- Velocity 是否納入評分？

原始來源：[Notion「Practice、MIDI Import 與 Gameplay」](https://app.notion.com/p/3d488ed3e93181b4a758e8115c7a128a)。
