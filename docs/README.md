# docs 文件總覽

[專案首頁](../README.md)

## 先讀什麼

所有人：[團隊範圍與 Git 分工](team/README.md) → [Contract v1](../contracts/README.md) → [自己的開發文件](development/README.md)。

## 資料夾分類

```text
docs/
├── README.md                文件入口
├── team/                    共同開發規則、分工與一週里程碑
├── development/             開發參考與各角色入口
│   ├── architecture.md      現有程式架構
│   ├── usage.md             啟動與現有功能操作
│   ├── a-ui/                  A：前端與跟練
│   ├── b-server/              B：API、歌曲資料、評分
│   ├── c-planner/             C：LLM、Prompt、生成
│   └── d-verifier/            D：驗證與評估
├── school/                  學校原始要求與報告文件
│   ├── mcp/                 System 2 MCP／多代理藍圖
│   └── verification/        真實失敗案例的報告分析
├── product/                 產品概念與長期路線圖
└── archive/
    └── phases/              舊 Phase brief 與測試紀錄
```

| 我想找… | 要看哪裡 |
| --- | --- |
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
