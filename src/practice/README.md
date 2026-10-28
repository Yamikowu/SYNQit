# A 工作區：UI 與播放

[完整 A 任務書與 AI 指令](../../docs/development/a-ui/README.md) · [分級唯一依據](../../docs/team/SCOPE.md) · [技術/命令](../../docs/team/TECH_RULES.md) · [Contract](../../contracts/README.md)

## 目前狀態

此目錄尚無 Practice 實作；既有 Layout/Bind/Play 位於原模組，保留。這次僅更新文件，未新增播放/跟練業務功能。

## 期中必做

依任務書完成條件表單、生成 API adapter、四小節譜/說明顯示、音效播放/停止/重播、必要錯誤與狀態處理。先用標示的共用人工範例獨立開發，交付 API adapter 後由 B 接真實模型流程；不能以 fixture 代替最終真實展示。

## 期中加分

鍵盤/MIDI 跟練、倒數/播放線、時間紀錄與 Python 評分結果 UI。既有功能保留；不要求它們先完成才能交期中必做。

## 未來／期末

個人化練習/回饋、更多來源/樂器、Agent 結果操作介面；本輪只參與藍圖，不重建前端或完成整套 Agent/MCP。

## 交付與修改

交付獨立可操作 UI、adapter、測試與接線說明給 B；B 負責整合與展示，A 只修回報的個人前端問題。檔案/測試/驗收/AI 指令以任務書為準，數值只引用 contracts，技術只引用 TECH_RULES。

A 統一處理必要 App.tsx/Phase2.tsx/前端共用配置整合，不只寫 localStorage 假裝更新工作中狀態。完成實作後在本頁補真實啟動與驗證結果，規劃不標完成。
