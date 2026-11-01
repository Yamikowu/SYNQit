# 目前實作與驗收狀態

2026-11-01（Asia/Taipei）。本頁是現況入口；技術規則仍以 TECH_RULES、資料格式以 Contract、必做分級以 SCOPE 為準。這次文件同步沒有修改程式／Contract，也沒有新增真實模型呼叫或實機驗收。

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

2026-11-01於文件分支重新執行，程式基線為main的b030a0b：

| 檢查 | 結果 |
|---|---|
| npm test | 104項，15檔 |
| Python unittest discover | 113項，涵蓋共用／C／D／B |
| mypy | 36檔通過 |
| contracts:check | 42定義／28範例及邊界檢查通過 |
| Python型別產生器 --check | 同步 |
| npm run build | 通過 |

真實驗收來自先前保存的原件，不與上述測試替身混算：

- [對話生成驗收](b-server/evidence/chat-acceptance.json)：真實生成、D開關、UI譜面，以及啟用聲音／播放／停止／重播的狀態操作。
- [多輪驗收](b-server/evidence/conversation-acceptance.json)：80→70 BPM保留事件，再減小鼓仍為70；重整恢復三輪、不自動播放，可回看舊譜。小鼓8→0的修改幅度待人工確認，不能宣稱語意全對。
- [歷史失敗Log](../school/verification/VERIFICATION_LOG.md)：C舊Gemini資料baseline6拒絕、strict7通過、另1供應商失敗；不能混稱現行OpenRouter模型成功率。
- 日常原件留本機且預設忽略，已追蹤歷史原件保留；新摘要不等於原件已隨Git提供，另一人重現前須審查分享範圍，見 [紀錄政策](../../evaluation/records/README.md)。

## 尚待確認

實際聽感／曲風品質與修改幅度、另一位組員乾淨環境重現、繁中Windows實機、硬體／DAW路由與延遲、完整人工失焦／過期情境、Demo錄影與英文彩排仍須各自提供證據。React與老師純Python UI指引的差異尚未宣稱獲准。MCP／多代理只交設計，沒有自主工具或自動修正迴圈。

## 分支與文件版本

2026-11-01查核：遠端main已包含b030a0b，原PR #1/#2/#3均為Merged，沒有整合PR；當時遠端沒有codex/midterm-integration。本次從該main建立codex/docs-current-status作本機文件整理，沒有追蹤origin/main；使用者後續明確授權這次文件直接同步main，以正常推送進行，不強制改寫歷史。這是狀態快照，後續仍需查GitHub。

新工作從最新main開分支並明確推到同名遠端，見 [Git規則](../team/README.md)。早期缺憑證、單次／兩階段流程及測試數字只適用當時版本，見 [歷史索引](../archive/integration/README.md)。
