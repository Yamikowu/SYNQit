# 產品背景（原始概念）

[回長期規劃導覽](README.md)

本頁保留原始產品構想。期中工作範圍以 [團隊規格](../team/README.md) 與 [Contract](../../contracts/README.md) 為準。

# MiDiD 產品概念雛形

> **一句話定位**：讓任何人把自己的輸入裝置映射成可玩的虛擬樂器／Controller，並用它來演奏、路由與練習 MIDI。
>
> 核心方向：**Build → Bind → Play → Practice**。

## MiDiD 是什麼

MiDiD 不綁死特定品牌、4×4 Drum Pad 或單一樂器。使用者可以建立自己的 Layout，把 MIDI Device、Computer Keyboard、Mouse / Touch 等輸入綁到虛擬 Trigger，再決定要由 MiDiD 播 Sample、送 MIDI 到 DAW，或進入 Practice Engine 做練習與 Timing 判定。

第一階段仍以自己的 4×4 MIDI Drum Pad 作為主要測試裝置，但底層不寫死 4×4。

## 核心流程

```text
Build Layout
     ↓
Bind Input
     ↓
Trigger
  ↙   ↓   ↘
Sample MIDI Out Practice
```

## 專案文件

- [輸入、Mapping 與 Controller Profile](input-mapping-controller-profile.md)
- [Sound、Sample 與 DAW Output](sound-sample-daw-output.md)
- [Practice、MIDI Import 與 Gameplay](practice-midi-import-gameplay.md)
- [低延遲與 Timing 原則](latency-and-timing.md)
- [MVP、技術方向與待決策](mvp-and-roadmap.md)
- [Phase 0 — 核心技術驗證](../archive/phases/phase-0-core-validation.md)
- [Phase 1 — Layout Core](../archive/phases/phase-1-layout-core.md)
- [Phase 2 — Mapping + Sample + Play](../archive/phases/phase-2-mapping-sample-play.md)
- [Phase 2 測試紀錄](../archive/phases/phase-2-test-record.md)
- [Phase 2.5 — DAW Routing 實作 Brief](../archive/phases/phase-2-5-daw-routing.md)
- [Phase 2.5 測試紀錄](../archive/phases/phase-2-5-test-record.md)

這份首頁保留產品總覽；目前程式模組、資料與事件流程見[實作架構](../development/architecture.md)，功能細節和後續規劃見對應文件。

原始來源：[Notion「MiDiD 產品概念雛形」](https://app.notion.com/p/3d488ed3e931816bba04cebfcdcd3d63)。後續以 `docs/` 內文件維護規劃。

## 團隊協作

四人期中工作範圍、目錄擁有者與 Git 規則見 [協作指南](../team/README.md)；這裡是長期產品概念，現行HTTP／對話／D／播放與驗收以 [STATUS](../development/STATUS.md) 為準。
