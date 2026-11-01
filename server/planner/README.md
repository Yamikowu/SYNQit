# C 工作區：LLM 生成（未來 Planner Agent）

[目前實作／驗收](../../docs/development/STATUS.md) · [供應商設定](../../docs/development/b-server/OPENROUTER.md) · [C任務書](../../docs/development/c-planner/README.md) · [原C交接](../../docs/development/c-planner/HANDOFF.md) · [Contract](../../contracts/README.md)

OpenRouter為正式provider，範例設定選已授權付費Gemini Flash Lite；免費Xing僅是未指定model時的程式預設。價格／期限／錯誤規則依供應商設定文件，Gemini直連與OpenAI保留。

## 目前狀態

`service.py` 已實作 `async generate_practice(request)`，這是一般 LLM 生成模組，**不是 Planner Agent**。

- OpenRouter／Gemini直連均有歷史真實紀錄；OpenAI路徑仍只有離線測試。不能把各模型或不同Prompt版本的結果混算。
- 現行對話Prompt為server/api/chat.py的chat-practice-v1.1，呼叫本模組共用transport及結構化輸出；舊interpretation-v1.0僅相容保留。
- 固定條件生成Prompt版本：`planner-v2.1-strict`（對齊 `contracts/RULES.md`）與 `planner-v2.0-baseline`（對照版，刻意不寫細節規則）。
- 錯誤分三類：`LLM_UNAVAILABLE`、`LLM_TIMEOUT`、`LLM_OUTPUT_INVALID`，由 `errors.py` 匯出 `PlannerError`。
- 可解析但不合法的候選原樣回傳，交 D 檢查，C 不修補。
- `generation`（provider／model／promptVersion）由程式填寫，不採用模型自報。
- 設定 `SYNQIT_RAW_RECORD_DIR` 時，每次呼叫存檢查前的原始紀錄。

## 環境變數

| 名稱 | 說明 |
| --- | --- |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | 金鑰，只放後端環境，不入版控 |
| `SYNQIT_LLM_PROVIDER` | `gemini`（預設）或 `openai` |
| `SYNQIT_LLM_MODEL` | 覆蓋預設模型 |
| `SYNQIT_PROMPT_VERSION` | 預設 `planner-v2.1-strict` |
| `SYNQIT_LLM_TIMEOUT` | 逾時秒數，預設 30 |
| `SYNQIT_RAW_RECORD_DIR` | 例如 `evaluation/records` |

## 命令

從專案根目錄，並先啟用 Python 3.12 環境：

```sh
# 離線測試（不需金鑰；測試用替身，不是真實模型證據）
python -m unittest discover -s server/planner -t . -v

# 真實呼叫一次並保存原始紀錄（會消耗 API 額度）
SYNQIT_RAW_RECORD_DIR=evaluation/records python -c '
import asyncio, json
from pathlib import Path
from server.planner import generate_practice
req = json.loads(Path("contracts/examples/practice-request.json").read_text())
print(json.dumps(asyncio.run(generate_practice(req)), ensure_ascii=False, indent=2))
'
```

注意：Gemini 免費層每個模型每天只有 20 次請求，與 B、D 共用金鑰時要先確認額度。

## 期中加分、未來

- 加分：獨立 CLI、批次與 Prompt 比較。尚未建立，不列為現成命令。
- 未來：Planner Agent 自主規劃、MCP 工具選擇、與 Verifier Agent 自動修正。期中只交設計（見 HANDOFF），不實作。


## 自然語言解讀（2026-10-31）

新增 `interpretation.interpret_practice(request)`，使用相同供應商 transport、獨立 `interpretation-v1.0` Prompt，僅抽取明確條件／問題；B 驗 Schema、補預設及處理確認。它不是生成函式或 Planner Agent，沒有聊天／修正循環；原 `generate_practice` 簽名／strict 行為保留。新原始紀錄與真實驗收見 [自然語言交接](../../docs/development/b-server/NATURAL_LANGUAGE.md)。
