# OpenRouter 模型串接

> 付費選型更新：使用者已授權 US$0.05 驗收預算，本機 `.env` 與範例改用 `google/gemini-2.5-flash-lite`。完整三鼓聲中文需求解讀正確，生成 HTTP 200／D 通過；兩輪四次呼叫供應商回報總費用 US$0.0011442。第一次簡略需求擅推 Hi-Hat 為唯一鼓聲，保留為理解錯誤，不以 D 通過掩蓋。見 [真實驗收摘要](evidence/openrouter-paid-acceptance.json)。瀏覽器播放未重驗。

付費僅允許此明確模型；路由單價上限為輸入 US$0.10／輸出 US$0.40 每百萬 tokens，固定每請求費上限 0；輸入最多 20000 UTF-8 bytes、輸出最多 8192 tokens。付費呼叫不自動重試、不跨模型 fallback。免費模型仍可手動選用；未設定模型時程式預設仍為免費 Xing。價格上限不是帳號累計預算，日常呼叫會持續依用量計費，建議另設 OpenRouter key 額度。保留使用者原有隱私設定。


> 最新選型：`xingchen-agi/xing4.0-29b-a4b:free`，本機及程式預設已切換。真實中文理解成功一筆，但生成與後續重試遭 429；不能宣稱完整流程可用。其他免費端點遇到上游限流或帳號資料政策限制，未放寬隱私設定。安全摘要見 [重測結果](evidence/openrouter-model-recheck.json)。下方 Gemma／缺憑證為初次串接歷史。

2026-10-31，B 整合工作／Codex。程式已串接；**本機尚無 OPENROUTER_API_KEY，未完成真實 OpenRouter 生成驗收**。沒有以本機模擬或既有 Gemini 紀錄冒充 OpenRouter 成功。

## 模型選擇與官方依據

固定 `google/gemma-4-31b-it:free`。[官方模型頁](https://openrouter.ai/google/gemma-4-31b-it:free) 與 [端點清單](https://openrouter.ai/api/v1/models/google/gemma-4-31b-it:free/endpoints) 於本輪查詢列出免費 Google AI Studio 端點，prompt／completion 價格均為 0、context 262144、支援 response_format／temperature／max_tokens，且推理模式非強制、預設關閉。[選型快照](evidence/openrouter-model-selection.json) 留存查核時間及相關參數。

選擇依據是免費目錄、JSON 格式與無強制長推理，不是宣稱已實測中文理解率或鼓譜品質。此模型支援 JSON object，**不提供 JSON Schema 強制輸出保證**；B Schema、D 與 UI 邊界仍保留。免費端點可限流或下架；目錄可用不等於帳號當下能生成。

## 你接下來要做的事

本機未追蹤 `.env` 已選 OpenRouter／上述模型，舊 Gemini key 保留，沒有移到 Git。只需在本機填：

```dotenv
OPENROUTER_API_KEY=你的OpenRouter金鑰
SYNQIT_LLM_PROVIDER=openrouter
SYNQIT_LLM_MODEL=google/gemma-4-31b-it:free
SYNQIT_LLM_TIMEOUT=90
SYNQIT_GENERATION_TIMEOUT=130
```

金鑰不貼聊天、不放 VITE_、不提交 Git。重新啟動後端 `python -m server`，前端可沿用現有設定。程序環境優先於 `.env`；若仍顯示 Gemini，檢查終端是否另行 export 舊 provider／model，並重啟舊 Python 程序。不要同時啟動兩個 8000 後端。

前端仍可選文字需求或直接條件、D 開啟或實驗模式。**本輪只切供應商，沒有把理解／生成合成一次**。文字理解及確認後生成仍各一次，既有取消、期限、原始證據與 D 開關不變。

## 接入方式與免費限制

使用標準庫 urllib 呼叫固定 `https://openrouter.ai/api/v1/chat/completions`，Authorization 使用獨立 OPENROUTER_API_KEY，不借用 OPENAI_API_KEY／GEMINI_API_KEY，也不受 OPENAI_BASE_URL 影響。不需新增 SDK 或 runtime 依賴。

請求固定 model，不用隨機 free router、不設定付費 fallback；僅允許 model 以 `:free` 結尾。另送 `provider.max_price={prompt:0,completion:0,request:0}`、require_parameters=true、allow_fallbacks=false；無符合免費／JSON 參數條件的端點就回錯，不移除限制重試。非串流、temperature=0.2、JSON object、max_tokens=8192；不開 Response Healing 或候選自動修補。

[官方路由說明](https://openrouter.ai/docs/guides/routing/provider-selection) 定義價格上限與參數要求。[免費方案限制](https://openrouter.ai/pricing) 仍存在，不保證無額度問題。Gemma 免費端點透過 OpenRouter 呼叫，需要 OpenRouter key，不能用現有 Gemini key 代替。

OpenRouter 預設 socket timeout 90 秒；Gemini／OpenAI 未覆寫時仍預設 30 秒。環境設定可覆寫；B 總期限預設 130 秒仍涵蓋重試，並不是每次重試都能再拿完整 130 秒。網路背景工作無法硬中止的限制沿用原交接。

## 相容性、錯誤與證據

- 正式 provider=openrouter、model 為指定免費 slug，generation metadata 不再偽裝成 OpenAI。Contract 的 provider 原本就是字串，本輪不改 Schema／型別／HTTP envelope。
- OpenAI／OpenRouter 共用 Chat Completions transport，使用分開的 key／URL／標籤；Gemini transport 保留。要切回 Gemini，設 provider=gemini，model 留空以使用對應預設，或填明確 Gemini model；不要帶著 Gemma slug 切供應商。
- 401／402／429 不自動重試或換模型；供應商／credits／限流回 LLM_UNAVAILABLE。OpenRouter HTTP 408／504／524 或 socket timeout 映射 LLM_TIMEOUT。既有有限 5xx 退避保留，不自動修正候選。
- HTTP 200 內的 error envelope／finish_reason=error 也當供應商失敗；拒絕、空內容、截斷、無 choices 為無可用模型輸出。原始錯誤留 raw_response，不塞進 PlannerError.message／UI。
- OpenRouter key 加入共用紀錄去敏。原始候選、解讀原文、requestId 追溯與 D 結果繼續保存；沒有新真實模型結果就明列未驗。

## 測試與尚缺項目

Python 89 tests 通過（新增 OpenRouter 12 項），前端原 80 tests、build、contracts:check、產生型別同步及 mypy 通過。非 UTF-8 mode／C locale 的 Python tests 同樣通過，不冒稱 Windows 實機已驗。

單元測試涵蓋獨立 key／固定 URL、免費模型與零價格上限、metadata、缺 key、不用其他供應商 key、錯誤原文隔離、401／402／429／408／524、HTTP 200 error、拒絕／截斷／壞協定、逾時、去敏及同模型重試。Gemini／OpenAI 舊測試與 D／自然語言／實驗模式全部回歸。

[本機 HTTP 模擬結果](evidence/openrouter-simulation.json) 四情境通過：無效模型文字 422、429→503、socket timeout→504、HTTP 200 error→503。共用真實 urllib transport 經注入的 loopback base URL 執行；正式 OpenRouter URL與金鑰／免費限制另有單元測試。模擬使用 dummy key，沒有呼叫真正 OpenRouter。

```sh
postman simulation run postman/simulations/openrouter.sim.yaml --port 4503 --no-history --output ndjson
# 另一終端
python -m server.tests.openrouter_simulation
```

待金鑰就緒後：直接選項生成一次，再驗文字理解→確認→生成；保存 provider=openrouter 的原始證據。D 開啟時需通過再播放；關閉時只觀察與補驗。缺額度／模型不可用時保留錯誤，不能換付費模型假裝完成。實際模型可用性、中文理解／鼓譜品質、真實播放 E2E 目前未驗。
