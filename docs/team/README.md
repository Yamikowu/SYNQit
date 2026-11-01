# 團隊分工、模組交付與整合責任

[目前實作／驗收](../development/STATUS.md) · [範圍與老師要求](SCOPE.md) · [技術規則](TECH_RULES.md) · [整合清單](INTEGRATION.md) · [Contract](../../contracts/README.md)

2026-11-01：A／C／D均已交付，B服務／接線、多輪對話與D開關已實作，成果已進main。任務書保留責任與原交付標準，不代表仍在等待開工；各作者原HANDOFF為當時快照。

## 開始方式

先讀 SCOPE → TECH_RULES → 自己的任務書與相關 Contract。分級只以 SCOPE 為準，資料/數值只以 contracts 為準，技術環境只以 TECH_RULES 為準。文件不再指定幾天完成或共同整合時段。

**A、C、D 各自完成模組、測試與交接；B（專案負責人／你）負責跨模組整合、端到端測試與整體展示。** 組員不必等其他模組上線，也不必自己把整個系統接完才能交件。B 回報某模組缺陷時，由該作者針對自己的部分修正；這不等於承擔全系統整合。

## 分工與入口

| 人員 | 個人交付 | 任務書 | 工作區 / 分支 |
| --- | --- | --- | --- |
| A | UI、播放、API adapter、模組/操作測試與接線說明 | [A](../development/a-ui/README.md) | src/practice/、必要前端入口；原PR #1：syu |
| B（你） | Server/API、設定/工具、流程串接、跨組整合與驗收 | [B](../development/b-server/README.md) | server/api/、data/、scoring/、入口與整合配置；原整合：codex/midterm-integration |
| C | LLM/Prompt/生成解析、可呼叫函式、測試與原始輸出 | [C](../development/c-planner/README.md) | server/planner/；codex/planner |
| D | 確定性工具/測試、真實失敗診斷、Verification Log | [D](../development/d-verifier/README.md) | server/verifier/、evaluation/、報告分析；原PR #2：Gua |

期中必做／加分／未來依SCOPE。生成與確定性驗證已實作；評分仍是骨架。Planner／Verifier Agent與MCP僅設計，不能把既有函式介面當作完整代理。

## 共用準備（B 負責協調）

- 推送共同文件/契約/骨架與起始 commit，組員從同版本開自己的分支。
- 依 TECH_RULES 建環境；B/C 確認 LLM 供應商、模型、金鑰取得方式、費用/timeout。缺金鑰完成可做的離線部分並明確回報，不捏造真實紀錄。
- 共用 contracts/examples 的資料開發；資料格式/版本不各自改。跨組需求寫入交接，Contract 必要變更先列原因/影響。
- B 告知 API 接線設定，A 寫相同契約的 HTTP adapter。後端尚未可用時，A 的人工 fixture 模式可獨立測試且必須標示。
- D 不等 UI：先測人工資料的工具結果，再取得 C 的真實輸出做失敗診斷。人工 fixture 不可代替真實案例。

## 個人完成與交接標準

1. 自己的期中必做有實際實作，可透過共用 fixture、函式呼叫或模組測試獨立驗證。
2. 提供 B 能使用的 API adapter／Python 函式、實際執行方式、輸入/輸出、依賴與錯誤介面。
3. 實跑相關測試並記錄結果；無法驗的項目標未執行，外部依賴缺項明列。不要求 A/C/D 在個人分支完成全系統端到端驗收。
4. 提交可檢查的小 PR，依 [交接模板](HANDOFF_TEMPLATE.md) 填角色 HANDOFF.md，區分必做/加分/未來與真實/人工資料。
5. 交付後由 B 決定合併與接線；若發現個人模組問題，原作者修該模組並補回歸測試，不另開整套服務代替 B。

加分功能未完成不阻擋必做模組交接；未來程式/介面保留，不以全專案沒有 NotImplementedError 當門檻。若必做仍是 stub，則必須清楚標為未完成。

## Git 與修改權責

各自clone／branch，從最新main建立功能分支，組員只改自己的範圍，不任意force push。推送前同時確認「目前分支」和「追蹤分支」，兩者可以不同：

```sh
git fetch origin
git switch --no-track -c codex/your-feature origin/main
git branch -vv
# 明確推到同名遠端，不推HEAD:main
git push -u origin codex/your-feature
```

沒有明確授權時透過PR更新main；本次文件同步已取得使用者直接更新main的授權。2026-11-01曾查到本機整合分支追蹤origin/main，也確認最新整合內容已在遠端main；不能只憑追蹤設定斷言當時使用的推送指令；不要為了補PR而強制退回main。推送目標和GitHub實際狀態須另行確認。

A 開發時管理必要前端入口與 npm/Vite/前端配置；B 管 Python 共用依賴、contracts、服務入口與共享整合測試。C/D 測試放自己模組。**B 接手整合後可合併各分支，修改跨模組接線、前端入口/proxy 與整合配置；涉及模組邏輯缺陷優先交原作者修，不以原本檔案分工阻擋 B 整合。** 技術與 Contract 仍須遵守原規則，不任意重建或刪除功能。

## B 的整體整合與報告

B 按 [INTEGRATION](INTEGRATION.md) 收件、接上真實模型/檢查/API/UI、做端到端測試與展示；A/C/D 提供模組說明、原始證據與必要修正。這份清單是工作檢核，不是日期安排。

英文報告仍依老師要求分段，不是開發時間線：A 說問題/KPI（B 協助）、C 說生成流程、D 說真實失敗、B 說 MCP/多代理藍圖；簡報時間與要求見 SCOPE。B 統籌操作/錄影/彩排，組員提供自己的素材與問答。
