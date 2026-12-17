# 多輪對話、本機保存與上下文

每次對話送出由模型一次回傳文字與可選的節奏候選。跟打後的 Tutor／Verifier 流程見 [Practice 架構](architecture.md#practice-執行路徑)。

## 使用行為

- 每次成功回覆追加為一組「你／LLM」，原有訊息及每段候選留在紀錄，不以新回覆覆蓋。
- 可接續「降到70 BPM」「小鼓少一點」。模型收到近期訊息及目前選取的鼓譜／條件，最新要求優先，其餘既有條件優先於側欄缺項預設。
- 每段有「查看第 N 段律動」，選回舊譜後下一次修改以該譜為參考；選舊譜不重新呼叫模型。
- 「新對話」取消在途請求、停止播放、清空畫面／本機目前對話和上下文；晚到回覆不能重新出現。後端原始證據不刪除。
- 同一瀏覽器、同一網址（含連接埠）用 localStorage 保存對話、候選和未送出草稿；重新整理可恢復，不會自動播放。未啟用本功能前的舊單次回覆不自動回填。
- 此版保存一段對話，最多50組；達上限要求開始新對話，不默默刪最早訊息。不是多個對話的雲端帳號同步或聊天清單。
- 保存失敗會顯示提示，不能宣稱重整後仍保留。損壞紀錄不覆寫；使用者按新對話後才重新保存。

## 送出的上下文

ChatPracticeRequest 接受選填 history（最多6組 ChatContextTurn：requestId/inputText/reply）及 currentPractice（ChatCurrentPractice：來源requestId、verification、可選request/candidateJson）。舊無上下文請求仍可使用，既有回應及D Protocol不變。Python／TypeScript 型別由 Schema 生成，chat-followup.json 是人工契約範例，不是實測證據。

前端挑近期訊息，連同目前譜面控制在9000 UTF-8 bytes的上下文預算；太大的譜面只傳條件，畫面明示省略。完整本機紀錄不因裁切上下文而消失。後端對 system＋user prompt維持20000 UTF-8 bytes上限，超過時400、付費呼叫不發出，不靜默截斷。

現行 prompt 版本由 [對話路由](../../server/api/chat.py) 依請求的參考難度或練習目標決定。先前的對話與候選是參考資料。每次新生成依本次 verify 決定是否檢查，通過後才可播放；切換 D 會保留舊紀錄的原判定。

## 證據與測試

每次 chat-input 保存本次原文、defaults、實際送入的history、currentPractice及verify，可由來源requestId追到先前原件。模型回應、候選、用量及D結果沿用既有唯一目錄與UTF-8保存。D仍只檢查明確條件，不證明模型完整理解上下文。

自動測試涵蓋多輪上下文、舊譜選取、新對話取消晚到回覆、重整恢復與不自動播放、D切換保留紀錄、上下文預算、損壞／額度滿的本機儲存、後端上下文保存及過長請求不呼叫模型。真實驗收另外保存原始紀錄，不以fixture冒充。

## 實際驗收（2026-11-01）

前端104項、Python113項、mypy36檔、Contract42定義／28範例、型別同步及production build通過。真實瀏覽器累積三輪：80 BPM Funk→70 BPM（D通過）→小鼓減少（D關閉、不播放）；重整恢復三輪與最後譜面、沒有自動播放；切回第一／第二段顯示80／70 BPM、不再呼叫模型。新對話與取消晚到回應另有自動測試。

本輪供應商回報合計 US$0.0017709；連同先前驗收合計 US$0.0049966，低於 US$0.05 授權額度。初次真實請求遇到供應商finish_reason=length而被拒絕，原件保留，沒有修補或當成功。第三輪將8個小鼓全移除，修改幅度列人工待確認，不以D狀態宣稱自然語言全對。見 [真實證據索引](../evidence/runtime/conversation-acceptance.json)。

![對話紀錄](../evidence/runtime/conversation-history.png)
