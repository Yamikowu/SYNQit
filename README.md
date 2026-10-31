# SYNQit

> OpenRouter 已接入，預設免費模型 `google/gemma-4-31b-it:free`；先在本機 `.env` 填 OPENROUTER_API_KEY 並重啟後端，實際驗收狀態見 [交接](docs/development/b-server/OPENROUTER.md)。

> 已新增自然語言主入口：先理解、確認／修正條件，再走既有生成／D／播放；[實作與真實驗收](docs/development/b-server/NATURAL_LANGUAGE.md)。本輪已完成正常與缺項真實主線，實際聽感及另一位組員重現待確認。

> 必讀：[共同技術規則](docs/team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


可編輯 Pad Layout、綁定 MIDI／鍵盤、播放 Sample 與輸出 MIDI 的 React + TypeScript 原型。現有程式與部分文件仍使用 MiDiD 名稱。

你負責 B／Server；A、C、D 依角色任務書各自開分支。A/C/D 完成自己的模組與測試後交付；B 負責跨模組整合、端到端測試與整體展示。

本次期中目標：指定 Rock／Funk／Hip-hop、程度、BPM、練習重點與可用鼓聲，由 AI 直接生成四小節練習鼓譜，由 UI 顯示並播放。跟練、評分等加分與未來 Agent/MCP 實作依共同範圍分級；既有程式/介面保留。目前整合分支已合併 A／C／D 並完成 B 選項／生成 API、設定與證據串接；本輪已完成自然語言解讀／確認、真實生成／D 檢查及 UI 操作驗收，實際聽感待確認。跟練／評分與完整 MCP／Agent 未新增，詳見 [B 整合交接](docs/development/b-server/HANDOFF.md)。

## 新組員從這裡開始

1. 先讀 [期中必做／加分／未來的唯一範圍規則](docs/team/SCOPE.md)，再讀 [團隊分工與模組交付](docs/team/README.md)。
2. 再讀 [Contract v2](contracts/README.md)，確認 API、資料格式與範例。
3. 打開自己工作區的 README，依責任與驗收標準開發。

| 角色 | 工作入口 | 主要修改位置 |
| --- | --- | --- |
| A：UI／Practice | [工作說明](src/practice/README.md) | src/practice/、前端入口 |
| B：Server／API／設定與工具 | [工作說明](server/README.md) | server/api/、data/、scoring/ |
| C：LLM 生成（未來 Planner Agent） | [工作說明](server/planner/README.md) | server/planner/ |
| D：測試／診斷／Log（未來 Verifier Agent） | [工作說明](server/verifier/README.md)、[評估紀錄](evaluation/README.md) | server/verifier/、evaluation/ |

## 啟動與檢查

使用 Node.js 24.22.1（見 .nvmrc）；在專案根目錄執行：

```sh
nvm install
nvm use
npm ci
npm run dev
```

上述命令啟動前端；Python 後端在另一終端執行 `python -m server`。先依 [B 整合交接](docs/development/b-server/HANDOFF.md) 安裝 Python 依賴、建立本機 `.env` 與填後端金鑰。

```sh
npm run contracts:check
npm test
npm run build
```

## 其他文件

- [完整文件導覽](docs/README.md)：依角色、現況、規劃與報告找資料。
- [現有功能操作](docs/development/usage.md)：啟動細節、Layout／綁定／Sample／MIDI Out。
- [現有程式架構](docs/development/architecture.md)：修改既有模組前閱讀。
- [產品長期規劃](docs/product/README.md)：背景參考，不是本週工作清單。
- [學校報告入口](docs/school/README.md)：原始需求與 MCP 改造藍圖。

Python 環境與後端檢查方式見 [Server README](server/README.md)。前端 Node/npm 與後端 Python 各自管理依賴，透過 HTTP/JSON 串接。
