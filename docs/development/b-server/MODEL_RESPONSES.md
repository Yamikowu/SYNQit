# LLM 對話與回應查閱（2026-10-31）

主要畫面使用單一 LLM 對話區：顯示本次文字需求及生成的 explanation；鼓譜放在律動區。理解與生成不再拆成兩張主要回應卡。這是單次需求的呈現，沒有新增多輪聊天，也尚未把兩次模型呼叫合成一次。理解確認提示為系統文字，不能當作模型原文。

原始模型文字、解析候選及 API envelope 收入技術詳情。GET `/api/practice-responses/{requestId}` 僅查閱既有證據，不呼叫模型、D 或播放；保存回應是投影，不能當作當時 HTTP envelope 原件。新增 ResponseInspectionSuccess/ResponseInspectionResponse，既有請求與回應定義保持不變。

供應商錯誤原文留後端，只顯示安全錯誤碼。providerErrorCode 是供應商 envelope 內的數值，不宣稱等於 HTTP status。舊失敗紀錄不能可靠區分模型文字與供應商 envelope 時，保守不提供原文。新紀錄用 modelText 明確區分。原件不重寫，文字以 UTF-8 讀寫並去除已知憑證。

本輪 OpenRouter 兩次真實理解請求 a97dd1249eb747289b738af194182a26、78b7fbcf2c8c4ab494ff33a8d057b03c 回報供應商碼 429／LLM_UNAVAILABLE，未得到成功生成；原件保留本機 evaluation/records，不以 fixture 代替真實成果。

驗證：前端 91 項、Python 98 項、mypy 34 檔、Contract 37 definitions/24 fixtures 及 production build 通過。包含只讀重載、過期回應、取消、保存 ID 驗證、供應商原文隔離及舊流程回歸。瀏覽器連線不可用，本輪對話版畫面與真實播放未完成驗收。先前本機測試服務若仍運作，後端需重新啟動才會載入新增 GET API。

後續 UI 修正：文字輸入、理解按鈕、回覆及錯誤重試現在共同位於 LLM 對話區，側欄只保留條件與驗證設定；律動區獨立顯示譜面。先前 Gemma 429 原件明確包含 upstream rate limit，不能判為帳戶餘額不足。
