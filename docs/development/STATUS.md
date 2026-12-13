# 實作與驗收狀態

本頁的功能與真實模型證據來自 2026-11-01 原型；本次分工與期末要求見 [團隊文件](../team/README.md)。

## 2026-12-12 軟體檢查

本機既有環境：前端 104 項、Python 113 項測試通過；契約 42 定義／28 範例、型別同步、mypy 36 檔與 production build 通過。本輪整理文件，沒有新增真實模型、實體 MIDI 或乾淨環境安裝驗收。

## 已實作主線

文字需求＋近期對話／目前選取的鼓譜 → Python API → 一次真實 LLM 呼叫 → 對話回覆＋可選四小節候選 → 可選 D → 對話／律動顯示。

- UI：React／TypeScript；文字主入口可接續「降到70 BPM」「小鼓少一點」，不經理解／確認關卡。固定條件與人工 fixture 模式保留，人工模式明示非真實模型。
- 對話：累積每組訊息、回看每段律動、新對話取消在途請求並清除目前上下文。同一瀏覽器與網址（含連接埠）本機保存，可重整恢復，不自動播放；最多50組，模型只接收有長度上限的近期內容，畫面明示省略。
- D：開啟時新候選通過確定性檢查且前端驗證成功格式後才可播放；拒絕仍保留對話／可顯示譜面。關閉時不呼叫D，只預覽、不播放；切開關不清除對話。D不證明自然語言理解或音樂品質正確。
- B：FastAPI／Uvicorn、設定、期限、安全錯誤、UTF-8唯一證據目錄與晚到回應處理。C供應商呼叫與D確定性工具均已串接，不是Agent。
- 模型：`.env.example` 選 openrouter / google/gemini-2.5-flash-lite（低價付費），真實驗收使用此組合。未指定模型時Python的OpenRouter預設仍是免費Xing；兩者必須分開說明。Gemini直連／OpenAI舊路徑保留。
- 保留原 Layout、MIDI／鍵盤綁定、Sample、MIDI Out；新增跟練／評分、自主修正、完整MCP與Agent未實作。

## HTTP 現況

| 端點 | 用途 |
|---|---|
| GET /api/practice-options | 固定選項 |
| POST /api/chat-practice | 現行對話入口；history／currentPractice為選填，verify決定本次D |
| POST /api/generate-practice | 原固定條件入口，D通過才成功 |
| POST /api/generate-practice-experiment | 原固定條件實驗入口，跳過D、不播放 |
| POST /api/interpret-practice | 舊解讀／確認流程相容端點，新文字UI不使用 |
| GET /api/practice-responses/{requestId} | 只讀保存回應，不重新呼叫模型 |

`/api/score` 只有契約／骨架，沒有可用HTTP路由。完整格式和各端點不同的拒絕語意見 [API](../../contracts/API.md)。

## 檢查與證據

真實驗收來自先前保存的原件，不與上述測試替身混算：

- [對話生成驗收](../evidence/runtime/chat-acceptance.json)：真實生成、D開關、UI譜面，以及啟用聲音／播放／停止／重播的狀態操作。
- [多輪驗收](../evidence/runtime/conversation-acceptance.json)：80→70 BPM保留事件，再減小鼓仍為70；重整恢復三輪、不自動播放，可回看舊譜。小鼓8→0的修改幅度待人工確認，不能宣稱語意全對。
- [歷史失敗Log](../school/verification/VERIFICATION_LOG.md)：C舊Gemini資料baseline6拒絕、strict7通過、另1供應商失敗；不能混稱現行OpenRouter模型成功率。
- 日常原件留本機且預設忽略，已追蹤歷史原件保留；新摘要不等於原件已隨Git提供，另一人重現前須審查分享範圍，見 [紀錄政策](../../evaluation/records/README.md)。

## 尚待確認

實際聽感／曲風品質與修改幅度、另一位組員乾淨環境重現、繁中Windows實機、硬體／DAW路由與延遲、完整人工失焦／過期情境、Demo錄影與英文彩排仍須各自提供證據。React 與原期中 Python UI 指引的差異見 [學校交付](../school/README.md)。MCP／多代理目前僅有設計，自主工具與修正迴圈仍待本次實作。
