# C 工作區：LLM 生成（未來 Planner Agent）

[完整 C 任務書與 AI 指令](../../docs/development/c-planner/README.md) · [共同分級](../../docs/team/SCOPE.md) · [技術/命令](../../docs/team/TECH_RULES.md) · [Contract](../../contracts/README.md)

## 目前狀態

service.py 提供既有 async generate_practice(request) 介面，仍是 NotImplementedError；Planner 名稱/介面與未來規劃保留，不代表已有 Agent。

## 期中必做

一家真實 LLM、Prompt、生成與解析、契約錯誤/中繼資料、必要測試及可直接呼叫入口；配合 D 保存真實原始回應與診斷證據。具體規則只引用 contracts，依賴交 B 統一管理。

## 期中加分

便利 CLI、批次/Prompt 比較、更多解析/品質實驗。已有功能保留，未建立 CLI 不當作必做缺陷。

## 未來／期末

Planner Agent 自主規劃/選工具、多步任務、與 Verifier Agent 自動修正及 MCP 協作；期中只交相關設計，不先建框架。

## 交付

交付可呼叫函式、測試、原始證據與說明給 B；B 整合，C 修回報的個人模組問題並和 D 配合真實案例。詳細文件、驗收與 AI 指令見任務書。完成後補這裡真實入口/命令，不把人工 fixture 當模型結果。
