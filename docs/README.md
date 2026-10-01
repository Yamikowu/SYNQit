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
- [Phase 0 — 核心技術驗證](phase/phase-0-core-validation.md)
- [Phase 1 — Layout Core](phase/phase-1-layout-core.md)

這份首頁保留產品總覽；功能細節、技術原則與未決問題放在對應文件。早期的完整概念草稿見 [architecture.md](architecture.md)。

原始來源：[Notion「MiDiD 產品概念雛形」](https://app.notion.com/p/3d488ed3e931816bba04cebfcdcd3d63)。後續以 `docs/` 內文件維護規劃。
