# 對話回應與原始資料查閱

2026-11-01。[目前狀態](../STATUS.md) · [多輪對話](CONVERSATION.md) · [舊回應面板歷程](../../archive/integration/README.md)

現行畫面在同一個LLM對話區保留輸入與回覆，支援累積紀錄、本機恢復、新對話及歷史律動回看。對話文字取自chat-practice的reply，鼓譜獨立放在律動區；不再分兩張「理解／生成回應」卡，也不再先付費解讀確認。

技術詳情可展開看原始模型文字、解析候選、模型／Prompt版本與API envelope；依requestId的GET /api/practice-responses/{id}只讀既有證據，不重新生成或跑D。保存projection不是當時完整HTTP回應，明確區別。該路由仍將chat視為generation階段，歷史interpretation階段資料也能查閱。

供應商錯誤原文只留後端，不當作模型對話文字；僅可投影安全數值providerErrorCode。舊失敗紀錄無法判斷模型文字與供應商envelope時保守不提供原文；新紀錄用modelText明確區分。文字以React文字節點顯示，不執行HTML，查閱不修改原件。

D切換保留對話，但跳過／拒絕的候選不會因查看紀錄就變成可播放成功；新候選必須重新依本次模式判定。新對話及取消／修改／切頁會使舊請求失效，不允許晚到回覆重新加入紀錄。測試與瀏覽器證據見STATUS，早期缺憑證及面板版本見歷史索引。
