# docs 文件總覽

> 目前已整合／驗收與待確認項目統一先讀 [STATUS](development/STATUS.md)；各角色任務書是責任規格，archive與作者原交接是歷史快照。


> 目前整合狀態、啟動與驗收缺口請先看 [B 交接](development/b-server/HANDOFF.md)。

> 必讀：[共同技術規則](team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


[專案首頁](../README.md)

## 先讀什麼

開發方式：**A/C/D 各自交付模組與測試；B 負責整合、端到端驗收與展示**。四份角色任務書內含可直接貼給 AI 的指令、工作清單與交付標準。

所有人：[共同分級與老師要求](team/SCOPE.md) → [團隊範圍與 Git 分工](team/README.md) → [Contract v2](../contracts/README.md) → [自己的開發文件](development/README.md)。

## 資料夾分類

```text
docs/
├── README.md                文件入口
├── team/                    共同開發規則、分工與模組交付與整合責任
├── development/             開發參考與各角色入口
│   ├── architecture.md      現有程式架構
│   ├── usage.md             啟動與現有功能操作
│   ├── a-ui/                  A：UI 與播放（跟練加分）
│   ├── b-server/              B：API、設定/工具、串接
│   ├── c-planner/             C：LLM、Prompt、生成
│   └── d-verifier/            D：測試、失敗診斷與 Log
├── school/                  學校原始要求與報告文件
│   ├── mcp/                 System 2 MCP／多代理藍圖
│   └── verification/        真實失敗案例的報告分析
├── product/                 產品概念與長期路線圖
└── archive/
    └── phases/              舊 Phase brief 與測試紀錄
```

| 我想找… | 要看哪裡 |
| --- | --- |
| 期中必做／加分／未來、老師簡報對照 | [SCOPE](team/SCOPE.md) |
| 本週要做什麼、誰改哪裡 | [team](team/README.md) |
| A / UI 的必讀文件與工作區 | [development/a-ui](development/a-ui/README.md) |
| B / Server 的必讀文件與工作區 | [development/b-server](development/b-server/README.md) |
| C / Planner 的必讀文件與工作區 | [development/c-planner](development/c-planner/README.md) |
| D / Verifier 的必讀文件與工作區 | [development/d-verifier](development/d-verifier/README.md) |
| 老師要求、報告與未來 MCP | [school](school/README.md) |
| 長期產品方向 | [product](product/README.md) |
| 舊功能開發與驗證紀錄 | [archive](archive/README.md) |

## 不放在 docs 的共用資料

- [contracts](../contracts/README.md)：唯一共用 Schema、型別、API、規則與人工範例；docs 只引用，不複製。
- [evaluation](../evaluation/README.md)：測試資料、真實模型原始執行紀錄與評估腳本；報告摘要放 school/verification。
- src/、server/：實際程式與各工作區任務 README；development 的角色入口連回這些位置。

新增文件放對應類別並從該資料夾 README 連入。規劃與歷史紀錄不能當成已完成實作；人工範例不能當成真實 AI 失敗證據。
