# C：Python Planner / LLM

[完整任務、兩天清單與 AI 指令](../../docs/development/c-planner/README.md) · [Python 型別](../../contracts/models.py) · [規則](../../contracts/RULES.md)

本輪：依 style、difficulty、targetBpm、focus、allowedInstruments 直接生成四小節鼓譜，不讀來源、不先生成複雜版。實作 service.py 的 async generate_practice(request)，回傳 PlannerResult。Prompt、模型串接、解析、errors.py、CLI 與模組測試由 C 負責。

candidate 是未知 object，交 D 執行確定性規則。generation 中繼資料由服務填，不信模型自報。不實作 HTTP、評分或完整 MCP；依賴需求交 B。真實生成與原始候選紀錄不可用 fixture 冒充。

目前 service.py 仍是明確 NotImplementedError 的介面骨架；完成後更新本頁真實命令與狀態。詳細驗收以任務書為準。
