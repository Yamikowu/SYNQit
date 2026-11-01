# C 交接：LLM 生成模組（Planner）

> 歷史作者交接：下文保留PR #3原作者結果。#3已Merged，D已正式重驗，OpenRouter及多輪已整合；當前實測與缺口見 [STATUS](../STATUS.md)。


> B 整合補記（2026-10-31）：#3 `c5c6efe` 已合併整合分支，無候選訊息洩漏已修；D 正式重驗與兩案例見 [Verification Log](../../school/verification/VERIFICATION_LOG.md)。下方未建立PR／未交付字樣為歷史；後續E2E與當前缺口見STATUS。

[分級](../../team/SCOPE.md) · [分工與交付](../../team/README.md) · [C 任務書](README.md) · [工作區](../../../server/planner/README.md)

本文只記錄實際執行過的結果。未執行的項目標「未執行」，不預填通過。

## 角色與版本

- 角色／分支／PR：C ／ `codex/planner` ／ PR 尚未建立
- 基於 main commit：`814906db2f0a40aee8644943e75f04f3cacd91b3`
- 交付 commit：`7119fd8fecf53f3b8c29d0f7094a96dcf23fc86b`
- 個人模組狀態：**可獨立驗證**（尚未交付 B；等 D 以正式工具驗證兩個失敗案例後再改為「已交付 B」）
- 整體接線狀態（由 B 記錄）：未整合

## 分級交付

| 級別 | 工作 | 實際狀態與證據 | 未完成影響 |
| --- | --- | --- | --- |
| 期中必做 | async `generate_practice(request)`、真實 LLM、Prompt 版本、解析與錯誤分類、程式填寫 generation、原始紀錄、模組測試 | 已實作。Gemini 已真實呼叫；OpenAI 路徑只有離線測試，**未用真實金鑰測試**。證據見下方「重現與證據」 | 無 |
| 期中必做 | 與 D 建立至少兩個真實模型失敗案例 | 已取得候選案例，**D 尚未以正式工具判定與寫 Verification Log** | 需 D 完成 |
| 期中加分 | CLI、批次、Prompt 比較 | 無獨立 CLI。以一次性腳本跑過一輪 baseline／strict 對照（12 次呼叫）。批次腳本未納入專案 | 不阻擋必做 |
| 未來／期末 | Planner Agent、MCP、自動修正 | 只提供下方需求設計，未實作 | 不要求本輪實作 |

- 修改檔案：`server/planner/service.py`、`server/planner/__init__.py`、`server/planner/errors.py`、`server/planner/test_planner.py`、`server/planner/README.md`、本文件
- 保留的既有介面：`generate_practice(request: PracticeRequest) -> PlannerResult` 簽名不變，符合 `GeneratePractice` Protocol
- Contract 變更：無。只使用標準庫（`urllib`、`asyncio.to_thread`），未新增依賴

## 重現與證據

環境：Python 3.12，依賴沿用 `server/requirements-dev.txt`。

環境變數名稱（不填值）：

| 名稱 | 用途 |
| --- | --- |
| `GEMINI_API_KEY` | Gemini 金鑰（只放後端環境） |
| `OPENAI_API_KEY` | OpenAI 金鑰（僅 `SYNQIT_LLM_PROVIDER=openai` 時） |
| `SYNQIT_LLM_PROVIDER` | `gemini`（預設）或 `openai` |
| `SYNQIT_LLM_MODEL` | 覆蓋模型。Gemini 預設 `gemini-3.6-flash` |
| `SYNQIT_PROMPT_VERSION` | 預設 `planner-v2.1-strict`；對照版 `planner-v2.0-baseline` |
| `SYNQIT_LLM_TIMEOUT` | 逾時秒數，預設 30 |
| `SYNQIT_RAW_RECORD_DIR` | 設為 `evaluation/records` 時，每次呼叫存檢查前原始紀錄 |

呼叫方式：

```python
from server.planner import generate_practice, PlannerError
result = await generate_practice(request)   # result["candidate"], result["generation"]
```

**真實模型原始紀錄**（`evaluation/records/`，皆為 `gemini-3.6-flash`，2026-10-28／29 取得）：

| Prompt 版本 | 筆數 | 官方 Schema 檢查 | 快速規則腳本 |
| --- | --- | --- | --- |
| `planner-v2.0-baseline` | 6 | 6 筆全部不通過（velocity 不是整數） | 6 筆不通過 |
| `planner-v2.1-strict` | 7 | 7 筆通過 | 7 筆通過 |

- Schema 檢查用 `contracts.validation.validate_contract("PlannerCandidate", ...)`，只檢查形狀，不代表音樂規則已通過。
- 快速規則腳本是 C 自己寫的篩選工具，**不是 Verifier**，也未納入專案。正式判定以 D 的 `validate_practice` 為準，尚未執行。
- 樣本很小（每種條件各 1 次），只代表這一批，不可推論成比例。
- 另有 1 筆 `LLM_UNAVAILABLE` 紀錄（strict／standard／kick_coordination）：原因是 Gemini 免費層每日額度用完（HTTP 429，該模型每日 20 次）。這是供應商額度問題，**不是模型失敗**，不可當失敗案例。同條件已補跑成功並另存。

**baseline 觀察到的失敗（供 D 判定，非最終結論）**

1. velocity 使用 0.6–0.95 小數，契約要求 1–127 整數（6/6）。
2. beat 從 1.0 起算、最大到 16.5，超出 [0,16)。從事件分布推測模型用 1 起算的拍號（kick 在 1、3、5⋯，snare 在 2、4、6⋯），baseline Prompt 未說明起算基準。這是推測，D 需確認。
3. 同拍排序錯誤：hihat 排在 kick 之前（4 筆含此問題）。
4. `steady_backbeat`、`kick_coordination` 共 4 筆缺必要 focus 拍點。`offbeat_hihat` 2 筆 focus 實際達成。

建議 D 使用的兩個案例（紀錄檔名）：

- `raw_20261029T071354Z_batch-baseline-beginner-offbeat_hihat_planner-v2.0-baseline.json`（契約欄位違反：velocity 型態、beat 越界）
- `raw_20261029T071414Z_batch-baseline-beginner-kick_coordination_planner-v2.0-baseline.json`（拍號基準錯誤導致 focus 全缺，加同拍排序錯誤）

兩筆原件未修改。改善後的版本為 `planner-v2.1-strict`，另存為獨立紀錄，未覆蓋 baseline。

## 測試

| 命令 | 實際結果 | 證明範圍／限制 |
| --- | --- | --- |
| `python -m unittest discover -s server/planner -t . -v` | 8 tests OK | 離線替身：Prompt 組裝、成功解析、Markdown 外框、不修補違規候選、非 JSON、逾時、缺金鑰、原始紀錄寫檔。**不是真實模型證據** |
| `python -m unittest discover -s server/tests -t . -v` | 6 tests OK（此命令不含 C 的測試） | 契約與範例 |
| `python scripts/generate-contract-types.py --check` | in sync | 未改動共用型別 |
| `python -m mypy` | Success: no issues found in 16 source files | 靜態型別 |
| 真實呼叫 `generate_practice` | 成功，metadata 為 gemini／gemini-3.6-flash／planner-v2.1-strict | 單次真實呼叫，Gemini 免費層 |
| 重試／429 行為 | 未寫自動測試 | 重試邏輯只用真實過載（503）與額度（429）情況觀察過，**沒有對應單元測試** |

未執行：OpenAI 真實呼叫；真實模型接 UI 的端到端；D 的正式驗證；曲風品質人工評估；回應時間 KPI。

## 提供 B 的接線資料

- 介面：`from server.planner import generate_practice, PlannerError`。`PlannerError.code` 為 `LLM_UNAVAILABLE`｜`LLM_TIMEOUT`｜`LLM_OUTPUT_INVALID`，可直接對應 API.md 的 503／504／422。`PlannerError.message` 已去敏（不含供應商原文）；供應商原文只存在 `raw_response` 與評估紀錄，**不可回給 UI**。
- 可解析但不合法的候選會原樣回傳，交 D 的 `validate_practice`，C 不修補。
- 重試：HTTP 500／502／503／504 自動以 1、2、4 秒間隔重試（最多 4 次）。429（額度）不重試。逾時不重試。
- 需 B 配合：
  1. 後端環境設定金鑰與 `SYNQIT_RAW_RECORD_DIR`。
  2. **Gemini 免費層每個模型每天只有 20 次**，D 驗證、B 展示與 C 測試共用同一把金鑰時很容易用完。需 B 決定使用付費金鑰或其他方案，展示前務必確認額度。
- 已知限制：strict Prompt 只保證「這一批」通過快速檢查，曲風品質未評估；整個專案內僅 Gemini 做過真實呼叫。

## 未來設計（Planner Agent／MCP）：C 的需求，僅為設計，未實作

- 輸入：`PracticeRequest`，以及 Verifier 回傳的 `ValidationIssue[]`（含 code、path）。
- 輸出：新的候選與 generation 中繼資料；失敗時沿用上述三種 `PlannerError`。
- 可由 Verifier 回饋修正的已觀察錯誤：velocity 型態、beat 起算基準與範圍、同拍排序、focus 拍點缺漏。
- 終止條件（提案，需與 B、D 確認）：設最大重試次數與總時限，仍不通過就回 `VALIDATION_FAILED` 並保留每次原始紀錄，不略過驗證。
- 本輪沒有實作自主規劃、工具選擇或自動修正迴圈。
