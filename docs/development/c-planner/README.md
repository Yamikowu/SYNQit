# C 任務書：LLM、Prompt、生成與解析

[共同分級（先讀）](../../team/SCOPE.md) · [團隊分工](../../team/README.md) · [技術/環境](../../team/TECH_RULES.md) · [工作區](../../../server/planner/README.md)

server/planner 名稱與未來 Planner Agent 設計保留。**本輪主責是一般 LLM 生成模組，不是先做完整 Agent。**

## 讀取與修改範圍

讀 [Python 型別](../../../contracts/models.py)、[API/錯誤](../../../contracts/API.md)、[規則](../../../contracts/RULES.md)、[請求](../../../contracts/examples/practice-request.json)、[候選](../../../contracts/examples/planner-candidate.json)。只改 server/planner/ 與本角色文件；共用依賴/配置需求交 B，不另外開 HTTP。

## 期中必做：實作並展示

- 實作既有 async generate_practice(request) -> PlannerResult，一家真實 LLM 可用；不讀歌曲來源，不改 Contract。
- Prompt 傳入使用者條件與契約限制，輸出候選譜/說明；保留可追蹤 Prompt 版本。曲風建議不等於已證明曲風正確。
- 解析模型輸出，區分不可解析/模型拒絕/timeout/供應商失敗，依既有 API 約定交 B 處理。可解析但不合法候選交檢查工具，不自行補音符掩蓋失敗。
- generation 中繼資料由程式填，不讓模型編造；金鑰只在後端環境。
- 提供 B/D 能直接呼叫的入口與必要離線測試，至少一次真實模型生成紀錄。入口可為測試/簡短操作腳本，不必先完成通用 CLI。
- 保存檢查前原始模型回應、解析候選或錯誤，和 D 建立真實失敗案例。改善 Prompt 後另存版本，不覆蓋原始失敗。

## 期中加分：必做完成後才實作

- 方便使用的獨立 CLI（沿用既有 demo.py 規劃）、自動批次實驗、不同 Prompt 的比較與更完整解析測試。
- 在必做流程穩定後改善生成品質與說明；保留版本以評估，不把模型自查當外部驗證。

## 未來／期末：期中提出設計

Planner Agent 的自主規劃、MCP 工具選擇、多步生成、接收 Verifier Agent 回饋與自動修正。期中提交你在協作藍圖中的輸入/輸出/錯誤與終止需求，不實作整個 Agent 迴圈。既有規劃/介面不刪。

## 模組完成與交付給 B

- 直接以共用 request 呼叫自己的 async 函式，不等 HTTP/UI；交可用生成/解析/錯誤介面、必要測試與原始輸出證據。
- B/D 能依你的操作說明呼叫模組；不必先完成整套 API 接線或 CLI 才能交件。
- 和 B 確認模型憑證/設定，和 D 提供真實候選；缺金鑰明列外部阻塞，完成離線工作但不假稱真實呼叫已通過。
- 依 [交接模板](../../team/HANDOFF_TEMPLATE.md) 寫本目錄 HANDOFF.md 與 PR，記錄依賴、必要變數名稱、命令、結果與限制。

## 交付後的配合

B 負責全系統整合。你提供 LLM/解析的接線說明，收到回報就修自己的模組，必要時與 D 補真實模型測試/失敗證據。你不負責替其他組寫 HTTP/UI 或完成完整 Agent。

成功解析、非 JSON、模型/網路失敗與候選交接需有合理模組測試，離線替身與真實證據分開。命令依 TECH_RULES，未建立 CLI 不列為現成命令。

## 可直接貼給 AI

```text
我負責 C/LLM 生成（未來 Planner Agent），在 codex/planner 分支，B 是負責人。
我的交付是自己的完整必做模組、測試與 HANDOFF；B 負責跨組整合與端到端驗收，不要替其他組實作或等待全系統完成才交件。
先讀 docs/team/SCOPE.md、docs/team/README.md、docs/team/TECH_RULES.md、docs/development/c-planner/README.md，與連結契約及現有 service.py。
只完成期中必做：真實 LLM 串接、Prompt、async generate_practice、解析/錯誤、中繼資料、必要測試與可供 B/D 呼叫的入口。
不要先做自主規劃、工具選擇、完整 Planner Agent 或自動修正；CLI/批次是加分，不阻擋主線。保留所有已存在程式與未來介面。
不改 Contract 格式；若必要先列原因/影響。無金鑰先完成離線工作並回報缺項，不能捏造生成成功或真實紀錄。
配合 D 保存原始回應與版本，不以自動修補覆蓋失敗。實際執行相關檢查，依模板寫 docs/development/c-planner/HANDOFF.md，分級標示完成與限制。
```
