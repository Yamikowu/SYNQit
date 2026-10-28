# A 任務書：UI 與播放

[共同分級（先讀）](../../team/SCOPE.md) · [團隊分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../src/practice/README.md)

[前端實作計畫與對照](IMPLEMENTATION_PLAN.md) · [實作交接與驗證結果](HANDOFF.md)。A 必做前端已實作並有獨立測試；真實後端及完整瀏覽器驗收狀態以 HANDOFF 為準。

## 開工讀取與修改範圍

讀 [前端型別](../../../contracts/index.ts)、[API](../../../contracts/API.md)、[規則](../../../contracts/RULES.md)、[範例](../../../contracts/examples/README.md)、[現有架構](../architecture.md)。再檢查 App.tsx、Phase2.tsx、現有 player/samples，確認實際可沿用能力。

主要修改 src/practice/ 與必要前端入口；A 統一管理前端共用設定，邊界見團隊分工。不搬動/刪除既有 Layout、Bind、Play，不改後端或 Contract。

## 期中必做：實作並展示

- 使用既有 Contract 的選項表單，呼叫選項與生成 API；輸入正確、loading/錯誤/手動重試可用。
- 顯示四小節事件與生成說明，清楚讓觀眾看懂不同鼓聲/拍點；不要求重新設計複雜遊戲 UI。
- 使用者手勢啟用音訊後，依譜的 BPM/beat 播放正確內建音色，支援停止與重播；不用等使用者有 MIDI 硬體。
- 不播放失敗/無效回應；忽略過期生成結果、避免重疊播放，切頁/失焦做必要清理。
- 有 HTTP adapter；開發時可用 fixture adapter，但人工模式明顯標示，不能在真實 API 失敗時默默切換假成功。固定 fixture 的 request 不冒充任意條件的生成。
- 交付 B 可直接使用的 API adapter 與播放操作方法，讓 B 驗收真實生成→顯示→播放；獨立模組測試先完成，不等待整體上線。

## 期中加分：必做完成後才實作

- 鍵盤/MIDI 跟練、倒數/播放線、按鍵提示與時間紀錄。
- 接既有評分契約/API 顯示演奏結果；不在前端另寫與 Python 不同的演算法。
- 播放互動與視覺精緻化。已有的相關能力保留，不為這次分級刪除。

## 未來／期末：期中提出設計

個人化回饋/長期練習畫面、更多樂器或來源匯入、Agent 操作介面。前端如何送需求、預覽/套用未來 Agent 結果可參與藍圖；本輪不實作完整代理與 MCP。

## 模組完成與交付給 B

- 用共用人工範例獨立完成必做 UI/播放，不必等待 Python API 上線。
- 提供符合契約的 HTTP adapter、啟動/操作方法、fixture/真實模式切換方式、必要測試結果與已知限制。
- 欄位/音訊狀態/停止重播在自己的模組可測；不以全系統端到端完成作個人交付門檻。
- 依 [交接模板](../../team/HANDOFF_TEMPLATE.md) 提交本目錄 HANDOFF.md 與 PR；未做加分項標明即可。

建議檔案 Practice.tsx、api.ts、fixture-api.ts、player/timeline 與樣式；名稱可調整，不混入模型邏輯或別組工作。

## 交付後的配合

由 B 合併與接真實 API、執行整體展示/端到端驗收。你提供前端接線說明，收到 B 回報時修自己的 UI/播放問題，補必要測試，不負責其他組模組或整套整合。

模組驗證依 TECH_RULES，實際檢查聲音/停止/重播；未能執行的如實記錄。不宣稱未測的 MIDI 硬體/端到端延遲已驗收。

## 可直接貼給 AI

```text
我負責 A/UI，在自己的 codex/practice-ui 分支，B 是專案負責人。
我的交付是自己的完整必做模組、測試與 HANDOFF；B 負責跨組整合與端到端驗收，不要替其他組實作或等待全系統完成才交件。
先讀 docs/team/SCOPE.md、README.md、TECH_RULES.md（這三份都在 docs/team/），再讀 docs/development/a-ui/README.md 與連結的契約/現有程式。
只實作 A 的「期中必做」：表單、真實 HTTP adapter、四小節譜顯示、音效播放/停止/重播與必要錯誤處理。先用清楚標示的 fixture 平行開發，再對接真實 API；不可假成功。
不要一開始就做跟練/評分/完整 Agent/MCP，不刪除已有相關程式、介面或未來規劃。Contract 格式不得更改，必要變更先列原因/影響交 B。
保留既有 React/TypeScript 與功能，只修改 A 範圍。執行相關檢查並記錄實際瀏覽器結果，不能執行的如實列出。
依模板交付 docs/development/a-ui/HANDOFF.md，分別標示必做、加分與未來狀態，不把規劃或 fixture 說成已完成真實流程。
```
