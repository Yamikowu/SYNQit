# SYNQit

可編輯 Pad Layout、綁定 MIDI／鍵盤、播放 Sample 與輸出 MIDI 的 React + TypeScript 原型。現有程式與部分文件仍使用 MiDiD 名稱。

本次期中目標：選擇歌曲片段，由 AI 生成簡化鼓譜，再播放與跟練。目前已完成共用 Contract v1 與工作區規格；AI API、Planner、Verifier、Practice 與 MCP 尚未實作。

## 新組員從這裡開始

1. 先讀 [團隊分工與一週範圍](docs/team/README.md)。
2. 再讀 [Contract v1](contracts/README.md)，確認 API、資料格式與範例。
3. 打開自己工作區的 README，依責任與驗收標準開發。

| 角色 | 工作入口 | 主要修改位置 |
| --- | --- | --- |
| A：UI／Practice | [工作說明](src/practice/README.md) | src/practice/、前端入口 |
| B：Server／歌曲資料／評分 | [工作說明](server/README.md) | server/api/、data/、scoring/ |
| C：Planner／LLM | [工作說明](server/planner/README.md) | server/planner/ |
| D：Verifier／評估 | [工作說明](server/verifier/README.md)、[評估紀錄](evaluation/README.md) | server/verifier/、evaluation/ |

## 啟動與檢查

使用 Node.js 24.22.1（見 .nvmrc）；在專案根目錄執行：

```sh
nvm install
nvm use
npm ci
npm run dev
```

目前只啟動前端，網址以終端顯示為準。沒有可啟動的 AI 後端。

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
