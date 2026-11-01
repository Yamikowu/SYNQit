# 直接對話生成入口

> 現行使用 [多輪對話與本機保存](CONVERSATION.md)；本頁保留2026-10-31單次對話API初版與實測，測試數字只適用當時。最新現況見 [STATUS](../STATUS.md)。

## 2026-10-31 初版快照（歷史）

當時自然語言入口改為一次送出：原文＋缺項預設 → 一次真實 LLM 呼叫 → 對話回覆＋可選鼓譜 → 可選 D。這是本組產品選擇，不是老師新增要求。沒有多輪聊天記憶、Agent、工具自主選擇或自動修正。

文字框、送出、回覆與重試共同位於 LLM 對話區。使用者不必先理解／確認；需求有矛盾或超出能力時，模型直接在對話中說明，使用者修改後重送。鼓譜只放在律動區。原始模型文字及 API 資料保留在可展開詳情。

D 開關僅控制生成後的確定性檢查：關閉時根本不呼叫 D，保留原始候選、只做顯示所需的基本格式檢查，不播放；開啟但拒絕時保留回覆及可顯示的譜面，同樣不播放；只有 D 通過且前端驗過成功 envelope 才可播放。D 驗模型所回傳的明確條件，不證明原文理解正確。

## 新增契約與相容性

新增 `POST /api/chat-practice`，ChatPracticeRequest 沿用 inputText/defaults 的格式，加上 required boolean verify。ChatPracticeSuccess 包含 reply、原文回顯、generation、verification，以及可選 request/candidateJson/validation。verification 為 none（純對話）、skipped、passed 或 rejected。候選以字串傳遞，D 關閉時不修補也不假稱符合 Schema。對話回覆正常回 200；無效 HTTP、模型格式、服務、期限或保存失敗沿用既有安全 ApiFailure。

這是新增能力，version 仍為 2；不變更舊 PracticeRequest、生成成功回應、D Protocol 或歷史紀錄。原選項／fixture 流程保留，原理解端點留供舊呼叫者，但新的文字 UI 不使用它。不在舊端點塞未知文字欄位。新前端連舊後端會明確要求更新，不假裝成功。

供應商的簡化 JSON Schema 只約束回覆結構，避免不合法 JSON；省略複雜數值／長度規則以符合供應商語法限制，原 Contract 完整保留供 B／D 驗證。模型仍可能犯理解與語意錯誤。沒有依據模型的「已符合」宣稱驗證成功。

## 證據與期限

每次唯一 requestId，UTF-8 保存 chat-input（原文、預設、verify）、raw-chat（原始模型文字）、provider-usage、candidate（含 resolvedRequest）、chat-response、outcome。request.json 明標 requestRole=defaults，不能把預設誤當模型條件。離線 `python -m evaluation.verify_record <id>` 對 chat 使用 candidate.resolvedRequest，原選項紀錄仍用原 request。

逾時／取消不交付晚到成功；仍保留底層完成後的 raw-chat 與 late 標記。編輯、切模式、切頁、取消與 D 切換均沿用 epoch 與 AbortController。對話回覆不會把未驗證候選放入可播放結果。

人工契約範例放 contracts/examples/chat-*，明確是 fixtures；真實驗收另列證據。供應商失敗原文留後端，金鑰不進 Git。所有改動留整合分支，沒有自動合回 main。

## 實際驗收

前端 97 項、Python 111 項、mypy 36 檔、型別同步、40 definitions／27 fixtures 與 production build 通過。自動測試涵蓋一次呼叫、D 跳過／通過／拒絕、純文字澄清、無效輸入、服務錯誤、證據寫入失敗、期限及晚到原始證據、取消／修改／切模式失效、離線使用模型條件補驗與舊選項／fixture 回歸。

真實瀏覽器確認 D 關閉時直接對話回覆與四小節預覽、不播放；D 開啟時通過後可啟用音訊，播放／停止／重播 UI 狀態正常。未宣稱人工聽感品質通過。超出能力的八小節鋼琴需求實際回正常對話澄清，不建立理解修正關卡。

本輪真實供應商回報 US$0.0020815，加上之前驗收合計 US$0.0032257，小於 US$0.05。原始失敗亦保留：兩筆多出右括號的模型格式錯誤；供應商語法複雜度拒絕、轉換時誤去 pattern 欄位屬整合缺陷，已修正，不當作模型幻覺。詳見 [驗收索引](evidence/chat-acceptance.json)。

![D 開啟的對話畫面](evidence/chat-d-on.png)
