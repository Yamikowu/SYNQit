# OpenRouter 設定與實測

[目前狀態](STATUS.md) · [啟動](../../README.md) · [模型選型與效能評估](../../evaluation/README.md)

## 目前使用方式

`.env.example` 使用 OpenRouter 的按量付費 `openai/gpt-5.4-mini`。選用 OpenRouter 且未指定 `SYNQIT_LLM_MODEL` 時，程式預設為 `xingchen-agi/xing4.0-29b-a4b:free`，可用性依供應商路由。

```dotenv
OPENROUTER_API_KEY=只在本機填寫
SYNQIT_LLM_PROVIDER=openrouter
SYNQIT_LLM_MODEL=openai/gpt-5.4-mini
SYNQIT_LLM_TIMEOUT=90
SYNQIT_GENERATION_TIMEOUT=130
```

已有.env不要用範例覆蓋。程序環境優先於.env，設定變動後重啟Python；前端proxy變動再重啟Vite。不要將金鑰放VITE_、Git、聊天或錄影；OpenRouter不挪用Gemini／OpenAI key。Gemini直連與OpenAI路徑仍保留，切供應商須同時選對應model。

## Transport與費用

OpenRouter 使用 `https://openrouter.ai/api/v1/chat/completions`。對話生成及付費路由的 Tutor／Verifier 使用簡化 JSON Schema 約束結構，Host 再依共用契約檢查。目前付費固定條件生成也以 PlannerCandidate 結構化輸出約束。對話生成每次送出一次模型呼叫，跟打建議則為兩個角色分別呼叫模型。

允許 :free、google/gemini-2.5-flash-lite 與 openai/gpt-5.4-mini。每百萬 tokens 的輸入／輸出單價上限分別為 Gemini US$0.10／0.40、GPT US$0.75／4.50、固定請求費0、輸出最多8192 tokens、system＋user最多20000 UTF-8 bytes；無自動HTTP重試、無跨模型fallback。這不是帳號累計花費上限，後續操作仍計費，可另在OpenRouter設定key額度。

免費端點保留既有限5xx重試；曾真實遇到上游429與帳號資料政策限制。儲值不代表免費端點不再限流，Embedding模型也不能當對話模型使用；未放寬帳號隱私設定。

## 錯誤與證據

401／402／429或HTTP200內供應商error映射安全服務錯誤；socket／指定HTTP逾時映射LLM_TIMEOUT。空輸出、拒絕、截斷或無效JSON與供應商錯誤分開保留原件，不自動修補。供應商原始錯誤不送UI，安全projection只帶已知數值碼；providerErrorCode不是保證等於HTTP status。

每次以requestId保存provider/model/promptVersion、原文、候選、usage與結果，已知key去敏，原件分享前仍須審查。D不證明語意理解全對。操作證據、測試數字與未驗項目見STATUS，不能把模擬當真實模型結果。

- [付費初次驗收](../evidence/runtime/openrouter-paid-acceptance.json)
- [直接對話驗收](../evidence/runtime/chat-acceptance.json)
- [多輪／本機恢復](../evidence/runtime/conversation-acceptance.json)：含真實失敗及小鼓8→0幅度待確認。
- [免費重測摘要](../evidence/runtime/openrouter-model-recheck.json)：歷史失敗，不是目前仍缺key。

上述授權驗收總供應商回報US$0.00499656（含多輪），不代表帳號目前餘額或之後操作都免費。沒有於本次文件同步再次呼叫模型。
