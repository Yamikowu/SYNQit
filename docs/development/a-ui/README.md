# A 任務書：UI 與播放

[共同分級（先讀）](../../team/SCOPE.md) · [五天分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../src/practice/README.md)

## 開工讀取與修改範圍

讀 [前端型別](../../../contracts/index.ts)、[API](../../../contracts/API.md)、[規則](../../../contracts/RULES.md)、[範例](../../../contracts/examples/README.md)、[現有架構](../architecture.md)。再檢查 App.tsx、Phase2.tsx、現有 player/samples，確認實際可沿用能力。

主要修改 src/practice/ 與必要前端入口；A 統一管理前端共用設定，邊界見五天分工。不搬動/刪除既有 Layout、Bind、Play，不改後端或 Contract。

## 期中必做：實作並展示

- 使用既有 Contract 的選項表單，呼叫選項與生成 API；輸入正確、loading/錯誤/手動重試可用。
- 顯示四小節事件與生成說明，清楚讓觀眾看懂不同鼓聲/拍點；不要求重新設計複雜遊戲 UI。
- 使用者手勢啟用音訊後，依譜的 BPM/beat 播放正確內建音色，支援停止與重播；不用等使用者有 MIDI 硬體。
- 不播放失敗/無效回應；忽略過期生成結果、避免重疊播放，切頁/失焦做必要清理。
- 有 HTTP adapter；開發時可用 fixture adapter，但人工模式明顯標示，不能在真實 API 失敗時默默切換假成功。固定 fixture 的 request 不冒充任意條件的生成。
- 和 B/C 完成至少一次真實生成→顯示→播放操作，提供可照做的展示步驟與實際檢查紀錄。

## 期中加分：必做完成後才實作

- 鍵盤/MIDI 跟練、倒數/播放線、按鍵提示與時間紀錄。
- 接既有評分契約/API 顯示演奏結果；不在前端另寫與 Python 不同的演算法。
- 播放互動與視覺精緻化。已有的相關能力保留，不為這次分級刪除。

## 未來／期末：期中提出設計

個人化回饋/長期練習畫面、更多樂器或來源匯入、Agent 操作介面。前端如何送需求、預覽/套用未來 Agent 結果可參與藍圖；本輪不實作完整代理與 MCP。

## 前兩天交付

| 時間 | 可驗收成果 |
| --- | --- |
| Day 1 | 用共用 options-response/generation-success 做表單、鼓譜顯示與音效播放；寫 HTTP adapter，不等後端 |
| Day 2 | 補錯誤/停止/重播/過期回應，提供接 B 的方法，提交 PR 與 HANDOFF；不以跟練或評分未完成阻擋交付 |

建議模組：Practice.tsx、api.ts、fixture-api.ts、player/timeline、必要樣式；名稱可調整。先做必做，不因任務書提及輸入/評分介面就一併實作加分功能。

## 後三天整合與測試

Day 3 由你接 B 的真實 API 並修前端；Day 4 重播/切條件/逾時/錯誤檢查，核心穩定才加功能；Day 5 提供英文 Demo 操作與備援錄影。執行受影響前端/契約檢查（命令只在 TECH_RULES 維護），實際瀏覽器確認聲音/停止/重播；做不到的檢查寫未執行，不宣稱實機 MIDI 或端到端延遲已驗收。

交接依 [模板](../../team/HANDOFF_TEMPLATE.md)，寫入本目錄 HANDOFF.md；目前此文件是任務，不是已完成紀錄。

## 可直接貼給 AI

```text
我負責 A/UI，在自己的 codex/practice-ui 分支，B 是專案負責人。
先讀 docs/team/SCOPE.md、README.md、TECH_RULES.md（這三份都在 docs/team/），再讀 docs/development/a-ui/README.md 與連結的契約/現有程式。
只實作 A 的「期中必做」：表單、真實 HTTP adapter、四小節譜顯示、音效播放/停止/重播與必要錯誤處理。先用清楚標示的 fixture 平行開發，再對接真實 API；不可假成功。
不要一開始就做跟練/評分/完整 Agent/MCP，不刪除已有相關程式、介面或未來規劃。Contract 格式不得更改，必要變更先列原因/影響交 B。
保留既有 React/TypeScript 與功能，只修改 A 範圍。執行相關檢查並記錄實際瀏覽器結果，不能執行的如實列出。
依模板交付 docs/development/a-ui/HANDOFF.md，分別標示必做、加分與未來狀態，不把規劃或 fixture 說成已完成真實流程。
```
