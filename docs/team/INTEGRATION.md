# B 模組收件與整合驗收

2026-11-01。[現況唯一入口](../development/STATUS.md) · [共同分級](SCOPE.md) · [B交接](../development/b-server/HANDOFF.md) · [原驗收清單／早期測試快照](../archive/integration/README.md)

## 已完成與證據

- [x] A／C／D收件、合併歷史與原分支保留；遠端main已有b030a0b，三PR顯示Merged。
- [x] B Python Server、選項／生成／對話API、設定／期限／UTF-8原始證據與C／D串接。
- [x] 文字一次呼叫、累積上下文、本機恢復／新對話／歷史律動；原選項與fixture回歸。[多輪驗收](../development/b-server/evidence/conversation-acceptance.json)
- [x] D開啟通過才可播放；關閉不呼叫D、保留觀察輸出不播放；拒絕保留回覆，不假稱通過。
- [x] 真實模型→檢查→UI譜面→啟用聲音／播放／停止／重播狀態操作。[對話驗收](../development/b-server/evidence/chat-acceptance.json)
- [x] 取消／晚到成功與錯誤／切頁與失焦清理有自動測試；這不等於全部情境已人工實測。
- [x] 本次重跑104前端／113 Python、mypy36檔、Contract42定義／28範例與build通過。
- [x] C舊真實紀錄由D正式重驗，至少兩個失敗分析完成。[Log](../school/verification/VERIFICATION_LOG.md)的6拒絕／7通過／1供應商錯誤僅代表歷史樣本。
- [x] MCP／多代理藍圖提供工具、角色、證據回饋、修正上限及人工介入；未當作已執行Agent。

## 未完成／待確認

- [ ] 另一位組員在乾淨環境重現；部分新原件僅留本機，分享前須審查。
- [ ] 人工聽感／曲風品質／修改幅度與學習成效。真實「小鼓少一點」將8個全刪，不能因格式／D通過而宣稱理解全對。
- [ ] 繁中Windows實機、硬體／DAW路由及端到端延遲。
- [ ] 完整人工失焦／過期回應操作矩陣；替身、自動測試與真實操作分開記。
- [ ] Demo錄影、英文彩排與問答；腳本已整理，不代表已錄製。
- [ ] 與老師確認React UI與Python指引差異，不宣稱已獲准。

跟練／評分、完整Agent／MCP及自動修正仍屬加分／未來，不能把未實作項目勾成完成，也不以其缺少阻擋已完成的必做交付。B統籌整合與展示，作者負責各模組缺陷修正。
