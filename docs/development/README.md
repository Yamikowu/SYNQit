# 開發文件：依分工閱讀

> 現況先讀 [STATUS](STATUS.md)，操作看 [usage](usage.md)；各組任務書仍保留分工，不代表功能尚未開工。


> 必讀：[共同技術規則](../team/TECH_RULES.md)。A 使用 TypeScript；B/C/D 使用 Python 3.12。各組遵守共同契約，不自行切換語言或另建執行環境。


[共同範圍分級](../team/SCOPE.md) · [文件總覽](../README.md) · [共用 Contract](../../contracts/README.md) · [團隊與 Git 規則](../team/README.md)

本資料夾收錄開發參考與四人閱讀入口。實際程式留在 src/、server/，不放在 docs 裡。資料格式與規則仍以 contracts 為準。

| 分工 | 文件資料夾 | 程式工作區 |
| --- | --- | --- |
| A / UI 與播放 | [a-ui](a-ui/README.md) | src/practice/ |
| B / Server、工具與串接 | [b-server](b-server/README.md) | server/api/、data/、scoring/ |
| C / LLM（未來 Planner Agent） | [c-planner](c-planner/README.md) | server/planner/ |
| D / 測試與 Log（未來 Verifier Agent） | [d-verifier](d-verifier/README.md) | server/verifier/、evaluation/ |

共用背景：[現有程式架構](architecture.md)、[現有操作與啟動](usage.md)。新增模組的設計與接線筆記放對應角色資料夾，不複製共用契約或執行紀錄。

## 如何交給 AI

打開自己的 a-ui／b-server／c-planner／d-verifier README，將「直接貼給 AI」段落貼入自己的分支工作階段。詳細任務以角色任務書為準；模組 README 只提供程式入口與狀態。完成自己的模組後依 [交接模板](../team/HANDOFF_TEMPLATE.md) 交給 B，由 B 依 [整合清單](../team/INTEGRATION.md) 驗收。

每份任務書均有三層交付。AI 先完成期中必做；加分須主線穩定後再做；未來實作不列本輪前置條件，現有程式/介面/規劃全部保留。
