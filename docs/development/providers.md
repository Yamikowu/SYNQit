# OpenRouter 設定與實測

2026-11-01。[目前狀態](STATUS.md) · [B啟動](../../README.md) · [歷史免費選型／缺憑證紀錄](../evidence/README.md)

## 目前使用方式

本機與.env.example選openrouter／google/gemini-2.5-flash-lite，已取得真實對話、D／UI與多輪結果；此模型按量付費，不是免費端點。Python的DEFAULT_OPENROUTER_MODEL仍是xingchen-agi/xing4.0-29b-a4b:free，只有未指定SYNQIT_LLM_MODEL時才使用，不能把範例設定與程式fallback預設混稱。

```dotenv
OPENROUTER_API_KEY=只在本機填寫
SYNQIT_LLM_PROVIDER=openrouter
SYNQIT_LLM_MODEL=google/gemini-2.5-flash-lite
SYNQIT_LLM_TIMEOUT=90
SYNQIT_GENERATION_TIMEOUT=130
```

已有.env不要用範例覆蓋。程序環境優先於.env，設定變動後重啟Python；前端proxy變動再重啟Vite。不要將金鑰放VITE_、Git、聊天或錄影；OpenRouter不挪用Gemini／OpenAI key。Gemini直連與OpenAI路徑仍保留，切供應商須同時選對應model。

## Transport與費用

固定https://openrouter.ai/api/v1/chat/completions。現行chat-practice-v1.1使用供應商可接受的簡化JSON Schema約束回覆結構，完整Contract與D仍在本機驗；固定條件生成用JSON object。每次送出仍是一個模型呼叫，近期上下文放同次請求，不是先解讀再生成。

只允許:free或已核准的google/gemini-2.5-flash-lite，不自動轉付費模型。付費路由限制輸入單價US$0.10／輸出US$0.40每百萬tokens、固定請求費0、輸出最多8192 tokens、system＋user最多20000 UTF-8 bytes；無自動HTTP重試、無跨模型fallback。這不是帳號累計花費上限，後續操作仍計費，可另在OpenRouter設定key額度。

免費端點保留既有限5xx重試；曾真實遇到上游429與帳號資料政策限制。儲值不代表免費端點不再限流，Embedding模型也不能當對話模型使用；未放寬帳號隱私設定。

## 錯誤與證據

401／402／429或HTTP200內供應商error映射安全服務錯誤；socket／指定HTTP逾時映射LLM_TIMEOUT。空輸出、拒絕、截斷或無效JSON與供應商錯誤分開保留原件，不自動修補。供應商原始錯誤不送UI，安全projection只帶已知數值碼；providerErrorCode不是保證等於HTTP status。

每次以requestId保存provider/model/promptVersion、原文、候選、usage與結果，已知key去敏，原件分享前仍須審查。D不證明語意理解全對。操作證據、測試數字與未驗項目見STATUS，不能把模擬當真實模型結果。

- [付費初次驗收](../evidence/runtime/openrouter-paid-acceptance.json)
- [直接對話驗收](../evidence/runtime/chat-acceptance.json)
- [多輪／本機恢復](../evidence/runtime/conversation-acceptance.json)：含真實失敗及小鼓8→0幅度待確認。
- [免費重測摘要](../evidence/runtime/openrouter-model-recheck.json)：歷史失敗，不是目前仍缺key。

上述授權驗收總供應商回報US$0.00499656（含多輪），不代表帳號目前餘額或之後操作都免費。沒有於本次文件同步再次呼叫模型。
