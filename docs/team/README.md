# 四人協作與期中交付

[文件導覽](../README.md) · [Contract v1](../../contracts/README.md)

本頁是工作分工、範圍與 Git 規則的共同依據；資料與驗證規則以 Contract 為準。


## 目前狀態

目前已建立協作目錄、工作規格，以及 Contract v1 的 Schema、TypeScript 型別、API/規則與人工範例；未實作 AI API、Planner、Verifier、Practice 或 MCP。現有 React + Vite 的 Layout、Bind、Play、Phase 0 保持原位置與啟動方式。`npm run dev` 仍只啟動前端，`npm test`、`npm run build` 仍驗證既有程式。

## 共同目標與範圍

選擇一首預先整理的四小節鼓組片段，輸入難度與目標 BPM，真實呼叫 LLM 產生練習譜，顯示、播放並基本跟練。固定 4/4、Kick / Snare / Hi-Hat；先不做任意歌名扒譜、音訊轉譜、完整 MIDI 匯入、多樂器或自動修正循環。

期中交付：可操作的 System 1、至少兩個真實 AI 失敗案例與 Verification Log、MCP 與多代理改造藍圖、英文 8 分鐘簡報及問答準備。完整 MCP 與 Verifier Agent 留待後續。

## 分工與目錄

| 成員 | 責任 | 主要目錄 |
| --- | --- | --- |
| A / UI | 輸入、節奏格、播放排程、跟練與結果顯示 | [src/practice](../../src/practice/README.md) |
| B / Server | 歌曲資料、API、流程串接、評分與 MCP 工具規劃 | [server](../../server/README.md) |
| C / Planner | 模型串接、Prompt、結構化生成、品質調整 | [server/planner](../../server/planner/README.md) |
| D / Verifier | 驗證規則、測試、實測失敗紀錄與架構設計 | [server/verifier](../../server/verifier/README.md)、[evaluation](../../evaluation/README.md) |

共用契約見 [contracts](../../contracts/README.md)。B 維護、四人共同確認。每人負責自己模組的測試與串接，不能全部留給 A 或 B。

## 執行流程

```mermaid
flowchart LR
  UI[UI] --> API[Server API]
  DATA[歌曲資料] --> API
  API --> PLAN[Planner / LLM]
  PLAN --> CHECK[Verifier 規則檢查]
  CHECK --> API
  API --> RESULT[UI 顯示結果或錯誤]
  RESULT --> PLAY[瀏覽器播放與跟練]
  PLAY --> SCORE[評分工具]
```

期中失敗先顯示錯誤並允許手動重新生成；不把基本規則檢查稱作已完成的 Verifier Agent。未來由 Server 協調 Planner 修正與再次驗證，設定重試上限。

## Git 邊界

- 各自 clone，從共同可建置的 main 開 `codex/practice-ui`、`codex/server-data`、`codex/planner`、`codex/verifier`。
- A 統一修改 `src/App.tsx`、`src/phase2/Phase2.tsx` 與前端全域樣式；其他人透過介面交付，不直接修改這些入口。
- B 維護後端啟動入口；C、D 各自交付模組供 B 匯入。
- 根目錄 package.json、package-lock.json、vite.config.ts、tsconfig.json 由 A 統一修改；B 提出後端需求。不要各自安裝後同時提交 lockfile。
- contracts 變更先共同確認並合併，再修改依賴模組。不要建立四份不同資料格式。
- 小 PR、每天同步 main；合併前執行相關測試。前端及共用邏輯變更執行 `npm test`、`npm run build`，後端加入後補自己的檢查。README 不代表功能已完成。
- 不提交 API 金鑰、個人環境檔、node_modules、dist 或含敏感資訊的模型紀錄。不對共同分支任意 force push。

## 一週里程碑

1. Day 1：確認範圍、模型帳號與費用上限、確認現有 Contract v1 與人工範例、準備正式來源資料。
2. Day 2：四人用共用範例平行開發；Planner 完成第一次真實模型呼叫。
3. Day 3：第一次串通來源 → LLM → 檢查 → UI → 播放；尚未串通就縮小範圍。
4. Day 4：跟練、基本評分、邊界測試與原始模型紀錄。
5. Day 5：凍結功能、完成兩筆失敗分析與 System 2 藍圖。
6. Day 6–7：英文簡報、備援錄影、計時彩排與必要修正。

## 報告分工

A：問題與 KPI（1.5 分鐘）；C 主講、A 操作：System 1（2.5 分鐘）；D：失敗分析（2 分鐘）；B：MCP 與多代理藍圖（2 分鐘）。每人負責自己部分的素材、說明與問答。
