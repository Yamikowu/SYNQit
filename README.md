# SYNQit

自然語言對話式四小節鼓譜練習：可接續修改、回看每段律動、本機保存與重整恢復。一次模型呼叫回覆與生成，D開啟且檢查通過才可播放；D關閉只預覽。固定條件入口與既有MIDI／Sample功能保留。

[目前實作與驗收狀態](docs/development/STATUS.md) · [啟動與操作](docs/development/usage.md) · [團隊分工](docs/team/README.md)

A使用React／TypeScript，B／C／D使用Python 3.12。本機範例選OpenRouter的低價付費Gemini 2.5 Flash Lite，需自備後端金鑰；不保證免費端點可用。自然語言與多輪對話為本組產品選擇，完整Agent／MCP、跟練／評分未新增。現有部分介面仍顯示MiDiD名稱。

截至2026-11-01，整合成果已在main，原三個PR已Merged；後續修改應另開分支經PR。[最新證據與待驗項目](docs/development/STATUS.md)區分真實模型、測試替身與歷史結果；聽感與學習成效不能由D通過推定。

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
